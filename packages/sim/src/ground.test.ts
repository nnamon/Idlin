// Two citizens to a tile on a landing's ground (#460, docs/decisions/0044),
// on small maps: walking past two who stand still, a crowd at a monster that
// shuts a corridor, and one at a monster with a way round. The last block
// has a scene for each rule of docs/decisions/0048 on a step under way.
import { describe, expect, it } from "vitest";
import { tileAt } from "./atlas.ts";
import { parseMap, type TileMap } from "./map.ts";
import { compileBots } from "./tactics.ts";
import {
  type Actor,
  ADVENTURER,
  BLOCKED_PATIENCE_TICKS,
  createWorld,
  type Input,
  step,
  type World,
} from "./world.ts";

/** A map from rows of `.` (grass), `#` (rock), `d` (deck) and `r` (ramp). */
function map(rows: string[]): TileMap {
  return parseMap({
    name: "ground",
    width: (rows[0] as string).length,
    height: rows.length,
    legend: { ".": "grass", "#": "rock", d: "deck", r: "ramp" },
    rows,
    places: {},
  });
}

// Something that stands in the way and never moves.
const KINDS = { boulder: { hp: 100, damage: 0, windup: 1, recovery: 0, reach: 1 } };

// A monster that bites whoever is beside it.
const BITER = "when threat_distance <= 1 -> attack(threat_x, threat_y)\notherwise -> wait(5)";

const go = (call: string, x: number, y: number): string =>
  `when distance(${x}, ${y}) > 0 -> ${call}(${x}, ${y})\notherwise -> wait(50)`;

/** The most citizens on one tile and not mid-step, and the most of them with no walk left. */
function crowding(world: World): { notStepping: number; still: number } {
  const notStepping = new Map<number, number>();
  const still = new Map<number, number>();
  for (const a of world.actors) {
    if (a.kind !== ADVENTURER || a.moveTicksLeft > 0) continue;
    const tile = tileAt(world.atlas, a.x, a.y);
    notStepping.set(tile, (notStepping.get(tile) ?? 0) + 1);
    if (a.path.length === 0) still.set(tile, (still.get(tile) ?? 0) + 1);
  }
  return {
    notStepping: Math.max(0, ...notStepping.values()),
    still: Math.max(0, ...still.values()),
  };
}

const CORRIDOR = map(["################", "#..............#", "################"]);
const FIELD = map(
  Array.from({ length: 9 }, (_, y) =>
    y === 0 || y === 8 ? "#".repeat(16) : `#${".".repeat(14)}#`,
  ),
);

/** A world on `tiles` with Ash and Birch standing still on (6, y), and Walker at (2, y). */
function twoInTheWay(tiles: TileMap, y: number, walker: string): World {
  const programs = compileBots({ stay: "otherwise -> wait(100)", stepper: go("step_to", 13, y) });
  const world = createWorld(tiles, 1, programs, KINDS);
  step(world, [
    { type: "spawn", name: "Ash", program: "stay", x: 6, y },
    { type: "spawn", name: "Birch", program: "stay", x: 7, y },
    { type: "spawn", name: "Walker", program: walker, x: 2, y },
  ]);
  // Birch onto Ash's tile, as if it had stopped there too.
  Object.assign(world.actors[1] as Actor, { x: 6, fromX: 6 });
  return world;
}

/**
 * A world on `tiles` with a boulder on (9, y) and three citizens on (8, y),
 * each about to walk east into it, and two citizens standing still on each
 * of the tiles in `pairs` along row y. The three come after the pairs in
 * update order, so the third of them is the one held up as a third. The
 * boulder is spawned on `rockFrom`, which is (9, y) unless that is deck,
 * where no monster is spawned, and put on (9, y).
 */
