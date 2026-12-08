import { terrainOf, walkable } from "./atlas.ts";
import { GUARD_LAST, landed, liftAt, siegeAt } from "./cycle.ts";
import { landingOf } from "./packs.ts";
import { type Actor, ADVENTURER, aboard, type World } from "./world.ts";

export type RampPhase = 0 | 1 | 2;

/** 0 before the siege, 1 while guards can hold, 2 when everyone boards. */
export function rampPhase(world: World): RampPhase {
  const { cycle, tick } = world;
  if (!cycle || !landed(cycle, tick) || tick < siegeAt(cycle)) return 0;
  return cycle.broke > 0 && tick >= liftAt(cycle) - GUARD_LAST ? 2 : 1;
}

export function rampFoot(world: World): { x: number; y: number; dx: number; dy: number } | null {
  const on = landingOf(world);
  if (!on || !world.cycle) return null;
  const x = on.landing.ramp.x - on.ox;
  const y = on.landing.ramp.y - on.oy;
  const { rampSide } = on.landing;
  return {
    x,
    y,
    dx: Number(rampSide === "east") - Number(rampSide === "west"),
    dy: Number(rampSide === "south") - Number(rampSide === "north"),
  };
}

/** The ground across the ramp's foot, nearest the middle lane first. */
export function guardPosts(world: World): { x: number; y: number }[] {
  const foot = rampFoot(world);
  if (!foot) return [];
  const { x, y, dx, dy } = foot;
  return [0, -1, 1, -2, 2]
    .map((lane) => ({ x: x + dx + lane * dy, y: y + dy - lane * dx }))
    .filter((p) => walkable(world.atlas, p.x, p.y));
}

/** How many rings out from the posts guards past the first five take ground. */
export const GUARD_REACH = 6;

/**
 * Ground for guards, nearest the foot first: the five posts, then the rings
 * round them out to GUARD_REACH, beside the ramp and out from it. The three
 * lanes straight out from the ramp past the posts stay open for those
 * coming in. Ramp and deck tiles are not guard ground, and nor is the ground
 * alongside the hull past the ramp's top row: where the ramp is on a short
 * side of the deck, guards there come home in single file to the ramp's side
 * and the last of them miss the lift.
 */
export function guardGround(world: World): { x: number; y: number }[] {
  const foot = rampFoot(world);
  if (!foot) return [];
  const { x, y, dx, dy } = foot;
  const ground: { x: number; y: number; ring: number; lane: number; off: number }[] = [];
  // The ramp is two tiles deep: the foot at 0 and its top row at -1.
  for (let along = -1; along <= GUARD_REACH + 1; along++)
    for (let lane = -GUARD_REACH; lane <= GUARD_REACH; lane++) {
      if (along !== 1 && Math.abs(lane) <= 1) continue;
      const px = x + along * dx + lane * dy;
      const py = y + along * dy - lane * dx;
      if (!walkable(world.atlas, px, py) || aboard(world.atlas, px, py)) continue;
      if (terrainOf(world.atlas, px, py) === "ramp") continue;
      // Steps from the posts' row, out or in.
      const off = along - 1;
      ground.push({ x: px, y: py, ring: Math.max(Math.abs(off), Math.abs(lane)), lane, off });
    }
  ground.sort(
    (a, b) =>
      a.ring - b.ring ||
      Math.abs(a.lane) - Math.abs(b.lane) ||
      Math.abs(a.off) - Math.abs(b.off) ||
      a.off - b.off ||
      a.lane - b.lane,
  );
  return ground.map(({ x, y }) => ({ x, y }));
}

/** Any living monster on a ramp tile holds the whole ramp. */
export function rampBlocker(world: World): Actor | undefined {
  return world.actors.find(
    (a) => a.kind !== ADVENTURER && a.hp > 0 && terrainOf(world.atlas, a.x, a.y) === "ramp",
  );
}

/** The blockage prevents boarding from the ground. Citizens already aboard can still move. */
export function cannotBoard(world: World, actor: Actor): boolean {
  return (
    actor.kind === ADVENTURER &&
    rampPhase(world) > 0 &&
    !aboard(world.atlas, actor.x, actor.y) &&
    rampBlocker(world) !== undefined
  );
}
