// The horde left on a landing at lift-off (#924). At lift-off every monster
// still on the landing turns from the city and falls back the way the horde
// came in: it walks to the nearest of the landing's gaps (`Landing.entries`)
// at its own step and leaves the world there. One that no walk joins to a gap
// stands where it is. Whatever is still left goes at the next legs-plant,
// when the city sets down on other ground.
//
// The monsters falling back are in `world.retreat`, out of `world.actors`, so
// nothing else in the world reads them: they strike nobody, nobody strikes
// them, they bar no walk and they count for no kill, drop or tally. What
// lift-off costs a citizen still outside is settled on the lift-off tick.
//
// Each one's walk is worked out on the landing's ground at lift-off and kept
// whole, since that ground is gone from the world from then on.

import { type Atlas, pointOf, stepTile, tileAt } from "./atlas.ts";
import { isInt32, stringInts } from "./hash.ts";
import type { Landing } from "./landing.ts";
import { NEIGHBOURS, type Point, TERRAINS } from "./map.ts";
import { slowed } from "./status.ts";
import {
  type Actor,
  ADVENTURER,
  type Kinds,
  LAID_KINDS,
  MOST_KIND_LEVEL,
  STEP_TICKS,
  type World,
} from "./world.ts";

/** A monster falling back from a landing the city has left. */
export interface Retreating {
  /** The tile it stands on, or is stepping onto. */
  readonly x: number;
  readonly y: number;
  /** Its id as an actor, which no actor has now. */
  readonly id: number;
  /** Its kind and level as an actor: a laid rank at a level from 1, or a content kind at 0. */
  readonly kind: string;
  readonly level: number;
  /** The tile it steps from, and the ticks left in that step, as for an actor. */
  readonly fromX: number;
  readonly fromY: number;
  readonly moveTicksLeft: number;
  /** Tiles still to step onto. The last is a tile of one of the landing's gaps. */
  readonly path: readonly Point[];
  /** Set for one that no walk joins to a gap: it stands where it is. */
  readonly stays?: true;
}

/** The ticks a step takes a monster falling back: its kind's step, unhurried by any status. */
export const retreatStep = (kinds: Kinds, m: Pick<Retreating, "kind" | "level">): number =>
  m.level > 0 ? STEP_TICKS : (kinds[m.kind]?.step ?? STEP_TICKS);

/** Whether a monster may cross a tile on its way out: walkable, off the deck and off the camp's ground. */
const crossable = (atlas: Atlas, tile: number): boolean =>
  atlas.open[tile] === true &&
  atlas.floor[tile] !== 1 &&
  TERRAINS[atlas.terrain[tile] as number] !== "camp";

/**
 * Takes every monster out of `world.actors` and gives each its walk out over
 * `world.atlas`, the ground of `landing` with the city on it, as `Retreating`s in
 * id order. A step under way is finished first, at its own pace; a wind-up
 * is dropped.
 */
export function retreatFrom(world: World, landing: Landing): Retreating[] {
  const monsters = world.actors.filter((a) => a.kind !== ADVENTURER);
  if (monsters.length === 0) return [];
  world.actors = world.actors.filter((a) => a.kind === ADVENTURER);
  const { atlas } = world;
  // Steps from the nearest gap, by one search out from all of them.
  const steps = new Int32Array(atlas.width * atlas.height).fill(-1);
  const queue: number[] = [];
  for (const entry of landing.entries)
    for (const g of entry.gap) {
      const tile = tileAt(atlas, g.x - landing.city.x, g.y - landing.city.y);
      if (tile < 0 || steps[tile] !== -1 || !crossable(atlas, tile)) continue;
      steps[tile] = 0;
      queue.push(tile);
    }
  for (let head = 0; head < queue.length; head++) {
    const tile = queue[head] as number;
    for (let d = 0; d < NEIGHBOURS.length; d++) {
      const next = stepTile(atlas, tile, d);
      if (next < 0 || steps[next] !== -1 || !crossable(atlas, next)) continue;
      steps[next] = (steps[tile] as number) + 1;
      queue.push(next);
    }
  }
  return monsters.map((a: Actor) => {
    const path: Point[] = [];
    let tile = tileAt(atlas, a.x, a.y);
    const reached = tile >= 0 && (steps[tile] as number) >= 0;
    while (reached && (steps[tile] as number) > 0) {
      const want = (steps[tile] as number) - 1;
      for (let d = 0; d < NEIGHBOURS.length; d++) {
        const next = stepTile(atlas, tile, d);
        if (next >= 0 && steps[next] === want) {
          tile = next;
          break;
        }
      }
      path.push(pointOf(atlas, tile));
    }
    return {
      id: a.id,
      kind: a.kind,
      level: a.level,
      x: a.x,
      y: a.y,
      fromX: a.fromX,
      fromY: a.fromY,
      moveTicksLeft: a.moveTicksLeft,
      path,
      ...(reached ? {} : { stays: true as const }),
    };
  });
}