function threeAtABoulder(
  tiles: TileMap,
  y: number,
  pairs: readonly number[],
  rockFrom = { x: 9, y },
): { world: World; three: Actor[] } {
  const programs = compileBots({ stay: "otherwise -> wait(100)", biter: BITER });
  const world = createWorld(tiles, 1, programs, {
    ...KINDS,
    biter: { hp: 1000, damage: 3, windup: 6, recovery: 3, reach: 1 },
  });
  const inputs: Input[] = [
    { type: "spawn", name: "Rock", program: "stay", ...rockFrom, kind: "boulder" },
  ];
  // Each spawned on a tile of its own, then put where it belongs.
  const xs = [...pairs.flatMap((x) => [x, x]), 8, 8, 8];
  for (let i = 0; i < xs.length; i++)
    inputs.push({ type: "spawn", name: `C${i}`, program: "stay", x: i < 8 ? 1 + i : 2 + i, y });
  step(world, inputs);
  Object.assign(world.actors[0] as Actor, { x: 9, y, fromX: 9, fromY: y });
  const citizens = world.actors.filter((a) => a.kind === ADVENTURER);
  citizens.forEach((a, i) => {
    const x = xs[i] as number;
    Object.assign(a, { x, y, fromX: x, fromY: y, wait: 1000, path: [] });
  });
  const three = citizens.slice(-3);
  for (const a of three) a.path = [9, 10, 11].map((x) => ({ x, y }));
  return { world, three };
}

