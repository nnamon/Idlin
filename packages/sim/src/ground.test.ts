// Two citizens to a tile on a landing's ground (#460, docs/decisions/0044),
// on small maps: walking past two who stand still, a crowd at a monster that
// shuts a corridor, and one at a monster with a way round.
import { describe, expect, it } from "vitest";
import { tileAt } from "./atlas.ts";
import { parseMap, type TileMap } from "./map.ts";
import { compileBots } from "./tactics.ts";
import { type Actor, ADVENTURER, createWorld, type Input, step, type World } from "./world.ts";

/** A map from rows of `.` (grass) and `#` (rock). */
function map(rows: string[]): TileMap {
  return parseMap({
    name: "ground",
    width: (rows[0] as string).length,
    height: rows.length,
    legend: { ".": "grass", "#": "rock" },
    rows,
    places: {},
  });
}

// Something that stands in the way and never moves.
const KINDS = { boulder: { hp: 100, damage: 0, windup: 1, recovery: 0, reach: 1 } };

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
    // full tile, by 239 and 259. Now by 224 and 229.
    for (const [count, by] of [
      [6, 224],
      [12, 229],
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