/**
 * The fall-back's part of a tick: each monster left takes its step, and one
 * whose walk is done is at its gap and leaves the world.
 */
export function runRetreat(world: World): void {
  const retreat = world.retreat;
  if (!retreat) return;
  // Each one is replaced rather than moved in place: these are not actors,
  // and grid.ts keeps only actors' tiles.
  const kept: Retreating[] = [];
  for (const m of retreat) {
    if (m.moveTicksLeft > 1) {
      kept.push({ ...m, moveTicksLeft: m.moveTicksLeft - 1 });
      continue;
    }
    // Its step is done this tick, or it had none under way.
    const at: Retreating = { ...m, fromX: m.x, fromY: m.y, moveTicksLeft: 0 };
    if (m.stays) {
      kept.push(at);
      continue;
    }
    const [next, ...rest] = m.path;
    if (!next) continue;
    kept.push({
      ...at,
      x: next.x,
      y: next.y,
      moveTicksLeft: retreatStep(world.kinds, m),
      path: rest,
    });
  }
  if (kept.length > 0) world.retreat = kept;
  else delete world.retreat;
}

/** The monsters left, as numbers for the world's hash; nothing while there are none. */
export const retreatInts = (world: World): number[] =>
  world.retreat
    ? [
        -3,
        world.retreat.length,
        ...world.retreat.flatMap((m) => [
          m.id,
          ...stringInts(m.kind),
          m.level,
          m.x,
          m.y,
          m.fromX,
          m.fromY,
          m.moveTicksLeft,
          m.stays ? 1 : 0,
          m.path.length,
          ...m.path.flatMap((p) => [p.x, p.y]),
        ]),
      ]
    : [];

/** A walk is at most this long: one tile at a time over the largest ground a world can have. */
const MOST_PATH = 65_536;

const isPoint = (raw: unknown): raw is Point =>
  typeof raw === "object" &&
  raw !== null &&
  !Array.isArray(raw) &&
  Object.keys(raw).length === 2 &&
  isInt32((raw as Point).x) &&
  isInt32((raw as Point).y);
const beside = (a: Point, b: Point): boolean => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;

/**
 * The monsters left as a save holds them, or null if they are not what a
 * world could hold: a non-empty list in rising id order below `nextActorId`,
 * each a laid rank at a level from 1 to MOST_KIND_LEVEL or one of `kinds` at
 * level 0, mid-step only onto a tile beside the one it steps from and for no
 * longer than its step slowed by a chill (as `readState` has it for an
 * actor), and a walk of tiles each beside the one before.
 * That no actor has one of these ids is checked once the actors are read.
 */
export function readRetreat(raw: unknown, nextActorId: number, kinds: Kinds): Retreating[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length >= nextActorId) return null;
  const out: Retreating[] = [];
  let last = 0;
  for (const item of raw as unknown[]) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return null;
    const { id, kind, level, x, y, fromX, fromY, moveTicksLeft, path, stays, ...rest } =
      item as Record<string, unknown>;
    if (Object.keys(rest).length > 0) return null;
    if (!isInt32(id) || id <= last || id >= nextActorId) return null;
    last = id;
    if (typeof kind !== "string" || !isInt32(level)) return null;
    if (
      level > 0
        ? !(LAID_KINDS as readonly string[]).includes(kind) || level > MOST_KIND_LEVEL
        : level !== 0 || kind === ADVENTURER || !Object.hasOwn(kinds, kind)
    )
      return null;
    const at = { x, y };
    const from = { x: fromX, y: fromY };
    if (!isPoint(at) || !isPoint(from) || !isInt32(moveTicksLeft)) return null;
    // A step under way at lift-off is finished at its own pace, which a chill may have slowed.
    const step = slowed(retreatStep(kinds, { kind, level }));
    if (moveTicksLeft < 0 || moveTicksLeft > step) return null;
    if (moveTicksLeft > 0 ? !beside(from, at) : from.x !== at.x || from.y !== at.y) return null;
    if (stays !== undefined && stays !== true) return null;
    if (!Array.isArray(path) || path.length > MOST_PATH || (stays && path.length > 0)) return null;
    let prev: Point = at;
    for (const p of path as unknown[]) {
      if (!isPoint(p) || !beside(prev, p)) return null;
      prev = p;
    }
    out.push({
      id,
      kind,
      level,
      x: at.x,
      y: at.y,
      fromX: from.x,
      fromY: from.y,
      moveTicksLeft,
      path: (path as Point[]).map((p) => ({ x: p.x, y: p.y })),
      ...(stays ? { stays: true as const } : {}),
    });
  }
  return out;
}