describe("two to a tile on the ground", () => {
  it.each([
    ["corridor", CORRIDOR, 1],
    ["field", FIELD, 4],
  ] as const)("a citizen on step_to walks past two who stand still, in a %s", (_, tiles, y) => {
    const world = twoInTheWay(tiles, y, "stepper");
    const walker = world.actors[2] as Actor;
    let arrived = -1;
    while (world.tick < 600 && arrived < 0) {
      step(world);
      // It never stops on the tile the two stand on.
      if (walker.x === 6 && walker.moveTicksLeft === 0) expect(walker.path).not.toEqual([]);
      if (walker.x === 13) arrived = world.tick;
    }
    // Eleven steps of 4 ticks and a decision after each: tick 51. When
    // step_to's step could end on a full tile, the walker was held behind the
    // two for as long as they stood there.
    expect(arrived).toBe(51);
    expect(crowding(world).still).toBe(2);
  });

  it("a third fighter behind a pair at strike range waits behind them, out of the monster's reach", () => {
    // A monster that bites at reach 1 on (12, 1), Ash and Birch standing on
    // (10, 1), two from it, where a blade strikes from, and Carr coming from
    // (4, 1) on Deckhand's "strike" and "go at it". When step_to went on past
    // the pair, Carr stepped to (11, 1), beside the monster, and lost 9 of
    // its 50 hitpoints in 300 ticks.
    const programs = compileBots({
      stay: "otherwise -> wait(100)",
      fighter: [
        'when threat_distance <= weapon_reach as "strike" -> attack(threat_x, threat_y)',
        'when threat_distance <= 8 as "go at it" -> step_to(threat_x, threat_y)',
        "otherwise -> wait(20)",
      ].join("\n"),
      biter: "when threat_distance <= 1 -> attack(threat_x, threat_y)\notherwise -> wait(5)",
    });
    const kinds = { biter: { hp: 1000, damage: 3, windup: 3, recovery: 3, reach: 1 } };
    const world = createWorld(CORRIDOR, 1, programs, kinds);
    step(world, [
      { type: "spawn", name: "Bite", program: "biter", x: 12, y: 1, kind: "biter" },
      { type: "spawn", name: "Ash", program: "stay", x: 10, y: 1 },
      { type: "spawn", name: "Birch", program: "stay", x: 9, y: 1 },
      { type: "spawn", name: "Carr", program: "fighter", x: 4, y: 1 },
    ]);
    Object.assign(world.actors[2] as Actor, { x: 10, fromX: 10 });
    const carr = world.actors[3] as Actor;
    const full = carr.hp;
    let nearest = 99;
    while (world.tick < 300) {
      step(world);
      nearest = Math.min(nearest, 12 - carr.x);
    }
    expect({ hp: carr.hp, nearest }).toEqual({ hp: full, nearest: 3 });
  });

  it("a citizen held back by two who stand still counts as stalled when it gives its walk up", () => {
    // Ash and Birch stand on (6, 1) and a boulder shuts the corridor at (7, 1),
    // so Walker would be held up on their tile: it waits on (5, 1) instead.
    const world = twoInTheWay(CORRIDOR, 1, "stay");
    step(world, [{ type: "spawn", name: "Rock", program: "stay", x: 7, y: 1, kind: "boulder" }]);
    const walker = world.actors[2] as Actor;
    Object.assign(walker, {
      x: 5,
      fromX: 5,
      path: [6, 7, 8].map((x) => ({ x, y: 1 })),
      wait: 1000,
    });
    let gaveUp = -1;
    while (world.tick < 100 && gaveUp < 0) {
      step(world);
      expect(walker.x).toBe(5);
      if (walker.path.length === 0) gaveUp = world.tick;
    }
    expect(gaveUp).toBeGreaterThan(0);
    // Its next walk_to goes round them however far, as after one that got nowhere.
    expect(walker.stalled).toBe(1);
  });

  it("a citizen held back by a queue does not count as stalled when it gives its walk up", () => {
    // Ash and Birch stand on (6, 1) and a boulder shuts the corridor at (7, 1).
    // Elm and Fir are held up behind them on (5, 1), and Walker behind those on (4, 1).
    const programs = compileBots({ stay: "otherwise -> wait(100)" });
    const world = createWorld(CORRIDOR, 1, programs, KINDS);
    step(world, [
      { type: "spawn", name: "Ash", program: "stay", x: 6, y: 1 },
      { type: "spawn", name: "Birch", program: "stay", x: 8, y: 1 },
      { type: "spawn", name: "Walker", program: "stay", x: 4, y: 1 },
      { type: "spawn", name: "Rock", program: "stay", x: 7, y: 1, kind: "boulder" },
      { type: "spawn", name: "Elm", program: "stay", x: 5, y: 1 },
      { type: "spawn", name: "Fir", program: "stay", x: 9, y: 1 },
    ]);
    const [, birch, walker, , elm, fir] = world.actors as [
      Actor,
      Actor,
      Actor,
      Actor,
      Actor,
      Actor,
    ];
    Object.assign(birch, { x: 6, fromX: 6 });
    const walk = [6, 7, 8].map((x) => ({ x, y: 1 }));
    Object.assign(elm, { wait: 1000, path: [...walk] });
    Object.assign(fir, { x: 5, fromX: 5, wait: 1000, path: [...walk] });
    // The two are held up before Walker sets off.
    step(world);
    step(world);
    Object.assign(walker, { wait: 1000, path: [{ x: 5, y: 1 }, ...walk] });
    let gaveUp = -1;
    while (world.tick < 100 && gaveUp < 0) {
      step(world);
      expect(walker.x).toBe(4);
      if (walker.path.length === 0) gaveUp = world.tick;
    }
    expect(gaveUp).toBeGreaterThan(0);
    // The two behind Ash and Birch count, as in #471; the one behind them does not.
    expect([elm.stalled, fir.stalled, walker.stalled]).toEqual([1, 1, 0]);
  });

  it("a crowd coming up in pairs behind a monster queues two to a tile", () => {
    // Three pairs on (3, 1), (2, 1) and (1, 1) walk east one pair at a time,
    // 8 ticks apart, to a boulder on (9, 1). Each pair comes up behind the
    // pair before, already held up, and stops short of it. When only
    // citizens standing still filled a tile, the second pair walked onto the
    // first pair's tile and four waited there.
    const programs = compileBots({ stay: "otherwise -> wait(100)" });
    const world = createWorld(CORRIDOR, 1, programs, KINDS);
    const inputs: Input[] = [
      { type: "spawn", name: "Rock", program: "stay", x: 9, y: 1, kind: "boulder" },
    ];
    for (let i = 0; i < 6; i++)
      inputs.push({ type: "spawn", name: `C${i}`, program: "stay", x: 2 + i, y: 1 });
    step(world, inputs);
    const crowd = world.actors.filter((a) => a.kind === ADVENTURER);
    crowd.forEach((a, i) => {
      const x = 3 - Math.floor(i / 2);
      Object.assign(a, { x, fromX: x, wait: 1000 });
    });
    let most = 0;
    let held = 0;
    for (let t = 0; t < 120; t++) {
      if (t % 8 === 0 && t < 24)
        crowd.slice(t / 4, t / 4 + 2).forEach((a) => {
          a.path = [];
          for (let x = a.x + 1; x <= 10; x++) a.path.push({ x, y: 1 });
        });
      step(world);
      most = Math.max(most, crowding(world).notStepping);
      held = Math.max(held, crowd.filter((a) => a.path.length > 0 && a.blocked > 0).length);
    }
    // Two pairs at a time were held up with their walks left, two to a tile.
    expect({ most, held }).toEqual({ most: 2, held: 4 });
  });

  it.each([
    ["has room three steps off", [6, 7], 5],
    ["has room only four steps off", [5, 6, 7], 8],
  ] as const)(
    "a third held up at a monster makes way no more than three steps, when the corridor %s",
    (_, pairs, to) => {
      // Three walking east are held up together on (8, 1) by the boulder on
      // (9, 1), and two stand still on each tile of `pairs` behind them.
      // Watched until the first two run out of patience: three steps take
      // the third to (5, 1) on the ninth tick.
      const { world, three } = threeAtABoulder(CORRIDOR, 1, pairs);
      const third = three[2] as Actor;
      let furthest = 8;
      for (let t = 1; t < BLOCKED_PATIENCE_TICKS; t++) {
        step(world);
        furthest = Math.min(furthest, third.x);
        for (const a of three.slice(0, 2)) expect(a.x).toBe(8);
      }
      expect(furthest).toBe(to);
    },
  );

  it("a third held up at a monster does not make way onto a tile a blow is about to land on", () => {
    // Three held up on (8, 1) by the boulder on (9, 1). Bait stands on (7, 1),
    // and a biter below it on (7, 2) is winding up a bite at it. (7, 1) has
    // room for one more but is about to be hit, so the third makes way to
    // (6, 1).
    const tiles = map([
      "################",
      "#..............#",
      "#######.########",
      "################",
    ]);
    const { world, three } = threeAtABoulder(tiles, 1, []);
    const third = three[2] as Actor;
    const walks = three.map((a) => a.path);
    for (const a of three) a.path = [];
    step(world, [
      { type: "spawn", name: "Bait", program: "stay", x: 7, y: 1 },
      { type: "spawn", name: "Bite", program: "biter", x: 7, y: 2, kind: "biter" },
    ]);
    while (world.marks.length === 0 && world.tick < 50) step(world);
    expect(world.marks.map((m) => [m.x, m.y])).toEqual([[7, 1]]);
    three.forEach((a, i) => {
      a.path = walks[i] as typeof a.path;
    });
    step(world);
    expect([third.x, third.path.at(0)]).toEqual([7, { x: 6, y: 1 }]);
  });

  it("a third held up on the deck makes way on the deck only", () => {
    // Three held up on deck tile (8, 1) by the boulder on (9, 1), two standing
    // still on each deck tile within three steps behind them. The ramp below
    // (8, 1) has room, but a citizen that steps off the deck late is left
    // outside at lift-off, so the third stays where it is.
    const tiles = map([
      "################",
      "#dddddddddddddd#",
      "########r#######",
      "#..............#",
      "################",
    ]);
    const { world, three } = threeAtABoulder(tiles, 1, [5, 6, 7], { x: 9, y: 3 });
    expect(world.actors[0]?.kind).toBe("boulder");
    for (let t = 1; t < BLOCKED_PATIENCE_TICKS; t++) {
      step(world);
      for (const a of three) expect([a.x, a.y]).toEqual([8, 1]);
    }
  });

  it("a citizen steps out of a blow though two held up with a walk left wait on the tile it steps to", () => {
    // A biter on (5, 1) bites at Dodger on (5, 2), which has rock either side.
    // Its way out is (5, 3), where Hale and Hart are held up by the boulder on
    // (6, 3) with their walks left.
    const tiles = map([
      "################",
      "#..............#",
      "#####.##########",
      "#..............#",
      "################",
    ]);
    const programs = compileBots({
      stay: "otherwise -> wait(100)",
      dodger: "when danger_here > 0 -> step_clear\notherwise -> wait(1)",
      biter: "when threat_distance <= 1 -> attack(threat_x, threat_y)\notherwise -> wait(5)",
    });
    const kinds = { ...KINDS, biter: { hp: 1000, damage: 3, windup: 6, recovery: 3, reach: 1 } };
    const world = createWorld(tiles, 1, programs, kinds);
    step(world, [
      { type: "spawn", name: "Rock", program: "stay", x: 6, y: 3, kind: "boulder" },
      { type: "spawn", name: "Hale", program: "stay", x: 5, y: 3 },
      { type: "spawn", name: "Hart", program: "stay", x: 5, y: 1 },
      { type: "spawn", name: "Dodger", program: "dodger", x: 5, y: 2 },
    ]);
    const [, hale, hart, dodger] = world.actors as [Actor, Actor, Actor, Actor];
    Object.assign(hale, { wait: 0, path: [{ x: 6, y: 3 }] });
    Object.assign(hart, { x: 5, y: 3, fromX: 5, fromY: 3, wait: 0, path: [{ x: 6, y: 3 }] });
    // The two are held up before the monster comes.
    step(world);
    step(world);
    step(world, [{ type: "spawn", name: "Bite", program: "biter", x: 5, y: 1, kind: "biter" }]);
    const full = dodger.hp;
    for (let i = 0; i < 16; i++) step(world);
    expect(dodger.hp).toBe(full);
  });

  it.each([
    ["corridor", CORRIDOR, 1],
    ["field", FIELD, 4],
  ] as const)(
    "a crowd walking in step behind a monster on its next tile queues two to a tile, in a %s",
    (_, tiles, y) => {
      // Six on (2, y) walk east along row y in step, and a boulder stands on
      // (9, y), on their way. Without #472 all six were held up on (8, y), with
      // their walks left, until they gave them up 20 ticks later.
      const programs = compileBots({ stay: "otherwise -> wait(100)" });
      const world = createWorld(tiles, 1, programs, KINDS);
      const inputs: Input[] = [
        { type: "spawn", name: "Rock", program: "stay", x: 9, y, kind: "boulder" },
      ];
      for (let i = 0; i < 6; i++)
        inputs.push({ type: "spawn", name: `C${i}`, program: "stay", x: 3 + i, y });
      step(world, inputs);
      const crowd = world.actors.filter((a) => a.kind === ADVENTURER);
      for (const a of crowd)
        Object.assign(a, {
          x: 2,
          fromX: 2,
          wait: 0,
          path: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((x) => ({ x, y })),
        });
      let most = 0;
      let held = 0;
      while (world.tick < 120) {
        step(world);
        most = Math.max(most, crowding(world).notStepping);
        if (crowd.some((a) => a.path.length > 0 && a.moveTicksLeft === 0 && a.blocked > 0)) held++;
      }
      // They were held up with their walks left, two to a tile at most.
      expect({ most, held: held > 0 }).toEqual({ most: 2, held: true });
    },
  );

  it("a crowd held up by a monster that shuts a corridor waits two to a tile", () => {
    // 18 in the room on the left are sent past the boulder at (25, 2). The
    // corridor from x 7 to 24 has a tile for each of them.
    const shut = map([
      "##############################",
      "#......#######################",
      "#............................#",
      "#......#######################",
      "##############################",
    ]);
    const programs = compileBots({ stay: "otherwise -> wait(100)", through: go("walk_to", 28, 2) });
    const world = createWorld(shut, 1, programs, KINDS);
    const inputs: Input[] = [
      { type: "spawn", name: "Rock", program: "stay", x: 25, y: 2, kind: "boulder" },
    ];
    for (let y = 1; y <= 3; y++)
      for (let x = 1; x <= 6; x++)
        inputs.push({ type: "spawn", name: `C${x}${y}`, program: "through", x, y });
    step(world, inputs);
    let still = 0;
    let crowded = 0;
    let steps = 0;
    const at = new Map(world.actors.map((a) => [a.id, tileAt(world.atlas, a.x, a.y)]));
    for (let i = 0; i < 1000; i++) {
      step(world);
      const now = crowding(world);
      still = Math.max(still, now.still);
      if (now.notStepping > 2) crowded++;
      for (const a of world.actors) {
        const tile = tileAt(world.atlas, a.x, a.y);
        if (at.get(a.id) !== tile) steps++;
        at.set(a.id, tile);
      }
    }
    // Before #460 all 18 stood on (24, 2). With walks that ended on the full
    // tile in front, up to 13 waited on the one behind it on 911 of the 1,000
    // ticks, and they walked 2,372 steps going off to tiles with room and
    // back. Now each walk ends short of the full tiles: three are on one tile
    // on 5 ticks, and they walk 389 steps, where they walked 381 before #460.
    expect(still).toBe(2);
    expect(crowded).toBeLessThan(20);
    expect(steps).toBeLessThan(500);
  });

  it("a crowd at a monster in a narrow way with a way round goes round it", () => {
    // The corridor along row 2 is shut by a boulder at (14, 2); the way round
    // by row 6 is 12 steps longer.
    const ring = map([
      "##############################",
      "#....####################....#",
      "#............................#",
      "#....####################....#",
      "#.##########################.#",
      "#.##########################.#",
      "#............................#",
      "##############################",
    ]);
    const programs = compileBots({ stay: "otherwise -> wait(100)", through: go("walk_to", 27, 2) });
    // Before #460, 6 and 12 were all past by tick 213, three to six of them
    // standing on one tile at the boulder first. When walks could end on a
    // full tile, by 239 and 259. Then by 224 and 229. Since #522 both are
    // past by 213 again, with no more than two standing on a tile.
    for (const [count, by] of [
      [6, 213],
      [12, 213],
    ] as const) {
      const world = createWorld(ring, 1, programs, KINDS);
      const inputs: Input[] = [
        { type: "spawn", name: "Rock", program: "stay", x: 14, y: 2, kind: "boulder" },
      ];
      for (let i = 0; i < count; i++)
        inputs.push({
          type: "spawn",
          name: `C${i}`,
          program: "through",
          x: 1 + (i % 4),
          y: 1 + Math.floor(i / 4),
        });
      step(world, inputs);
      let past = -1;
      let still = 0;
      while (world.tick < 1000 && past < 0) {
        step(world);
        still = Math.max(still, crowding(world).still);
        const citizens = world.actors.filter((a) => a.kind === ADVENTURER);
        if (citizens.every((a) => a.x >= 24)) past = world.tick;
      }
      expect({ count, past, still }).toEqual({ count, past: by, still: 2 });
    }
  });
});

