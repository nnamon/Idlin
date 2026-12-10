// The walk home past monsters from the sighting (#870): a way that keeps
// clear of them where one is not much longer than the way through.
import { describe, expect, it } from "vitest";
import { terrainOf, tileAt, walkable } from "./atlas.ts";
import { CLEAR_STEPS, CLEAR_TILES, wayTo } from "./brain.ts";
import { type Cycle, SIGHTING } from "./cycle.ts";
import { deckMap } from "./deck.ts";
import { fieldTo, nthTile } from "./field.ts";
import { cutOff } from "./front.ts";
import { putAt, setPath } from "./grid.ts";
import { type Point, placeConstants } from "./map.ts";
import { compileBots } from "./tactics.ts";
import { botSources, campMonsters, shippedPrograms } from "./testing.ts";
import {
  type Actor,
  ADVENTURER,
  aboard,
  createCity,
  homeOf,
  type Input,
  STEP_TICKS,
  step,
  stepTicks,
} from "./world.ts";

const chebyshev = (a: Point, b: Point): number =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

describe("the walk home past a guard line (#870)", () => {
  // City seed 4 (seed 10 before the land's edge, #891, whose line then left
  // the walk round no room past its end), one citizen with a margin of 240
  // seconds, so that it turns back on its first decision from the sighting.
  // At the sighting it is put
  // on the first tile of the walk out from the hold that is 70 steps from
  // it, has nobody within 8 tiles, and whose way home the black leaves open
  // for three times that walk. A line of seven guards then stands across its
  // way home, square to it, at the first place from 6 steps on where all
  // seven tiles are open ground. A guard never moves, strikes whoever stands
  // beside it along the grid every 5 ticks, and has more life than the
  // citizen can take off before lift-off. Going round the guards' own tiles
  // only, as it did before #870, the walk passed beside the line's end and
  // took 4 blows.
  const BEASTS = campMonsters();
  const GUARD = compileBots({
    guard:
      'when threat_distance <= 1 as "strike" -> attack(threat_x, threat_y)\notherwise as "stand" -> wait(5)',
  });
  const FAR = 70;
  const guarded = () => {
    const programs = {
      ...shippedPrograms(),
      ...BEASTS.programs,
      ...GUARD,
      ...compileBots({ deckhand: botSources().deckhand as string }, placeConstants(deckMap(1))),
    };
    const kinds = {
      ...BEASTS.kinds,
      guard: { hp: 100_000, damage: 25, windup: 1, recovery: 4, reach: 1 },
    };
    const world = createCity(4, programs, kinds);
    const join: Input = { type: "join", account: "1000", name: "chatter_0", role: "viewer" };
    step(world, [join]);
    step(world, [{ type: "param", account: "1000", name: "margin", value: "240" }]);
    const me = world.actors.find((a) => a.kind === ADVENTURER) as Actor;
    const rules = world.programs.deckhand?.rules ?? [];
    const cycle = world.cycle as Cycle;
    while (world.tick < cycle.start + SIGHTING) step(world);
    const home = homeOf(world);
    const field = fieldTo(world, tileAt(world.atlas, home.x, home.y));
    const pace = stepTicks(world, me);
    let start: Point | null = null;
    for (let i = 0; start === null; i++) {
      const tile = nthTile(world, field, i);
      if (tile < 0) break;
      if ((field.steps[tile] as number) < FAR) continue;
      const x = world.atlas.left + (tile % world.atlas.width);
      const y = world.atlas.top + Math.floor(tile / world.atlas.width);
      const cut = cutOff(world, { x, y }, pace);
      if (cut !== null && cut < world.tick + 3 * FAR * pace) continue;
      if (world.actors.some((a) => a.hp > 0 && chebyshev(a, { x, y }) <= 8)) continue;
      start = { x, y };
    }
    if (!start) throw new Error("no start");
    putAt(world, me, start.x, start.y);
    const way = wayTo(world, me, home);
    let line: Point[] = [];
    for (let k = 5; k < way.length - 1 && line.length === 0; k++) {
      const at = way[k] as Point;
      const next = way[k + 1] as Point;
      const dx = next.y - at.y;
      const dy = -(next.x - at.x);
      const tiles = [-3, -2, -1, 0, 1, 2, 3].map((i) => ({ x: at.x + i * dx, y: at.y + i * dy }));
      const open = tiles.every(
        (p) =>
          walkable(world.atlas, p.x, p.y) &&
          terrainOf(world.atlas, p.x, p.y) !== "camp" &&
          !aboard(world.atlas, p.x, p.y) &&
          !world.actors.some((a) => a.x === p.x && a.y === p.y),
      );
      if (open) line = tiles;
    }
    step(
      world,
      line.map((p, i) => ({
        type: "spawn" as const,
        name: `Guard${i}`,
        program: "guard",
        kind: "guard",
        x: p.x,
        y: p.y,
      })),
    );
    // It decides afresh, with the line standing.
    putAt(world, me, start.x, start.y);
    setPath(world, me, []);
    me.wait = 0;
    const lined = world.tick;
    let turned = "";
    let blows = 0;
    let nearest = Number.MAX_SAFE_INTEGER;
    let aboardAt = -1;
    while (aboardAt < 0 && world.tick < cycle.start + SIGHTING + 2000) {
      for (const e of step(world)) {
        if (e.type === "hit" && e.target === me.id) blows++;
        if (e.type === "decide" && e.actor === me.id && turned === "") turned = rules[e.rule] ?? "";
      }
      for (const g of line) nearest = Math.min(nearest, chebyshev(g, me));
      if (aboard(world.atlas, me.x, me.y)) aboardAt = world.tick;
    }
    return {
      turned,
      guards: world.actors.filter((a) => a.kind === "guard").length,
      blows,
      nearest,
      took: aboardAt < 0 ? -1 : aboardAt - lined,
      // The ticks the way through would take with nobody in it.
      through: way.length * pace,
    };
  };

  it("goes round the line, out of the guards' reach, and gets aboard with no blow taken", () => {
    const run = guarded();
    expect(run.turned).toBe("turn back");
    expect(run.guards).toBe(7);
    expect(run.blows).toBe(0);
    expect(run.nearest).toBeGreaterThan(CLEAR_TILES);
    expect(run.took).toBeGreaterThan(0);
    expect(run.took).toBeLessThanOrEqual(run.through + CLEAR_STEPS * STEP_TICKS);
  });
});
