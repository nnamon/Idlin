import { linked, walkable } from "./atlas.ts";
import { halves, LIFT_TALLY, landed } from "./cycle.ts";
import { blackAt } from "./front.ts";
import { isInt32, stringInts } from "./hash.ts";
import { NEIGHBOURS, type Point } from "./map.ts";
import { type Actor, ADVENTURER, aimToward, kindOf, mending, type World } from "./world.ts";

export const AID_TICKS = 40;
export const AID_GRACE = 30;
export const WINCH_WAIT = 150;
export const SELF_UP = 300;
export const WINCH_REST = 200;
export const LIFT_LINE = 40;
export { LIFT_TALLY };
export const LINE_SCALE = 10_000;
export const AWAY_TICKS = 12_000;
export const NO_DOWN = 9999;

export interface Down {
  readonly at: number;
  readonly beforeBreak: boolean;
}

export interface Aid {
  readonly target: number;
  readonly at: number;
}

export interface Winch extends Point {
  readonly at: number;
  readonly ticks: number;
  /** How much of the rope was already wound in when lift-off took over. */
  readonly wound?: number;
  /** The lift's tally entry. A rescue line has no loss entry. */
  readonly loss?: string;
}

export const onLine = (line: Winch | undefined, tick: number): boolean =>
  line !== undefined && tick < line.at + line.ticks;

const steps = (a: Point, b: Point): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export const canKneel = (world: World, at: Point, body: Actor): boolean =>
  linked(world.atlas, at.x, at.y, body.x, body.y) && !blackAt(world, at.x, at.y);

const canAid = (helper: Actor, body: Actor): boolean =>
  helper.kind === ADVENTURER &&
  helper !== body &&
  !mending(helper) &&
  body.down !== undefined &&
  !body.winch;

/** The fallen within the requested radius, with the flag first and ties by id. */
export function nearestDown(world: World, helper: Actor, radius: number): Actor | undefined {
  if (helper.kind !== ADVENTURER || !world.cycle || radius < 1 || radius > 20) return undefined;
  let best: Actor | undefined;
  let nearest = radius + 1;
  for (const body of world.actors) {
    const distance = steps(helper, body);
    if (distance > radius || !canAid(helper, body) || aidTiles(world, body).length === 0) continue;
    // Leave a casualty to the citizen already beside it.
    if (world.actors.some((a) => a !== helper && a.aid?.target === body.id)) continue;
    if (helper.flagOn === body.id) return body;
    if (distance >= nearest) continue;
    best = body;
    nearest = distance;
  }
  return best;
}

/** Clear footing beside the body, including across the edge of the black. */
export const aidTiles = (world: World, body: Actor): Point[] =>
  NEIGHBOURS.map(([dx, dy]) => ({ x: body.x + dx, y: body.y + dy })).filter((p) =>
    canKneel(world, p, body),
  );

export function startAid(world: World, helper: Actor, body: Actor): void {
  helper.aid = { target: body.id, at: world.tick };
  helper.aim = aimToward(helper, body.x - helper.x, body.y - helper.y);
}

export function aidRadius(world: World, actor: Actor): number {
  const program = world.programs[actor.program];
  const at = program?.params.findIndex((p) => p.name === "aid") ?? -1;
  return at === -1 ? 9 : (actor.params[at] as number);
}

export function aiding(world: World, helper: Actor, body: Actor): boolean {
  return (
    canAid(helper, body) &&
    helper.hp > 0 &&
    helper.status.freeze === 0 &&
    helper.recover === 0 &&
    helper.windup === 0 &&
    helper.moveTicksLeft === 0 &&
    helper.path.length === 0 &&
    canKneel(world, helper, body)
  );
}

export function getUp(world: World, body: Actor): void {
  delete body.down;
  body.hp = Math.max(1, Math.floor((kindOf(world, body).hp * 3) / 10));
}