/** Citizens on (x, y), mid-step onto it or not. */
const citizensOn = (world: World, x: number, y: number): number =>
  world.actors.filter((a) => a.kind === ADVENTURER && a.x === x && a.y === y).length;

// The rules decision 0048 added for a citizen whose step is still under way,
// each on a scene of its own (#540).
describe("the step under way counts", () => {
  it("a citizen on the last step of its walk counts on the tile it is stepping onto", () => {
    // Ash stands still on (6, 1). Birch and Carr on (5, 1) each have a walk
    // that ends on (6, 1), and step on the same tick, Birch first. Birch's
    // step makes two on (6, 1) though it is not done, so Carr is held on
    // (5, 1). When a citizen counted only once its step was done, Carr walked
    // on and three stopped on (6, 1).
    const programs = compileBots({ stay: "otherwise -> wait(100)" });
    const world = createWorld(CORRIDOR, 1, programs, KINDS);
    step(world, [
      { type: "spawn", name: "Ash", program: "stay", x: 6, y: 1 },
      { type: "spawn", name: "Birch", program: "stay", x: 5, y: 1 },
      { type: "spawn", name: "Carr", program: "stay", x: 4, y: 1 },
    ]);
    const [, birch, carr] = world.actors as [Actor, Actor, Actor];
    Object.assign(carr, { x: 5, fromX: 5 });
    for (const a of [birch, carr]) Object.assign(a, { wait: 1000, path: [{ x: 6, y: 1 }] });
    step(world);
    expect([birch.x, birch.moveTicksLeft > 0, carr.x]).toEqual([6, true, 5]);
    for (let i = 0; i < 8; i++) {
      step(world);
      expect(carr.x).toBe(5);
    }
  });

  it("a citizen held back by one standing still and one on its last step counts as stalled when it gives its walk up", () => {
    // Ash and Dee stand still on (6, 1), and Carr on (5, 1) is held back by
    // them with a walk that ends there. On the tick its patience runs out,
    // Dee steps off east and Birch steps from (7, 1) onto (6, 1), the last
    // step of its walk. Carr gives its walk up with two still on the tile it
    // wanted, Birch's step not yet done, so it counts as stalled (see "a
    // citizen held back by two who stand still"). When Birch counted only
    // once its step was done, Carr did not.
    const programs = compileBots({ stay: "otherwise -> wait(100)" });
    const world = createWorld(CORRIDOR, 1, programs, KINDS);
    step(world, [
      { type: "spawn", name: "Ash", program: "stay", x: 6, y: 1 },
      { type: "spawn", name: "Dee", program: "stay", x: 8, y: 1 },
      { type: "spawn", name: "Birch", program: "stay", x: 7, y: 1 },
      { type: "spawn", name: "Carr", program: "stay", x: 5, y: 1 },
    ]);
    const [, dee, birch, carr] = world.actors as [Actor, Actor, Actor, Actor];
    Object.assign(dee, { x: 6, fromX: 6 });
    for (const a of [dee, birch, carr]) a.wait = 1000;
    carr.path = [{ x: 6, y: 1 }];
    for (let t = 1; t < BLOCKED_PATIENCE_TICKS; t++) step(world);
    expect([carr.x, carr.blocked, carr.path.length]).toEqual([5, BLOCKED_PATIENCE_TICKS - 1, 1]);
    dee.path = [{ x: 7, y: 1 }];
    birch.path = [{ x: 6, y: 1 }];
    step(world);
    expect([dee.x, birch.x, birch.moveTicksLeft > 0]).toEqual([7, 6, true]);
    expect([carr.x, carr.path, carr.stalled]).toEqual([5, [], 1]);
  });

  it("a citizen stepping onto a tile whose next tile is barred counts as waiting there", () => {
    // A boulder on (9, 1) and Hale held up on (8, 1) with its walk left.
    // Ivy and Jay on (7, 1) step for (8, 1) on the same tick, Ivy first.
    // Ivy will be held on (8, 1) when its step is done, so Jay is held on
    // (7, 1). When only a citizen not mid-step counted as waiting, both
    // stepped on and three were on (8, 1).
    const programs = compileBots({ stay: "otherwise -> wait(100)" });
    const world = createWorld(CORRIDOR, 1, programs, KINDS);
    step(world, [
      { type: "spawn", name: "Rock", program: "stay", x: 9, y: 1, kind: "boulder" },
      { type: "spawn", name: "Hale", program: "stay", x: 8, y: 1 },
      { type: "spawn", name: "Ivy", program: "stay", x: 7, y: 1 },
      { type: "spawn", name: "Jay", program: "stay", x: 6, y: 1 },
    ]);
    const [, hale, ivy, jay] = world.actors as [Actor, Actor, Actor, Actor];
    const walk = [9, 10, 11].map((x) => ({ x, y: 1 }));
    Object.assign(hale, { wait: 1000, path: [...walk] });
    step(world);
    step(world);
    expect([hale.x, hale.blocked > 0]).toEqual([8, true]);
    Object.assign(jay, { x: 7, fromX: 7 });
    for (const a of [ivy, jay]) Object.assign(a, { wait: 1000, path: [{ x: 8, y: 1 }, ...walk] });
    step(world);
    expect([ivy.x, ivy.moveTicksLeft > 0, jay.x]).toEqual([8, true, 7]);
    for (let i = 0; i < 8; i++) {
      step(world);
      expect(citizensOn(world, 8, 1)).toBe(2);
    }
  });

  it("a walk does not end on a tile where two held up with their walks left wait", () => {
    // A boulder on (9, 1), and Hale and Hart held up on (8, 1) with their
    // walks left. Walker on (5, 1) is sent past the boulder with walk_to; it
    // cannot get there, and its walk ends on (7, 1), short of the two. When
    // only citizens standing still counted, its walk ended on (8, 1) and it
    // was held on (7, 1) with that walk left.
    const programs = compileBots({ stay: "otherwise -> wait(100)", through: go("walk_to", 13, 1) });
    const world = createWorld(CORRIDOR, 1, programs, KINDS);
    step(world, [
      { type: "spawn", name: "Rock", program: "stay", x: 9, y: 1, kind: "boulder" },
      { type: "spawn", name: "Hale", program: "stay", x: 8, y: 1 },
      { type: "spawn", name: "Hart", program: "stay", x: 7, y: 1 },
    ]);
    const [, hale, hart] = world.actors as [Actor, Actor, Actor];
    const walk = [9, 10, 11].map((x) => ({ x, y: 1 }));
    Object.assign(hale, { wait: 1000, path: [...walk] });
    Object.assign(hart, { x: 8, fromX: 8, wait: 1000, path: [...walk] });
    step(world);
    step(world);
    expect([hale.blocked > 0, hart.blocked > 0]).toEqual([true, true]);
    step(world, [{ type: "spawn", name: "Walker", program: "through", x: 5, y: 1 }]);
    const walker = world.actors[3] as Actor;
    expect(walker.path.at(-1)).toEqual({ x: 7, y: 1 });
    while ((walker.path.length > 0 || walker.moveTicksLeft > 0) && world.tick < 200) step(world);
    expect([walker.x, citizensOn(world, 8, 1)]).toEqual([7, 2]);
  });

  it.each([
    ["ends there", [{ x: 5, y: 3 }]],
    [
      "goes on into a monster",
      [
        { x: 5, y: 3 },
        { x: 6, y: 3 },
      ],
    ],
  ])(
    "a walker with a blow coming is not let onto a tile where two wait when its walk %s",
    (_, walk) => {
      // A biter on (5, 1) bites at Walker on (5, 2), which has rock either
      // side. Below it, on (5, 3), Hale and Hart are held up by the boulder
      // on (6, 3) with their walks left, and (5, 3) leads nowhere else.
      // Walker is held where it stands. When a citizen with a blow coming was
      // never held by others waiting, it stepped onto (5, 3) as a third.
      const tiles = map([
        "################",
        "#..............#",
        "#####.##########",
        "#####..#########",
        "################",
      ]);
      const programs = compileBots({ stay: "otherwise -> wait(100)", biter: BITER });
      const kinds = {
        ...KINDS,
        biter: { hp: 1000, damage: 3, windup: 6, recovery: 3, reach: 1 },
      };
      const world = createWorld(tiles, 1, programs, kinds);
      step(world, [
        { type: "spawn", name: "Rock", program: "stay", x: 6, y: 3, kind: "boulder" },
        { type: "spawn", name: "Hale", program: "stay", x: 5, y: 3 },
        { type: "spawn", name: "Hart", program: "stay", x: 5, y: 1 },
        { type: "spawn", name: "Walker", program: "stay", x: 5, y: 2 },
      ]);
      const [, hale, hart, walker] = world.actors as [Actor, Actor, Actor, Actor];
      Object.assign(hale, { wait: 1000, path: [{ x: 6, y: 3 }] });
      Object.assign(hart, {
        x: 5,
        y: 3,
        fromX: 5,
        fromY: 3,
        wait: 1000,
        path: [{ x: 6, y: 3 }],
      });
      walker.wait = 1000;
      step(world);
      step(world, [{ type: "spawn", name: "Bite", program: "biter", x: 5, y: 1, kind: "biter" }]);
      while (world.marks.length === 0 && world.tick < 50) step(world);
      expect(world.marks.map((m) => [m.x, m.y])).toEqual([[5, 2]]);
      expect([hale.blocked > 0, hart.blocked > 0]).toEqual([true, true]);
      walker.path = walk.map((p) => ({ ...p }));
      step(world);
      expect([walker.x, walker.y, walker.blocked]).toEqual([5, 2, 1]);
      expect(citizensOn(world, 5, 3)).toBe(2);
    },
  );
});
