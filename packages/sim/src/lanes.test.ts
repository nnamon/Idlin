// Citizens' walks keep to lanes (#886): of the walks to a goal that are as
// short as each other, each citizen takes the one nearest its own lane, so a
// crowd sent from one place to one fight spreads over the ground rather than
// walking it in single file.
import { describe, expect, it } from "vitest";
import { LANE_SIDE, laneOf, wayTo } from "./brain.ts";
import { putAt, setPath } from "./grid.ts";
import { type Point, TERRAINS, type TileMap } from "./map.ts";
import { compileBots } from "./tactics.ts";
import {
  type Actor,
  ADVENTURER,
  createWorld,
  hashWorld,
  restore,
  snapshot,
  step,
} from "./world.ts";

const SIZE = 40;
const PROGRAMS = compileBots({ still: "otherwise -> wait(100)" });

/** Open grass inside a rim of rock. */
function field(): TileMap {
  const grass = TERRAINS.indexOf("grass");
  const rock = TERRAINS.indexOf("rock");
  const tiles = Array.from({ length: SIZE * SIZE }, (_, i) => {
    const x = i % SIZE;
    const y = Math.floor(i / SIZE);
    return x === 0 || y === 0 || x === SIZE - 1 || y === SIZE - 1 ? rock : grass;
  });
  return { name: "field", width: SIZE, height: SIZE, tiles, places: [], nodes: [] };
}

/** `count` citizens standing along the top row, out of the way. */
function crowd(count: number) {
  const map = field();
  const world = createWorld(map, 1, PROGRAMS);
  step(
    world,
    Array.from({ length: count }, (_, i) => ({
      type: "spawn" as const,
      name: `C${i}`,
      program: "still",
      x: 2 + i,
      y: 2,
    })),
  );
  return { map, world };
}

const FROM: Point = { x: 10, y: 8 };
const TO: Point = { x: 18, y: 30 };

describe("walking lanes", () => {
  it("spread citizens sent from one tile to one goal over the ground, each walk as short as before", () => {
    const { world } = crowd(12);
    const citizens = world.actors.filter((a) => a.kind === ADVENTURER);
    expect(citizens).toHaveLength(12);
    const ways = citizens.map((c) => {
      const home = { x: c.x, y: c.y };
      putAt(world, c, FROM.x, FROM.y);
      const way = wayTo(world, c, TO);
      putAt(world, c, home.x, home.y);
      return way;
    });
    const shortest = Math.abs(TO.x - FROM.x) + Math.abs(TO.y - FROM.y);
    for (const way of ways) {
      expect(way).toHaveLength(shortest);
      expect(way.at(-1)).toEqual(TO);
    }
    // Half way there the twelve cross the row on five tiles, one a lane. With
    // one tie-break for everybody they all took one walk, and crossed on one.
    const row = (FROM.y + TO.y) / 2;
    const crossings = new Set(ways.map((way) => way.find((p) => p.y === row)?.x));
    expect(crossings.size).toBe(2 * LANE_SIDE + 1);
    // No two lanes walk the same way.
    const byLane = new Map<number, string>();
    citizens.forEach((c, i) => {
      const way = JSON.stringify(ways[i]);
      const lane = laneOf(c);
      for (const [other, seen] of byLane) if (other !== lane) expect(seen).not.toBe(way);
      byLane.set(lane, way);
    });
  });

  it("give every lane from -LANE_SIDE to LANE_SIDE to some of twenty citizens in a row", () => {
    const lanes = new Set(Array.from({ length: 20 }, (_, i) => laneOf({ id: 100 + i } as Actor)));
    expect([...lanes].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 2 * LANE_SIDE + 1 }, (_, i) => i - LANE_SIDE),
    );
  });

  it("give the same walks after a snapshot and resume as without one", () => {
    const { map, world } = crowd(6);
    for (const c of world.actors) {
      putAt(world, c, FROM.x + (c.id % 3), FROM.y);
      setPath(world, c, wayTo(world, c, TO));
    }
    for (let i = 0; i < 20; i++) step(world);
    const saved = snapshot(world);
    const resumed = restore(saved, map, PROGRAMS);
    // Both plan the rest of the walk again, so the restored citizens' lanes are used.
    for (const w of [world, resumed]) for (const c of w.actors) setPath(w, c, wayTo(w, c, TO));
    for (let i = 0; i < 40; i++) {
      step(world);
      step(resumed);
    }
    expect(hashWorld(resumed)).toBe(hashWorld(world));
  });
});