export function winchFrom(world: World, body: Actor, loss?: string): Winch {
  // Four ticks per tile, with a full second for even the shortest rope.
  const ticks = loss === undefined ? Math.max(10, steps(body, { x: 0, y: 0 }) * 4) : LIFT_LINE;
  if (loss === undefined) return { x: body.x, y: body.y, at: world.tick, ticks };
  const old = body.winch;
  const wound = old
    ? Math.min(LINE_SCALE, Math.floor(((world.tick - old.at) * LINE_SCALE) / old.ticks))
    : 0;
  return { x: body.x, y: body.y, at: world.tick, ticks, loss, ...(wound === 0 ? {} : { wound }) };
}

export function rescueInts(a: Actor): number[] {
  const { down, aid, winch, safeUntil, strippedAt } = a;
  return [
    ...(down ? [-4, ...halves(down.at), Number(down.beforeBreak)] : []),
    ...(aid ? [-5, aid.target, ...halves(aid.at)] : []),
    ...(winch
      ? [
          -6,
          winch.x,
          winch.y,
          ...halves(winch.at),
          winch.ticks,
          winch.wound ?? 0,
          ...stringInts(winch.loss ?? ""),
        ]
      : []),
    ...(safeUntil === undefined ? [] : [-7, ...halves(safeUntil)]),
    ...(strippedAt === undefined ? [] : [-8, ...halves(strippedAt)]),
  ];
}

/** Checks the rescue fields shared by saves and viewer messages. */
export function readRescue(world: World, actor: Actor, raw: Record<string, unknown>): boolean {
  const { down, aid, winch, safeUntil, strippedAt } = raw;
  if ([down, aid, winch, safeUntil, strippedAt].every((v) => v === undefined)) return actor.hp > 0;
  const { cycle, tick } = world;
  if (!cycle || actor.kind !== ADVENTURER) return false;
  const past = (n: unknown): n is number =>
    typeof n === "number" && Number.isSafeInteger(n) && n > 0 && n <= tick;
  if (down !== undefined) {
    if (typeof down !== "object" || down === null || !landed(cycle, tick)) return false;
    const { at, beforeBreak } = down as Record<string, unknown>;
    if (
      actor.hp !== 0 ||
      !past(at) ||
      typeof beforeBreak !== "boolean" ||
      beforeBreak !== (cycle.broke === 0 || at < cycle.broke) ||
      actor.path.length > 0 ||
      actor.moveTicksLeft > 0 ||
      actor.windup > 0
    )
      return false;
    actor.down = { at, beforeBreak };
  } else if (actor.hp === 0) return false;
  if (aid !== undefined) {
    if (typeof aid !== "object" || aid === null || actor.down) return false;
    const { target, at } = aid as Record<string, unknown>;
    if (!isInt32(target) || target <= 0 || !past(at) || tick - at >= AID_TICKS) return false;
    actor.aid = { target, at };
  }
  if (winch !== undefined) {
    if (typeof winch !== "object" || winch === null) return false;
    const { x, y, at, ticks, loss, wound } = winch as Record<string, unknown>;
    if (!isInt32(x) || !isInt32(y) || !past(at) || !isInt32(ticks) || ticks < 10 || ticks > 1024)
      return false;
    if (loss === undefined) {
      if (
        wound !== undefined ||
        !actor.down ||
        x !== actor.x ||
        y !== actor.y ||
        tick >= at + ticks
      )
        return false;
    } else if (
      typeof loss !== "string" ||
      loss.length > 1024 ||
      ticks !== LIFT_LINE ||
      actor.down ||
      tick >= at + LIFT_TALLY ||
      walkable(world.atlas, x, y)
    )
      return false;
    if (wound !== undefined && (!isInt32(wound) || wound < 1 || wound > LINE_SCALE)) return false;
    actor.winch = {
      x,
      y,
      at,
      ticks,
      ...(loss === undefined ? {} : { loss }),
      ...(wound === undefined ? {} : { wound }),
    };
  }
  if (safeUntil !== undefined) {
    if (
      typeof safeUntil !== "number" ||
      !Number.isSafeInteger(safeUntil) ||
      safeUntil <= tick ||
      safeUntil > tick + AID_GRACE ||
      actor.down
    )
      return false;
    actor.safeUntil = safeUntil;
  }
  if (strippedAt !== undefined) {
    if (!past(strippedAt)) return false;
    actor.strippedAt = strippedAt;
  }
  return true;
}
