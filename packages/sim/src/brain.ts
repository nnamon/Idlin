// Where a program meets the world: answers its sensors and carries out the one
// action it commits. Called when an actor has nothing left to do.

import { type Atlas, pointOf, stepTile, tileAt, walkable } from "./atlas.ts";
import { atBank, BAG_SLOTS, banked, carrying, deposit, freeSlots, GOODS, withdraw } from "./bag.ts";
import { PER_TILE } from "./deck.ts";
import { aidRadius, aidTiles, canKneel, NO_DOWN, nearestDown, startAid } from "./downs.ts";
import type { Drop } from "./drops.ts";
import { type Field, fieldTo, nthTile, partOf, stepsTo, workOf } from "./field.ts";
import {
  BLACK_GRACE,
  blackClock,
  cutClock,
  cutOff,
  hordeDistance,
  keepsOff,
  pressed,
  sightingBand,
  wayOut,
} from "./front.ts";
import {
  atFire,
  COOK_TICKS,
  cook,
  eat,
  GATHER_TICKS,
  NO_NODE,
  nearestNode,
  work,
} from "./gather.ts";
import {
  addMark,
  allAt,
  countWithin,
  firstAt,
  gridOf,
  marksOn,
  nearest,
  onGround,
  setPath,
  tallyOf,
  tileOf,
} from "./grid.ts";
import { dropSteps, nearestDrop, pickUp, slotsOf } from "./haul.ts";
import { continueWork, nearestWork, startWork } from "./landing-work.ts";
import { NEIGHBOURS, type Point, TERRAINS } from "./map.ts";
import { FIRST_LANDING_NODE } from "./nodes.ts";
import {
  FLAG_NONE,
  flagDown,
  flagPlace,
  frontEta,
  HEARD_MOST,
  heedOf,
  liftEta,
  NO_WAY,
  wayHome,
  wayTicks,
} from "./orders.ts";
import { blowCountsAt, denNear, NO_PACK, packNear, pocketsAt } from "./packs.ts";
import { findPath, scratchFor } from "./path.ts";
import { man, musterAt, onDeck } from "./posts.ts";
import { BOARDERS_PER_TILE, gunPost, isBoarder, raidTarget } from "./raid.ts";
import { cannotBoard, guardGround, rampBlocker, rampFoot, rampPhase } from "./ramp.ts";
import { nextInt } from "./rng.ts";
import { holds, inBubble, shieldLeft, sidePoint, siegeTarget } from "./siege.ts";
import { levelFor, SKILLS } from "./skills.ts";
import { syscall } from "./syscalls.ts";
import { FAULTS, type Program, runDecision } from "./vm.ts";
import { drinkOf, isLine } from "./weapons.ts";
import {
  type Actor,
  ADVENTURER,
  aimToward,
  blockerAt,
  blowTiles,
  blowTimesOf,
  canStep,
  enemies,
  homeOf,
  kindOf,
  MOST_REACH,
  mending,
  reachOf,
  stepTicks,
  strikesFrom,
  type World,
  type WorldEvent,
} from "./world.ts";

/** Ticks an actor stands still after `idle` or an action that came to nothing; also the shortest `wait`. */
export const IDLE_TICKS = 5;
/** Ticks an actor stands confused after its program faults, before it tries again. */
export const CONFUSED_TICKS = 30;
export const MAX_WAIT_ACTION_TICKS = 600;
/** What `threat_distance` answers when there is no enemy. */
export const NO_THREAT = 9999;
/** How many tiles `flee` walks at most. */
export const FLEE_STEPS = 3;
/** How many steps ahead `flee` looks for somewhere farther away. */
export const FLEE_SIGHT = 8;
/** Where `stalled` stops counting. */
export const MAX_STALLED = 1000;
const RAMP_TERRAIN = TERRAINS.indexOf("ramp");
/** How many ways to free ground a guard tries in one decision. */
const GUARD_TRIES = 3;
/** How many steps ahead of the black a guard gives up its ground. */
const GUARD_GIVE = 3;

export function think(world: World, actor: Actor, events: WorldEvent[]): void {
  // Even while it waits: the first of three on a tile to be updated is the one
  // that moves, and the other two stay.
  if (settle(world, actor)) return;
  const program = world.programs[actor.program] as Program;
  const stance =
    actor.program === "deckhand" ? program.params.findIndex((p) => p.name === "stance") : -1;
  const careful = program?.params[stance]?.values[actor.params[stance] as number] === "careful";
  const workThreat = careful && world.plate !== null && onGround(gridOf(world), true) > 0;
  if (actor.work) {
    if (danger(world, actor, actor.x, actor.y) || (workThreat && nearWorkThreat(world, actor)))
      actor.work = null;
    else if (continueWork(world, actor, events)) return;
  }
  if (actor.wait > 0) {
    actor.wait--;
    return;
  }
  // Nothing changes while the program decides, so the nearest enemy, and the
  // nearest node of each kind, are looked for once, the first time a sensor asks.
  let enemy: Actor | undefined | null = null;
  const foe = (): Actor | undefined => {
    if (enemy === null) enemy = threat(world, actor);
    return enemy;
  };
  const nodes = new Map<number, Point | null>();
  const node = (kind: number): Point | null => {
    let side = nodes.get(kind);
    if (side === undefined) {
      side =
        kind >= FIRST_LANDING_NODE
          ? nearestWork(
              world,
              actor,
              kind,
              workThreat ? (at) => quietApproach(world, actor, at) : undefined,
            )
          : nearestNode(world, actor, kind);
      nodes.set(kind, side);
    }
    return side;
  };
  // The packs and dens `pack_*` and `den_*` find, by their argument, looked for once each.
  const packs = new Map<number, Actor | undefined>();
  const flagPacks = new Map<number, Actor | undefined>();
  const dens = new Map<number, Point | undefined>();
  const drops = new Map<number, Drop | undefined>();
  let boarder: Actor | undefined | null = null;
  let bar: Bar | null | undefined;
  const near: Near = {
    boarder: () => {
      if (boarder === null) boarder = raidTarget(world, actor);
      return boarder;
    },
    bar: () => {
      if (bar === undefined) bar = barHome(world, actor);
      return bar;
    },
    flagPack: (n) => {
      if (!flagPacks.has(n)) {
        const flag = flagPlace(world, actor);
        flagPacks.set(n, flag ? packNear(world, actor, n, flag) : undefined);
      }
      return flagPacks.get(n);
    },
    drop: (n) => {
      if (!drops.has(n)) drops.set(n, nearestDrop(world, actor, n));
      return drops.get(n);
    },
    pack: (n) => {
      if (!packs.has(n)) packs.set(n, packNear(world, actor, n));
      return packs.get(n);
    },
    den: (n) => {
      if (!dens.has(n)) dens.set(n, denNear(world, actor, n));
      return dens.get(n);
    },
  };
  const decision = runDecision(
    program,
    actor.memory,
    (id, args) => sense(world, actor, foe, node, near, id, args),
    actor.params,
  );
  actor.rule = decision.rule;
  actor.heed = heedOf(program, actor, decision.rule);
  actor.fault = FAULTS.indexOf(decision.fault);
  if (!decision.action) {
    actor.wait = CONFUSED_TICKS;
    events.push({ type: "fault", tick: world.tick, actor: actor.id, fault: decision.fault });
    return;
  }
  events.push({
    type: "decide",
    tick: world.tick,
    actor: actor.id,
    rule: decision.rule,
    action: syscall(decision.action.id)?.name ?? "",
  });
  act(world, actor, decision.action.id, decision.action.args, events);
}

const steps = (a: Point, b: Point): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/**
 * The nearest enemy, the one with the lowest id if several are as near. A
 * citizen mending after a down is nobody's enemy, and a laid monster whose
 * pocket a citizen is outside of is none of that citizen's: its blows would
 * do nothing there.
 */
function threat(world: World, actor: Actor): Actor | undefined {
  const grid = gridOf(world);
  // A citizen's enemies are monsters, and a monster's citizens.
  if (onGround(grid, actor.kind === ADVENTURER) === 0) return undefined;
  const at = actor.kind === ADVENTURER && world.plate ? pocketsAt(world, actor.x, actor.y) : null;
  return nearest(
    grid,
    actor.x,
    actor.y,
    world.atlas,
    (other) =>
      enemies(actor, other) && !mending(other) && (at === null || blowCountsAt(world, at, other)),
  );
}

/** The same threats and four-step reach as Deckhand's "keep clear" rule. */
function nearWorkThreat(world: World, at: Point): boolean {
  const pockets = pocketsAt(world, at.x, at.y);
  return (
    countWithin(
      gridOf(world),
      at.x,
      at.y,
      4,
      world.atlas,
      (other) =>
        other.kind !== ADVENTURER && !mending(other) && blowCountsAt(world, pockets, other),
    ) > 0
  );
}

/** Check the route a work walk would take, including detours around water or crowds. */
function quietApproach(world: World, actor: Actor, to: Point): boolean {
  if (nearWorkThreat(world, to)) return false;
  if (steps(actor, to) === 0) return true;
  const way = wayTo(world, actor, to, actor.stalled > 0);
  const end = way[way.length - 1];
  return end?.x === to.x && end.y === to.y && way.every((at) => !nearWorkThreat(world, at));
}

/** How near, in steps, someone stands to count as one of the nearest enemy's friends for `threat_friends`. */
export const FRIENDS_REACH = 4;

/**
 * How many of `actor`'s own kind, itself and anyone mending left out, stand
 * within `reach` steps of it. A reach below 0 finds nobody.
 */
const friendsWithin = (world: World, actor: Actor, reach: number): number =>
  countWithin(
    gridOf(world),
    actor.x,
    actor.y,
    reach,
    world.atlas,
    (other) => other !== actor && other.kind === actor.kind && !mending(other),
  );

/** Ticks until an enemy's attack lands on a tile, or 0 if none is coming. */
export function danger(world: World, actor: Actor, x: number, y: number): number {
  if (!walkable(world.atlas, x, y)) return 0;
  const grid = gridOf(world);
  let soonest = 0;
  for (const mark of marksOn(grid, tileOf(grid, x, y))) {
    if (mark.x !== x || mark.y !== y) continue;
    const attacker = grid.byId.get(mark.by);
    if (!attacker || !enemies(actor, attacker)) continue;
    if (soonest === 0 || attacker.windup < soonest) soonest = attacker.windup;
  }
  return soonest;
}

/**
 * How many citizens other than `actor` stand still on (x, y): no walk left.
 * One on the last step of its walk counts, though the step is still under
 * way: its walk's end is no longer counted as one (see `stepOff`), and it
 * stops there within a step's ticks (#522).
 */
function stillOn(world: World, actor: Actor, x: number, y: number): number {
  return allAt(
    gridOf(world),
    x,
    y,
    (other) =>
      other !== actor && other.kind === ADVENTURER && !other.down && other.path.length === 0,
  ).length;
}

/**
 * Whether PER_TILE citizens other than `actor` stand still on (x, y).
 * Citizens pass through each other while walking, but no more than PER_TILE
 * stop on one tile, on the deck or the ground.
 */
export function full(world: World, actor: Actor, x: number, y: number): boolean {
  return stillOn(world, actor, x, y) >= PER_TILE;
}

/**
 * The citizens other than `actor` waiting on (x, y), in update order: those
 * standing still there (see `stillOn`), and those held up there with a walk
 * left. One held up is not mid-step and has waited at least one tick
 * (`blocked`, see updateActor); one given a walk that has not stepped yet is
 * not held up. One still stepping onto (x, y) counts too if someone bars its
 * next tile, as it will be held there when the step is done (#522).
 */
export function waitingOn(world: World, actor: Actor, x: number, y: number): Actor[] {
  return allAt(gridOf(world), x, y, (other) => {
    if (other === actor || other.kind !== ADVENTURER || other.down) return false;
    const next = other.path[0];
    if (!next) return true;
    if (other.moveTicksLeft === 0) return other.blocked > 0;
    return blockerAt(world, next.x, next.y, other) !== undefined;
  });
}

/** How far a citizen held up as a third walks to make way (see `makeWay`). */
export const MAKE_WAY_STEPS = 3;

/**
 * A citizen held up with a walk left, on a tile where PER_TILE others already
 * wait (see `waitingOn`), makes way rather than wait there as a third (#472).
 * Those who waited there first stay. It walks to the nearest tile with room,
 * no more than MAKE_WAY_STEPS off, round monsters: a tile with fewer than
 * PER_TILE citizens on it or walking to it, and no blow about to land on it
 * (its next tile never has room: a monster or PER_TILE waiting citizens hold
 * it there); one on the deck stays on it, and from the horn one on the ramp
 * keeps to the ramp and the deck, so it does not step off and board again on
 * its way home. Of the nearest, the one
 * nearest its walk's end, then the first found. Its walk then comes back the
 * same way and goes on as before, so it is held where it stands until there
 * is room ahead, and a crowd held at a monster spreads round the front and
 * queues back from it. The way there, or [] if it stays: it is not a third,
 * or nowhere near has room. A busy ramp edge is barred on the first step.
 */
export function makeWay(world: World, actor: Actor, busyEdge?: Point): Point[] {
  const [next] = actor.path;
  const end = actor.path[actor.path.length - 1];
  if (actor.kind !== ADVENTURER || !next || !end) return [];
  if (waitingOn(world, actor, actor.x, actor.y).length < PER_TILE) return [];
  const { atlas } = world;
  const grid = gridOf(world);
  const { standing, monsters, ending } = tallyOf(grid);
  const start = tileAt(atlas, actor.x, actor.y);
  const deck = atlas.floor[start] === 1;
  const blockedRamp = cannotBoard(world, actor);
  const homeward = !!world.cycle?.broke && atlas.map.tiles[start] === RAMP_TERRAIN;
  const cameFrom = new Map<number, number>([[start, start]]);
  let ring: Point[] = [{ x: actor.x, y: actor.y }];
  for (let steps = 1; steps <= MAKE_WAY_STEPS && ring.length > 0; steps++) {
    const out: Point[] = [];
    let best = -1;
    let bestScore = 0;
    for (const at of ring) {
      const from = tileAt(atlas, at.x, at.y);
      for (const [dx, dy] of NEIGHBOURS) {
        const x = at.x + dx;
        const y = at.y + dy;
        if (steps === 1 && busyEdge?.x === x && busyEdge.y === y) continue;
        if (!canStep(world, actor, at.x, at.y, x, y) || blockerAt(world, x, y, actor)) continue;
        const tile = tileAt(atlas, x, y);
        if (blockedRamp && atlas.map.tiles[tile] === RAMP_TERRAIN) continue;
        if (cameFrom.has(tile) || (deck && atlas.floor[tile] !== 1)) continue;
        if (homeward && atlas.map.tiles[tile] !== RAMP_TERRAIN && atlas.floor[tile] !== 1) continue;
        cameFrom.set(tile, from);
        out.push({ x, y });
        const people =
          (standing[tile] as number) - (monsters[tile] as number) + (ending[tile] as number);
        if (people >= PER_TILE || danger(world, actor, x, y) > 0) continue;
        const score = Math.abs(end.x - x) + Math.abs(end.y - y);
        if (best < 0 || score < bestScore) [best, bestScore] = [tile, score];
      }
    }
    if (best >= 0) {
      const way: Point[] = [];
      for (let k = best; k !== start; k = cameFrom.get(k) as number) way.push(pointOf(atlas, k));
      return way.reverse();
    }
    ring = out;
  }
  return [];
}

/**
 * Whether PER_TILE citizens other than `actor` stop on (x, y): they wait
 * there, standing still or held up (see `waitingOn`), or a walk ends there.
 * A citizen's walk_to, step_to and step_clear do not end on such a tile, so
 * a `step_clear` goes on past two held walkers rather than be held behind
 * them in the blow (#522).
 */
function crowded(world: World, actor: Actor, x: number, y: number): boolean {
  const grid = gridOf(world);
  const own = actor.path[actor.path.length - 1];
  const ends =
    (tallyOf(grid).ending[tileOf(grid, x, y)] as number) - (own?.x === x && own.y === y ? 1 : 0);
  return waitingOn(world, actor, x, y).length + ends >= PER_TILE;
}

/**
 * Whether an enemy of `actor` could strike (x, y) from where it stands: in a
 * line up, down, left or right, within its reach, with nothing unwalkable
 * between, and from a pocket whose blows count on that tile. A monster's
 * reach; a citizen's weapon shapes are not looked at.
 */
function inReach(world: World, actor: Actor, x: number, y: number): boolean {
  const { atlas } = world;
  const grid = gridOf(world);
  const { monsters } = tallyOf(grid);
  let at: number[] | null | undefined;
  for (const [sx, sy] of LINES) {
    for (let k = 1; k <= MOST_REACH; k++) {
      const tx = x + sx * k;
      const ty = y + sy * k;
      if (!walkable(atlas, tx, ty)) break;
      if ((monsters[tileOf(grid, tx, ty)] as number) === 0) continue;
      if (at === undefined) at = world.plate ? pocketsAt(world, x, y) : null;
      const pocket = at;
      const striker = firstAt(
        grid,
        tx,
        ty,
        (other) =>
          enemies(actor, other) &&
          kindOf(world, other).reach >= k &&
          (pocket === null || blowCountsAt(world, pocket, other)),
      );
      if (striker) return true;
    }
  }
  return false;
}
const LINES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * A citizen that has come to rest where PER_TILE others already stand still
 * sets off for the nearest tile with room instead (#460). It does so before
 * it decides anything, and when it is held up on such a tile. True if it set
 * off.
 */
export function settle(world: World, actor: Actor): boolean {
  if (actor.kind !== ADVENTURER || !full(world, actor, actor.x, actor.y)) return false;
  const way = wayToRoom(world, actor);
  if (way.length === 0) return false;
  setPath(world, actor, way);
  return true;
}

/**
 * The way to the nearest tile with room, for a citizen standing on a full
 * one: a tile nobody else stands on or is walking to (PER_TILE of them on a
 * deck tile, as `wayTo` counts room), with no enemy's blow about to land on
 * it, walking where this citizen can and round monsters. A citizen on the
 * deck stays on it. Where every tile it can walk to that way has someone on
 * it, as when monsters stand round it a few tiles deep, the nearest that fewer than
 * PER_TILE others stop on (see `crowded`) with no blow about to land on it;
 * with none, and a blow about to land where it stands, the nearest such tile
 * that a blow is about to land on too (#617). [] if there is none of these.
 */
export function wayToRoom(world: World, actor: Actor): Point[] {
  const { atlas } = world;
  const grid = gridOf(world);
  const { standing, monsters, ending } = tallyOf(grid);
  const own = actor.path[actor.path.length - 1];
  const ownEnd = own ? tileOf(grid, own.x, own.y) : -1;
  const start = tileAt(atlas, actor.x, actor.y);
  const deck = atlas.floor[start] === 1;
  const inBlow = danger(world, actor, actor.x, actor.y) > 0;
  const cameFrom = new Map<number, number>([[start, start]]);
  const queue: Point[] = [{ x: actor.x, y: actor.y }];
  const wayBack = (tile: number): Point[] => {
    const path: Point[] = [];
    for (let k = tile; k !== start; k = cameFrom.get(k) as number) path.push(pointOf(atlas, k));
    return path.reverse();
  };
  // For when no tile it can reach has room: the first tile found that fewer
  // than PER_TILE others stop on, out of any blow, and the first in a blow.
  let fewer = -1;
  let fewerInBlow = -1;
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head] as Point;
    const tile = tileAt(atlas, at.x, at.y);
    if (tile !== start && (!deck || atlas.floor[tile] === 1)) {
      const blow = danger(world, actor, at.x, at.y) > 0;
      const room = atlas.floor[tile] === 1 ? PER_TILE : 1;
      const people =
        (standing[tile] as number) -
        (monsters[tile] as number) +
        (ending[tile] as number) -
        (tile === ownEnd ? 1 : 0);
      if (!blow && people < room) return wayBack(tile);
      if (
        fewer < 0 &&
        (!blow || (inBlow && fewerInBlow < 0)) &&
        !crowded(world, actor, at.x, at.y)
      ) {
        if (blow) fewerInBlow = tile;
        else fewer = tile;
      }
    }
    for (const [dx, dy] of NEIGHBOURS) {
      const x = at.x + dx;
      const y = at.y + dy;
      if (!canStep(world, actor, at.x, at.y, x, y) || blockerAt(world, x, y, actor)) continue;
      const index = tileAt(atlas, x, y);
      if (cameFrom.has(index)) continue;
      cameFrom.set(index, tile);
      queue.push({ x, y });
    }
  }
  if (fewer >= 0) return wayBack(fewer);
  return fewerInBlow >= 0 ? wayBack(fewerInBlow) : [];
}

/**
 * The enemies whose blows are about to land on tile (x, y) where `actor`
 * stands, in the order their marks were made.
 */
function attackersOn(world: World, actor: Actor, x: number, y: number): Actor[] {
  const grid = gridOf(world);
  const found: Actor[] = [];
  for (const mark of marksOn(grid, tileOf(grid, x, y))) {
    if (mark.x !== x || mark.y !== y) continue;
    const attacker = grid.byId.get(mark.by);
    if (attacker && enemies(actor, attacker) && !found.includes(attacker)) found.push(attacker);
  }
  return found;
}

/**
 * The way to the nearest tile no enemy's blow is about to land on and nothing
 * blocks, walking only where this actor can walk, or [] if this one is already
 * safe or nowhere safe can be reached. A citizen passes over safe tiles that
 * PER_TILE others already stop on (see `crowded`).
 *
 * Of the safe tiles as near as each other, the first in the search's order
 * from which the actor's blow at one of the enemies whose blows it steps out
 * of lands and counts comes first (#631). Stepping out of a blow, an actor
 * keeps within reach of its striker while it gets its balance back, rather
 * than step back out of reach, walk in again, and meet the next blow on the
 * way in.
 */
function wayClear(world: World, actor: Actor): Point[] {
  const { atlas } = world;
  const start = tileAt(atlas, actor.x, actor.y);
  const cameFrom = new Map<number, number>([[start, start]]);
  const queue: Point[] = [{ x: actor.x, y: actor.y }];
  const citizen = actor.kind === ADVENTURER;
  // From the sighting a citizen whose way home is open steps out only onto
  // ground it could still get home from (see `wayTo`).
  const pace = citizen ? stepTicks(world, actor) : 0;
  const cuts = citizen ? openCuts(world, actor, cutClock(world, pace)) : null;
  // One off the black does not step out onto it.
  const black = citizen ? blackClock(world) : null;
  const offBlack = black !== null && black(actor.x, actor.y) > world.tick ? black : null;
  const strikers = attackersOn(world, actor, actor.x, actor.y);
  const strikesBack = (at: Point): boolean =>
    strikers.some(
      (foe) =>
        strikesFrom(world, actor, at, foe) &&
        (!citizen || blowCountsAt(world, pocketsAt(world, at.x, at.y), foe)),
    );
  const wayBack = (at: Point): Point[] => {
    const path: Point[] = [];
    for (let k = tileAt(atlas, at.x, at.y); k !== start; k = cameFrom.get(k) as number) {
      path.push(pointOf(atlas, k));
    }
    return path.reverse();
  };
  // The steps from the start to each tile on the queue, and the first safe
  // tile found, whose ring is then looked through for one to strike back from.
  const depth: number[] = [0];
  let safe: Point | null = null;
  let safeDepth = 0;
  // A citizen on a landing does not step out onto the sighting's band (see
  // `sightingBand`). Ranked last but still taken when nearer, it was the
  // step that left citizens on the band when the sighting took it, with the
  // monster they fought on the one tile off the black beside them, shadowing
  // them as they walked along the black until it had them (city 1 medium,
  // seed 7; city 1 small, seed 84; city 2 medium, seed 40). Of the tiles
  // left, ground the black cuts off from home no sooner than here comes
  // first, then a tile it strikes back from. A step out towards the black
  // spends the time the citizen has to get home: by a rim, one that stepped
  // out towards it and was then held there by the fight lost a hundred
  // ticks or more of it in one step.
  const band = citizen ? sightingBand(world) : null;
  const here = cuts?.(actor.x, actor.y) ?? null;
  const sooner = (at: Point): boolean => {
    if (cuts === null || here === null) return false;
    const there = cuts(at.x, at.y);
    return there !== null && there < here - pace;
  };
  let safeRank = 0;
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head] as Point;
    if (safe && (depth[head] as number) > safeDepth) break;
    if (
      danger(world, actor, at.x, at.y) === 0 &&
      (head === 0 || !citizen || !crowded(world, actor, at.x, at.y))
    ) {
      if (head === 0) return wayBack(at);
      const rank = (sooner(at) ? 2 : 0) + (strikesBack(at) ? 0 : 1);
      if (rank === 0) return wayBack(at);
      if (!safe || rank < safeRank) {
        safe = at;
        safeDepth = depth[head] as number;
        safeRank = rank;
      }
    }
    if (safe) continue;
    for (const [dx, dy] of NEIGHBOURS) {
      const x = at.x + dx;
      const y = at.y + dy;
      if (!canStep(world, actor, at.x, at.y, x, y) || blockerAt(world, x, y, actor)) continue;
      const index = tileAt(atlas, x, y);
      if (cameFrom.has(index) || band?.(x, y)) continue;
      if (cuts && cutBy(world, cuts, { x, y }, (depth[head] as number) + 1, pace)) continue;
      if (offBlack && offBlack(x, y) <= world.tick + ((depth[head] as number) + 1) * pace) continue;
      cameFrom.set(index, tileAt(atlas, at.x, at.y));
      queue.push({ x, y });
      depth.push((depth[head] as number) + 1);
    }
  }
  return safe ? wayBack(safe) : [];
}

/**
 * The first FLEE_STEPS tiles of the way to the tile farthest from `from`, among
 * those within FLEE_SIGHT steps' walk. Looking that far ahead lets an actor
 * walk out of a corner instead of pressing into it. [] if nowhere is farther.
 */
function wayFrom(world: World, actor: Actor, from: Point): Point[] {
  const { atlas } = world;
  const start = tileAt(atlas, actor.x, actor.y);
  const cameFrom = new Map<number, number>([[start, start]]);
  let frontier: Point[] = [{ x: actor.x, y: actor.y }];
  let best: Point = frontier[0] as Point;
  for (let depth = 0; depth < FLEE_SIGHT && frontier.length > 0; depth++) {
    const next: Point[] = [];
    for (const at of frontier) {
      for (const [dx, dy] of NEIGHBOURS) {
        const tile = { x: at.x + dx, y: at.y + dy };
        if (
          !canStep(world, actor, at.x, at.y, tile.x, tile.y) ||
          blockerAt(world, tile.x, tile.y, actor)
        )
          continue;
        const index = tileAt(atlas, tile.x, tile.y);
        if (cameFrom.has(index)) continue;
        cameFrom.set(index, tileAt(atlas, at.x, at.y));
        next.push(tile);
        if (steps(tile, from) > steps(best, from)) best = tile;
      }
    }
    frontier = next;
  }
  const path: Point[] = [];
  for (let at = tileAt(atlas, best.x, best.y); at !== start; at = cameFrom.get(at) as number) {
    path.push(pointOf(atlas, at));
  }
  return path.reverse().slice(0, FLEE_STEPS);
}

/** The eight tiles beside a tile, row by row. */
const BESIDE: (readonly [number, number])[] = [];
for (let dy = -1; dy <= 1; dy++)
  for (let dx = -1; dx <= 1; dx++) if (dx !== 0 || dy !== 0) BESIDE.push([dx, dy]);

/**
 * The box tile a citizen sent to `to`, where a laid monster stands, stops
 * on, or -1 if none stands there or no tile will do. It is one of the eight
 * beside the monster that `room` takes, from which the citizen's blow aimed
 * at the monster lands on it and counts (a blow from outside its pocket does
 * nothing). `start` if it is one; otherwise the nearest `to` by `field`'s
 * walk, so the four on the grid lines before the diagonals, then the nearest
 * the citizen in a straight grid line, then the first in row order.
 */
function strikeTileAt(
  world: World,
  actor: Actor,
  field: Field,
  start: number,
  to: Point,
  room: (tile: number) => boolean,
): number {
  if (actor.kind !== ADVENTURER) return -1;
  const foe = firstAt(
    gridOf(world),
    to.x,
    to.y,
    (o) => o.pack > 0 && enemies(actor, o) && !mending(o),
  );
  if (!foe) return -1;
  const { atlas } = world;
  const band = sightingBand(world);
  let best = -1;
  let bestBand = false;
  let bestSteps = 0;
  let bestLine = 0;
  for (const [dx, dy] of BESIDE) {
    const at = { x: to.x + dx, y: to.y + dy };
    if (!walkable(atlas, at.x, at.y)) continue;
    const tile = tileAt(atlas, at.x, at.y);
    if (!room(tile) || !strikesFrom(world, actor, at, foe)) continue;
    if (!blowCountsAt(world, pocketsAt(world, at.x, at.y), foe)) continue;
    // Staying put comes first, and ground off the sighting's band before it.
    const steps = tile === start ? -1 : stepsTo(world, field, tile);
    if (steps < 0 && tile !== start) continue;
    const onBand = band?.(at.x, at.y) ?? false;
    const line = Math.abs(at.x - actor.x) + Math.abs(at.y - actor.y);
    if (
      best < 0 ||
      (bestBand && !onBand) ||
      (onBand === bestBand && (steps < bestSteps || (steps === bestSteps && line < bestLine)))
    ) {
      best = tile;
      bestBand = onBand;
      bestSteps = steps;
      bestLine = line;
    }
  }
  return best;
}

/**
 * The way an attack towards (x, y) faces, as an index into DIRECTIONS, or -1
 * at the actor's own tile (see `aimToward`).
 */
const aimAt = (actor: Actor, x: number, y: number): number =>
  aimToward(actor, x - actor.x, y - actor.y);

/** A monster on a walk's way, at (x, y), `steps` steps along it (see `wayTo`). */
export interface Bar {
  x: number;
  y: number;
  steps: number;
}

/**
 * The monster that ends a citizen's walk home, as `bar_x`, `bar_y` and
 * `bar_distance` read it. On the way home from the sighting `wayTo` goes
 * round monsters only by a short way round, and otherwise walks up to the
 * first monster on the way through them: that monster, or null for a walk
 * that goes round them or stops for another reason.
 */
function barHome(world: World, actor: Actor): Bar | null {
  if (actor.kind !== ADVENTURER || !world.cycle) return null;
  const bar: Bar = { x: 0, y: 0, steps: 0 };
  wayTo(world, actor, homeOf(world), actor.stalled > 0, false, undefined, bar);
  return bar.steps > 0 ? bar : null;
}

/**
 * The way to `to`, going round anyone who gets in the way (adventurers walk
 * through each other; monsters do not). If someone already stands on `to`, or
 * is walking there, it leads instead to the nearest tile (by walking, ignoring
 * people) that nobody stands on or is walking to and that this actor could
 * walk to if nobody were about; among tiles as near as each other, staying
 * where it is comes first. So people sent to one place gather round it and
 * settle instead of piling onto one tile. [] when there is nowhere nearer to go.
 *
 * The way round people is the shortest, if it is at most DETOUR_STEPS longer
 * than going by way of `to`. If people block every such way, it leads as near
 * the goal as a way that long gets this actor (see searchRound), so someone
 * held up at a crowd waits at its edge instead of setting off the long way
 * round. With `round` the way round is the shortest however long, if any
 * gets there. walk_to and step_to ask for that once the last move got
 * nowhere, so people who stand still in the way hold an actor up for one
 * pause and no longer.
 *
 * With `step`, the start of the way only, for step_to: its first step, or,
 * on a way round more than DETOUR_STEPS too long, its steps up to the first
 * tile from which the rest of it is not. From there the next step_to finds
 * the rest without `round`; taken one step at a time, the next would lead
 * back to the crowd's edge instead.
 *
 * Sent to a laid monster, a citizen stops beside it on a tile it strikes it
 * from (see `strikeTileAt`), or with none free, on the free tile nearest it.
 *
 * Everyone sent to `to` reads one distance field (see field.ts), so a crowd
 * going one way is searched once, and each actor's own search looks at
 * little more than its way.
 * `allowsStep` lets an outbound walker keep the search to an open route through the ramp.
 * With `bar`, a walk through monsters that ends at the first of them (below)
 * writes where that monster stands and how many steps along the way.
 */
export function wayTo(
  world: World,
  actor: Actor,
  to: Point,
  round = false,
  step = false,
  allowsStep?: (at: Point, steps: number) => boolean,
  bar?: Bar,
): Point[] {
  const { atlas } = world;
  if (!walkable(atlas, to.x, to.y)) return [];
  const start = tileAt(atlas, actor.x, actor.y);
  // Who else stands on a tile, and who else is walking to it, from the grid's
  // tally less this actor's own share.
  const grid = gridOf(world);
  const { standing, monsters, ending } = tallyOf(grid);
  const own = actor.path[actor.path.length - 1];
  const ownEnd = own ? tileOf(grid, own.x, own.y) : -1;
  const others = (tile: number): number => (standing[tile] as number) - (tile === start ? 1 : 0);
  // One the horde's black presses (front.ts, `pressed`), or one walking home
  // to the deck from the sighting, may take the long way round to the deck,
  // and a walk of its that a monster near it bars gets nowhere (below).
  const citizen = actor.kind === ADVENTURER;
  const passes =
    citizen &&
    (pressed(world, actor) ||
      (blackClock(world) !== null && atlas.floor[tileAt(atlas, to.x, to.y)] === 1));
  // Someone on the tile gets in this actor's way (see `blocks`): anyone, for a
  // monster; a monster, for a resident. A citizen's way keeps off ground the horde's black will hold by the time it
  // steps onto it, `steps` steps from here; one the black holds already
  // can cross ground it already holds when there is no open exit.
  const pace = citizen ? stepTicks(world, actor) : 0;
  const black = citizen ? blackClock(world) : null;
  const caught = black !== null && black(actor.x, actor.y) <= world.tick;
  // A caught citizen can cross held ground, but steps out as soon as
  // there is an open exit (front.ts, `wayOut`). Later steps are checked
  // again as it walks.
  const openExit =
    caught &&
    NEIGHBOURS.some(([dx, dy], d) => {
      const next = stepTile(atlas, start, d);
      return (
        next >= 0 &&
        !(monsters[next] as number) &&
        wayOut(world, black, actor.x + dx, actor.y + dy, world.tick + pace, pace)
      );
    });
  // With no open exit beside it, it first takes the shortest way off the
  // black, whatever the walk was for, and decides again there. Its shortest
  // way to the goal can run along the black for longer than BLACK_GRACE.
  if (black !== null && caught && !openExit) {
    const off = wayOffBlack(world, actor, black, pace, monsters);
    if (off.length > 0) return step ? off.slice(0, 1) : off;
  }
  // Cut off but not on the black, most often in a pocket whose mouth the
  // sighting took: the way out crosses ground the black took lately, while
  // it can still cross it inside BLACK_GRACE.
  if (black !== null && !caught) {
    const own = cutOff(world, actor, pace);
    if (own !== null && own < world.tick) {
      const dash = wayOffBlackBy(world, actor, black, pace, monsters, false, true);
      if (dash.length > 0) return step ? dash.slice(0, 1) : dash;
    }
  }
  // While its own way home is open, a citizen's way also keeps off ground it
  // would reach after the last tick it could set out from there and still
  // get home ahead of the black (front.ts, `cutOff`): a pocket whose way out
  // the black takes first is a dead end, though the black has not reached
  // it yet. It counts CUT_PACE times its own pace to each tile and keeps
  // CUT_SPARE ticks in hand, for the blows it stops for on the way (see
  // `cutBy`). Where no way gets to the goal so, it counts its own pace and
  // nothing in hand (`close`), and where none gets there even so, it keeps
  // the way that gets nearest: one that left that rule would walk into a
  // pocket the black closes, and the rules below have a citizen with a
  // monster by it cut its way through. One already cut off keeps to the
  // rules above and below.
  const cutAt = black !== null ? cutClock(world, pace) : null;
  const ownCut = cutAt?.(actor.x, actor.y) ?? null;
  const cuts = openCuts(world, actor, cutAt);
  let close = false;
  // On the way home monsters do not bar the way (`through`, below).
  let through = false;
  // A walk home keeps its time in hand (`keep`, below): no tile of its way
  // is cut off from home sooner than this tick plus the steps to it, less
  // CUT_SPARE after the first.
  let keep: number | null = null;
  // A walk home that keeps clear of monsters (`clear`, below) steps on no
  // tile within CLEAR_TILES of one.
  let clear = false;
  const raiding = isBoarder(actor);
  // A citizen's walks keep to its own lane (`searchRound`).
  const lane = citizen ? laneOf(actor) : undefined;
  const deckFight = citizen && world.raid?.end === 0;
  const blockedRamp = cannotBoard(world, actor);
  const sideOn = (tile: number): number =>
    raiding
      ? (monsters[tile] as number) - (tile === start ? 1 : 0)
      : others(tile) - (deckFight ? (monsters[tile] as number) : 0);
  const barred = (tile: number, steps: number): boolean => {
    if (allowsStep && !allowsStep(pointOf(atlas, tile), steps)) return true;
    if (!citizen) return raiding ? sideOn(tile) >= BOARDERS_PER_TILE : others(tile) > 0;
    if (blockedRamp && atlas.map.tiles[tile] === RAMP_TERRAIN) return true;
    if (!deckFight && (monsters[tile] as number) > 0 && !(through && passes)) return true;
    if (clear && nearMonster(atlas, monsters, tile)) return true;
    if (!black) return false;
    if (cuts && keep !== null) {
      const at = pointOf(atlas, tile);
      const cut = cuts(at.x, at.y);
      if (cut !== null && cut < keep + steps * pace - (steps > 1 ? CUT_SPARE : 0)) return true;
    } else if (cuts && cutBy(world, cuts, pointOf(atlas, tile), steps, pace, close)) return true;
    return keepsOff(
      black,
      actor,
      pointOf(atlas, tile),
      world.tick,
      world.tick + steps * pace,
      openExit && steps === 1,
    );
  };
  // A tile takes one, but a deck tile berths PER_TILE citizens (deck.ts).
  const room = (tile: number): number =>
    raiding ? BOARDERS_PER_TILE : citizen && atlas.floor[tile] === 1 ? PER_TILE : 1;
  // Others stand on it or are already walking to it, as many as it has room for.
  // With `standingOnly` (see the goal search below), only those standing count.
  let standingOnly = false;
  const taken = (tile: number): boolean =>
    sideOn(tile) +
      (raiding || deckFight || standingOnly
        ? 0
        : (ending[tile] as number) - (tile === ownEnd ? 1 : 0)) >=
    room(tile);
  // Where as many others as it has room for have stopped on this tile too, the
  // one deciding walk_to moves off. The one that arrived later often decides
  // again as soon as its walk ends, while the other is still resting, so it is
  // usually the later one that makes way. Someone only passing through does
  // not count.
  const sharing =
    allAt(
      grid,
      actor.x,
      actor.y,
      (other) =>
        other !== actor &&
        other.path.length === 0 &&
        other.moveTicksLeft === 0 &&
        (!(deckFight || raiding) || !enemies(actor, other)),
    ).length >= room(start);
  const free = (tile: number): boolean => (tile === start ? !sharing : !taken(tile));
  const field = fieldTo(world, tileAt(atlas, to.x, to.y));
  const away = stepsTo(world, field, start);
  if (away < 0) return [];
  // The free tile nearest `to` that this actor could walk to if nobody were
  // about, ring by ring outwards from `to`; in a ring, staying put comes
  // first, then the ring's order. A citizen sent to a deck tile goes to the
  // nearest deck tile with room, however far round the deck that is: aboard
  // is what counts, and the ground beside the hull is not aboard.
  const part = partOf(atlas, start);
  const target = tileAt(atlas, to.x, to.y);
  const deck = actor.kind === ADVENTURER && atlas.floor[target] === 1;
  const fits = (tile: number): boolean => !deck || atlas.floor[tile] === 1;
  const work = workOf(world);
  const room2 = (tile: number): boolean => free(tile) && fits(tile) && partOf(atlas, tile) === part;
  // Sent to a laid monster, a citizen stops beside it on a tile its blow
  // aimed at the monster lands on from there and counts from. Staying put
  // comes first, then the tile nearest `to` by the walk, so the four on the
  // grid lines before the diagonals, then the one nearest this citizen in a
  // straight grid line, then the first in row order.
  let goal = strikeTileAt(world, actor, field, start, to, room2);
  // The tile step_to may walk on to in a monster's reach (below).
  const asked = goal >= 0 ? pointOf(atlas, goal) : to;
  let ring = -1;
  for (let i = 0; goal < 0; i++) {
    const tile = nthTile(world, field, i);
    // Sent aboard with no deck tile left that nobody stands on or walks to,
    // it looks again counting only those standing. A city near the deck's
    // berths coming home leaves it so: each one walking on the deck holds
    // its own tile and the one it walks to, and those still outside would
    // find no way aboard until the crowd had settled (#766). Of two that
    // come to rest on a full tile, the later makes room (`settle`).
    if (tile < 0 && deck && !deckFight && !standingOnly) {
      standingOnly = true;
      ring = -1;
      i = -1;
      continue;
    }
    if (tile < 0) return [];
    work.searchTiles++;
    const steps = field.steps[tile] as number;
    if (steps !== ring) {
      ring = steps;
      if (ring === away && room2(start)) goal = start;
    }
    if (goal < 0 && room2(tile)) goal = tile;
  }
  if (goal === start) return [];
  const rung = field.steps[goal] as number;
  const most = away + rung + DETOUR_STEPS;
  // No way past people is longer than there are tiles. Where a way within
  // the cap gets to the goal, the search with no cap finds the same one.
  const reaches = (way: readonly Point[]): boolean => {
    const end = way[way.length - 1];
    return end !== undefined && tileAt(atlas, end.x, end.y) === goal;
  };
  // With `close` there is no way round of any length, and on the way home
  // monsters do not bar it (`through`): a way that gets home only at its own pace with
  // nothing in hand leaves no time to go round them. Taken round them, it ran
  // 160 to 200 steps the other way about a room, and when they moved, the
  // next walk turned back along it, more than once, until the black came.
  // Barred by them but kept short, it went to whichever end of a passage
  // they held was nearer home just then, and back. The walk now ends beside
  // the first monster on the short way, and the next is no walk (below), so
  // the citizen cuts through.
  const search = (): Point[] => {
    const long = round && !close;
    const way =
      (long
        ? searchRound(world, field, start, goal, atlas.open.length, barred, true, lane)
        : null) ?? (searchRound(world, field, start, goal, most, barred, false, lane) as Point[]);
    // A closing front can force a detour beyond the ordinary allowance.
    // Take it if it reaches the goal. Otherwise keep the ordinary partial walk.
    if (deck && passes && !round && !close && !reaches(way) && (ownCut ?? world.tick) >= world.tick)
      return searchRound(world, field, start, goal, atlas.open.length, barred, true, lane) ?? way;
    return way;
  };
  // How far a walk through monsters goes: up to the first of them.
  let upTo = -1;
  let way: Point[] = [];
  const upToMonster = (): void => {
    upTo = way.findIndex((p) => (monsters[tileAt(atlas, p.x, p.y)] as number) > 0);
    if (upTo < 0) return;
    if (bar) Object.assign(bar, way[upTo], { steps: upTo + 1 });
    way = way.slice(0, upTo);
  };
  const hasMonster = (way: readonly Point[]): boolean =>
    way.some((p) => (monsters[tileAt(atlas, p.x, p.y)] as number) > 0);
  // Two ways to the goal under the rules above: `round`, which goes round
  // monsters, and `cutting`, which goes through them up to the first. The way
  // round is taken unless it is longer by more than DETOUR_STEPS, so a way
  // round that grows as monsters move gives way to cutting through.
  //
  // Home to the deck, where the way through passes within CLEAR_TILES of a
  // monster, a way that keeps that far from every monster comes first, if it
  // is at most CLEAR_STEPS longer. Two citizens turning back from the far
  // corner of a landing at the sighting walked into a den's pocket where 12
  // packs and the den's elite were awake on the citizens ahead of them, and
  // went down there; the way round it to the west was about 20 steps longer
  // (city 2 large, seed 89, #870). One with a monster beside it finds no
  // such way, so a fight on the way home goes on under the rules above. The
  // search stops at that length, so it looks at little more than the way.
  const roundOrThrough = (round: Point[] | null): void => {
    through = true;
    const cutting = searchRound(world, field, start, goal, atlas.open.length, barred, true, lane);
    through = false;
    if (deck && cutting?.some((p) => nearMonster(atlas, monsters, tileAt(atlas, p.x, p.y)))) {
      clear = true;
      const wide = searchRound(
        world,
        field,
        start,
        goal,
        cutting.length + CLEAR_STEPS,
        barred,
        true,
        lane,
      );
      clear = false;
      if (wide) {
        way = wide;
        return;
      }
    }
    if (
      cutting &&
      (!round ||
        !reaches(round) ||
        (round.length > cutting.length + DETOUR_STEPS && hasMonster(cutting)))
    ) {
      way = cutting;
      upToMonster();
    } else if (round) way = round;
  };
  if (deck && cuts && ownCut !== null) {
    // A walk home from the sighting keeps the time it has in hand: it takes
    // no tile the black cuts off from home sooner than it could get there
    // and still have that much in hand, less CUT_SPARE after the first step.
    // The first step spends none of it: a citizen that decides again at every
    // step would otherwise spend CUT_SPARE at each, and one walking along the
    // rim went from 55 ticks in hand to 5 in ten steps. Under the rule
    // above, which counts twice its pace to each tile, it could spend most of
    // its time in hand in the first few steps, along the rim, as long as the
    // tile was still open twice the walk there from here: 867 ticks at the
    // sighting, 138 eight steps later (city 1 small, seed 168,
    // sleepy_sloth_), and one fight there took the rest. A room full of
    // fodder barred every way round, and the walk fell back to `close`, the
    // shortest way that was just open, along the rim: 955 ticks in hand at
    // the sighting, 59 forty steps later, before any fight (city 2 large,
    // seed 95, crumpet_cora). The latest tick it can set out from each tile
    // grows by at least its pace along the best way home, so such a way
    // always exists while its own way home is open.
    keep = ownCut;
    roundOrThrough(searchRound(world, field, start, goal, atlas.open.length, barred, true, lane));
    keep = null;
  } else {
    way = search();
    // On the way home elsewhere, the same: a way round of any length, as
    // monsters moved, sent a citizen north and south for a thousand ticks.
    if (cuts && passes) roundOrThrough(way);
  }
  if (cuts && upTo < 0 && !reaches(way)) {
    close = true;
    through = true;
    way = search();
    if (passes) upToMonster();
  }
  // Pressed by the black, with a monster within two tiles and the way home
  // still open ahead of the black (front.ts, `cutOff`), a walk that cannot get
  // to its goal is no walk: the monster is what bars it, so the citizen got
  // nowhere, `stalled` counts it and its program may cut through, rather than
  // step aside and back. Otherwise the walk goes as near as it can, which
  // takes a citizen the black has caught out across it. A walk that ends
  // beside the first monster on its way (above) is a walk.
  const last = way[way.length - 1];
  if (passes && last && upTo < 0 && tileAt(atlas, last.x, last.y) !== goal) {
    const cut = cutOff(world, actor, pace);
    const beside = world.actors.some(
      (a) =>
        a.kind !== ADVENTURER &&
        a.hp > 0 &&
        Math.max(Math.abs(a.x - actor.x), Math.abs(a.y - actor.y)) <= 2,
    );
    if (beside && (cut === null || cut >= world.tick)) way = [];
  }
  // On the ground, a citizen's step_to whose step takes it no nearer `to`
  // goes round something in the way. With a laid monster closing on it from
  // a tile beside it (mid-step or with a walk), it would step round the
  // monster, the monster would close again, and the two would go aside and
  // back for as long as it follows. That walk got nowhere: `stalled` counts
  // it and the program may strike the monster. One that stands still is
  // walked round.
  const first = way[0];
  if (
    step &&
    citizen &&
    first &&
    !deckFight &&
    atlas.floor[start] !== 1 &&
    stepsTo(world, field, tileAt(atlas, first.x, first.y)) >= away &&
    world.actors.some(
      (a) =>
        a.pack > 0 &&
        a.hp > 0 &&
        (a.moveTicksLeft > 0 || a.path.length > 0) &&
        Math.max(Math.abs(a.x - actor.x), Math.abs(a.y - actor.y)) === 1,
    )
  )
    way = [];
  if (actor.kind === ADVENTURER) {
    // A citizen's walk does not end on a tile others stop on (see `crowded`),
    // so one that cannot get to its goal waits short of it, PER_TILE to a
    // tile, and is not held up on a full one. The goal always has room.
    const stops = (at: Point): boolean => crowded(world, actor, at.x, at.y);
    let end = way.length;
    while (end > 0 && stops(way[end - 1] as Point)) end--;
    if (end < way.length) way = way.slice(0, end);
    if (!step || way.length === 0) return way;
    // step_to's step goes on past such tiles too, so two who stand still
    // cannot hold anyone on step_to behind them. It does not go on into a
    // monster's reach unless that is the tile asked for, or the tile it
    // would strike a monster from: there it stops short of the full tiles, as
    // walk_to does, rather than walk past the tile it would strike from.
    let steps = stepsOf(world, field, way, rung);
    while (steps < way.length && stops(way[steps - 1] as Point)) {
      const next = way[steps] as Point;
      if ((next.x !== asked.x || next.y !== asked.y) && inReach(world, actor, next.x, next.y)) {
        while (steps > 0 && stops(way[steps - 1] as Point)) steps--;
        break;
      }
      steps++;
    }
    return way.slice(0, steps);
  }
  if (!step || way.length === 0) return way;
  return way.slice(0, stepsOf(world, field, way, rung));
}

/**
 * `cutAt` (front.ts, `cutClock`) while `actor`'s own way home is still open
 * there, which `wayTo` and `wayClear` keep it so; null once it is cut off, or
 * with no front.
 */
function openCuts(
  world: World,
  actor: Actor,
  cutAt: ((x: number, y: number) => number | null) | null,
): ((x: number, y: number) => number | null) | null {
  if (cutAt === null) return null;
  const own = cutAt(actor.x, actor.y);
  return own === null || own >= world.tick ? cutAt : null;
}

/**
 * Whether a citizen walking at `pace` would reach box tile (x, y), `steps`
 * steps away, later than CUT_SPARE ticks before the last tick it could set
 * out from there and still get home ahead of the black, counting CUT_PACE
 * times its pace (see `wayTo`). With `close`, its own pace and nothing in
 * hand.
 */
function cutBy(
  world: World,
  cuts: (x: number, y: number) => number | null,
  at: Point,
  steps: number,
  pace: number,
  close = false,
): boolean {
  const cut = cuts(at.x, at.y);
  if (cut === null) return false;
  if (close) return cut < world.tick + steps * pace;
  return cut < world.tick + steps * pace * CUT_PACE + CUT_SPARE;
}

/**
 * The shortest way for a citizen the black holds to a way out of it
 * (front.ts, `wayOut`), stepping on no monster, or [] if there is none. It
 * goes round tiles others stop on (see `crowded`), where it would be held up
 * on the black behind them, when a way round gets out.
 */
function wayOffBlack(
  world: World,
  actor: Actor,
  black: (x: number, y: number) => number,
  pace: number,
  monsters: ArrayLike<number>,
): Point[] {
  const round = wayOffBlackBy(world, actor, black, pace, monsters, true);
  return round.length > 0 ? round : wayOffBlackBy(world, actor, black, pace, monsters, false);
}

function wayOffBlackBy(
  world: World,
  actor: Actor,
  black: (x: number, y: number) => number,
  pace: number,
  monsters: ArrayLike<number>,
  roundCrowds: boolean,
  grace = false,
): Point[] {
  const { atlas } = world;
  const start = tileAt(atlas, actor.x, actor.y);
  const cameFrom = new Map<number, number>([[start, start]]);
  const steps = new Map<number, number>([[start, 0]]);
  const queue: Point[] = [{ x: actor.x, y: actor.y }];
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head] as Point;
    const tile = tileAt(atlas, at.x, at.y);
    const n = steps.get(tile) as number;
    if (tile !== start && wayOut(world, black, at.x, at.y, world.tick + n * pace, pace)) {
      const path: Point[] = [];
      for (let k = tile; k !== start; k = cameFrom.get(k) as number) path.push(pointOf(atlas, k));
      return path.reverse();
    }
    for (const [dx, dy] of NEIGHBOURS) {
      const x = at.x + dx;
      const y = at.y + dy;
      if (!canStep(world, actor, at.x, at.y, x, y)) continue;
      const index = tileAt(atlas, x, y);
      if (cameFrom.has(index) || (monsters[index] as number) > 0) continue;
      if (roundCrowds && crowded(world, actor, x, y)) continue;
      if (grace) {
        const by = world.tick + (n + 1) * pace;
        const held = black(x, y);
        if (held <= by && by + pace - held >= BLACK_GRACE) continue;
      }
      cameFrom.set(index, tile);
      steps.set(index, n + 1);
      queue.push({ x, y });
    }
  }
  return [];
}

/**
 * How many steps of `way` step_to takes: one, or, on a way round more than
 * DETOUR_STEPS too long, the steps up to the first tile from which the rest
 * of it is not.
 */
function stepsOf(world: World, field: Field, way: readonly Point[], rung: number): number {
  let steps = 1;
  for (; steps < way.length; steps++) {
    const at = way[steps - 1] as Point;
    const left = way.length - steps;
    if (left <= stepsTo(world, field, tileAt(world.atlas, at.x, at.y)) + rung + DETOUR_STEPS) break;
  }
  return steps;
}

/** How many steps longer than the way by `to` itself a way round people may be. */
export const DETOUR_STEPS = 8;

/**
 * From the sighting, a citizen's walk home keeps this many tiles from every
 * monster, counting a diagonal step as one, where a way that does so is at
 * most CLEAR_STEPS longer than the way through them (see `wayTo`).
 */
export const CLEAR_TILES = 2;
export const CLEAR_STEPS = 24;

/** Whether a monster stands within CLEAR_TILES of box tile `tile`, by the grid's tally. */
function nearMonster(atlas: Atlas, monsters: Int32Array, tile: number): boolean {
  const { width, height } = atlas;
  const tx = tile % width;
  const ty = (tile - tx) / width;
  for (let y = Math.max(0, ty - CLEAR_TILES); y <= Math.min(height - 1, ty + CLEAR_TILES); y++)
    for (let x = Math.max(0, tx - CLEAR_TILES); x <= Math.min(width - 1, tx + CLEAR_TILES); x++)
      if ((monsters[y * width + x] as number) > 0) return true;
  return false;
}

/**
 * From the sighting, how many times its own pace a citizen counts to each
 * tile of its way, and to a tile it steps out of a blow onto, when it asks
 * whether the black will have cut it off from home there (`cutBy`).
 */
export const CUT_PACE = 2;

/**
 * The ticks a citizen keeps in hand on each such tile before the black would
 * cut it off from home there: time for a blow or two struck or stepped out
 * of before it walks on.
 */
export const CUT_SPARE = 30;

// The search's queues, by how long the way through a tile might be, kept between searches.
const buckets: number[][] = [];
// A tile's four neighbours' distances from a lane, and their order by it.
const order = new Int32Array(4);
const byLane = new Int32Array(4);

/** How many lanes citizens' walks spread over, either side of the straight one. */
export const LANE_SIDE = 2;

/**
 * The lane `actor`'s walks keep to (`searchRound`), from -LANE_SIDE to
 * LANE_SIDE tiles to the right of the straight line. It comes from the id
 * mixed by a fixed odd multiplier, so citizens who joined one after another
 * are spread over the lanes rather than taking them in turn.
 */
export const laneOf = (actor: Actor): number =>
  ((Math.imul(actor.id, 0x9e3779b1) >>> 16) % (2 * LANE_SIDE + 1)) - LANE_SIDE;

/**
 * The shortest way from box tile `start` to `goal` that steps on nobody
 * `barred` names and is at most `most` steps long. If there is none, the
 * shortest way to the tile the search got to that looks nearest `goal`, which
 * may be `start` itself, giving [].
 *
 * With `sure`, null instead when no way gets to `goal`. To find that out
 * without looking at every tile `start` can get to, a second search walks out
 * from `goal` over the tiles nobody bars, a tile for each tile the first
 * takes, until the two meet. If it runs out of tiles first, `goal` is shut in.
 *
 * It is an A* search guided by `field`: a tile `s` steps from `to`, when
 * `goal` is `rung` steps from it, is at least |s - rung| steps from `goal`,
 * and at least as many as in a straight grid line. Among tiles as promising
 * as each other it takes the one it found last, and it tries the neighbours
 * of a tile in NEIGHBOURS order, so with nobody in the way it goes straight
 * down the field and looks at little else.
 *
 * With a `lane` (see `laneOf`), a tile on the ground tries its neighbours
 * nearest the lane first, the rest in NEIGHBOURS order. The lane is the line
 * from the first ground tile the search takes to `goal`, moved about `lane`
 * tiles to one side. The way is as short as without one; of the ways as short as
 * each other it is the one that keeps nearest the lane. Without lanes, every
 * citizen sent from the ramp to one fight took the same way, and at 150 they
 * walked to it in single file (#886).
 */
function searchRound(
  world: World,
  field: Field,
  start: number,
  goal: number,
  most: number,
  barred: (tile: number, steps: number) => boolean,
  sure: boolean,
  lane?: number,
): Point[] | null {
  const { atlas } = world;
  const { stamp, reached: done, from: cameFrom, seen, cost, back, queue: out } = scratchFor(atlas);
  const work = workOf(world);
  const rung = field.steps[goal] as number;
  const gx = goal % atlas.width;
  const gy = (goal - gx) / atlas.width;
  // The lane's line, from (ox, oy) by (lx, ly), and how far to its right the
  // walk keeps, as a cross product: `shift` is `lane` times the longer side.
  let ox = 0;
  let oy = 0;
  let lx = 0;
  let ly = 0;
  let shift = 0;
  let laid = false;
  const offLane = (tile: number): number => {
    const x = tile % atlas.width;
    const y = (tile - x) / atlas.width;
    return Math.abs((x - ox) * ly - (y - oy) * lx - shift);
  };
  const guess = (tile: number): number => {
    const x = tile % atlas.width;
    const line = Math.abs(x - gx) + Math.abs((tile - x) / atlas.width - gy);
    return Math.max(line, Math.abs(stepsTo(world, field, tile) - rung));
  };
  const least = guess(start);
  // Queues up to `top` have been emptied for this search, and nothing is queued past it.
  let top = -1;
  const queue = (through: number, tile: number): void => {
    for (; top < through - least; top++) {
      const bucket = buckets[top + 1];
      if (bucket) bucket.length = 0;
      else buckets[top + 1] = [];
    }
    (buckets[through - least] as number[]).push(tile);
  };
  seen[start] = stamp;
  cost[start] = 0;
  queue(least, start);
  let best = start;
  let bestGuess = least;
  // The walk out from `goal`: tiles out[head..tail) are still to be looked
  // round. `meeting` while it has not yet met the search from `start`.
  let meeting = sure;
  let head = 0;
  let tail = 0;
  if (sure) {
    back[goal] = stamp;
    out[tail++] = goal;
  }
  search: for (let f = least; f <= least + top; f++) {
    const bucket = buckets[f - least] as number[];
    while (bucket.length > 0) {
      const at = bucket.pop() as number;
      if (done[at] === stamp) continue;
      done[at] = stamp;
      work.searchTiles++;
      if (meeting && back[at] === stamp) meeting = false;
      if (meeting) {
        if (head === tail) return null;
        const from = out[head++] as number;
        work.searchTiles++;
        for (let d = 0; d < 4; d++) {
          const next = stepTile(atlas, from, d);
          if (next < 0 || back[next] === stamp) continue;
          if (seen[next] === stamp) {
            meeting = false;
            break;
          }
          if (barred(next, 0)) continue;
          back[next] = stamp;
          out[tail++] = next;
        }
      }
      const left = at === goal ? 0 : guess(at);
      if (left < bestGuess) {
        best = at;
        bestGuess = left;
      }
      if (at === goal) break search;
      const steps = (cost[at] as number) + 1;
      const tryStep = (d: number): void => {
        const next = stepTile(atlas, at, d);
        if (next < 0 || done[next] === stamp || barred(next, steps)) return;
        if (seen[next] === stamp && (cost[next] as number) <= steps) return;
        const through = steps + guess(next);
        if (through > most) return;
        seen[next] = stamp;
        cost[next] = steps;
        cameFrom[next] = at;
        queue(through, next);
      };
      if (lane !== undefined && atlas.floor[at] === 0) {
        if (!laid) {
          laid = true;
          ox = at % atlas.width;
          oy = (at - ox) / atlas.width;
          lx = gx - ox;
          ly = gy - oy;
          shift = lane * Math.max(Math.abs(lx), Math.abs(ly));
        }
        // Nearest the lane first, then in NEIGHBOURS order; pushed last, popped first.
        for (let d = 0; d < 4; d++) {
          const next = stepTile(atlas, at, d);
          order[d] = next < 0 ? 0x7fffffff : offLane(next);
          byLane[d] = d;
        }
        for (let i = 1; i < 4; i++) {
          const d = byLane[i] as number;
          let j = i;
          for (; j > 0 && (order[byLane[j - 1] as number] as number) > (order[d] as number); j--)
            byLane[j] = byLane[j - 1] as number;
          byLane[j] = d;
        }
        for (let i = 3; i >= 0; i--) tryStep(byLane[i] as number);
      } else {
        // Pushed last, popped first: the first of NEIGHBOURS is tried first.
        for (let d = 3; d >= 0; d--) tryStep(d);
      }
    }
  }
  if (sure && best !== goal) return null;
  const path: Point[] = [];
  for (let at = best; at !== start; at = cameFrom[at] as number) path.push(pointOf(atlas, at));
  return path.reverse();
}

/** A tile of the ground `actor` can stand on, chosen at random with the world's generator. */
function randomWalkableTile(world: World, actor: Actor): Point {
  const tiles = standable(world.atlas);
  return tiles.length === 0 ? actor : (tiles[nextInt(world.rng, tiles.length)] as Point);
}

const grounds = new WeakMap<Atlas, Point[]>();

/**
 * Every tile anyone may stand on (see walkableFor), row by row. Worked out
 * once per atlas, as it never changes.
 */
function standable(atlas: Atlas): Point[] {
  let ground = grounds.get(atlas);
  if (!ground) {
    ground = [];
    for (let y = atlas.top; y < atlas.top + atlas.height; y++)
      for (let x = atlas.left; x < atlas.left + atlas.width; x++)
        if (walkable(atlas, x, y)) ground.push({ x, y });
    grounds.set(atlas, ground);
  }
  return ground;
}

/** The nearest laid monster and den in a level range, as `pack_*(n)` and `den_*(n)` read them (packs.ts). */
interface Near {
  readonly boarder: () => Actor | undefined;
  /** The monster that ends the walk home, as `bar_*` read it (see `barHome`). */
  readonly bar: () => Bar | null;
  readonly pack: (n: number) => Actor | undefined;
  /** The same, nearest the flag rather than the actor, as `flag_pack_*(n)` read it; none with no flag. */
  readonly flagPack: (n: number) => Actor | undefined;
  readonly den: (n: number) => Point | undefined;
  /** The drop `drop_*(n)` finds (haul.ts). */
  readonly drop: (n: number) => Drop | undefined;
}

/**
 * Ticks the walk to `to`, as `way_pack`, `way_den`, `way_node` and `way_drop` read it:
 * `wayTicks`, or no way from the sighting when the horde's black holds `to`
 * before the actor could walk there and back. From the sighting, where the
 * black cuts `to` off from home sooner than here, it reads at least half of
 * the walk there and `way_home` from there, less `way_home` from here: then
 * Deckhand's `front_eta > margin * 10 + way_home + 2 * way_pack` holds only
 * if it would still be inside its margin when it got there.
 */
function wayThere(world: World, actor: Actor, to: Point): number {
  const ticks = wayTicks(world, actor, to);
  const black = blackClock(world);
  if (!black || ticks >= NO_WAY) return ticks;
  if (black(to.x, to.y) <= world.tick + 2 * ticks) return NO_WAY;
  const cut = cutOff(world, to, stepTicks(world, actor));
  if (cut === null) return ticks;
  const there = world.tick + frontEta(world) - cut;
  return Math.min(NO_WAY, Math.max(ticks, Math.ceil((ticks + there - wayHome(world, actor)) / 2)));
}

/** Steps `hold_wall` walks before it decides again. */
const WALL_STEPS = 3;
/** How far `hold_wall` looks for ground to strike its swarm from. */
const WALL_REACH = 40;

/**
 * The shortest walk for a citizen to a tile outside the shield's bubble from
 * which its blow reaches `swarm`, round monsters (citizens walk through each
 * other), within WALL_REACH tiles of where it stands; [] if there is none or
 * it is on such a tile already.
 */
function wallWay(world: World, actor: Actor, swarm: Actor): Point[] {
  const { atlas } = world;
  const start = tileAt(atlas, actor.x, actor.y);
  if (start < 0) return [];
  const from = new Map<number, number>([[start, -1]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head] as number;
    const p = pointOf(atlas, here);
    if (head > 0 && !inBubble(world, p.x, p.y) && strikesFrom(world, actor, p, swarm)) {
      const path: Point[] = [];
      for (let t = here; t !== start; t = from.get(t) as number) path.push(pointOf(atlas, t));
      return path.reverse();
    }
    for (const [dx, dy] of NEIGHBOURS) {
      const x = p.x + dx;
      const y = p.y + dy;
      if (Math.max(Math.abs(x - actor.x), Math.abs(y - actor.y)) > WALL_REACH) continue;
      const t = tileAt(atlas, x, y);
      if (t < 0 || from.has(t)) continue;
      if (!canStep(world, actor, p.x, p.y, x, y) || blockerAt(world, x, y, actor)) continue;
      from.set(t, here);
      queue.push(t);
    }
  }
  return [];
}

/**
 * Answers sensor `id` for `actor`. `foe` gives the nearest enemy (see
 * `threat`), `node` the nearest tile to work a node of a kind from (see
 * `nearestNode`), and `near` the packs and dens.
 */
function sense(
  world: World,
  actor: Actor,
  foe: () => Actor | undefined,
  node: (kind: number) => Point | null,
  near: Near,
  id: number,
  args: readonly number[],
): number {
  const [a = 0, b = 0] = args;
  const name = syscall(id)?.name;
  switch (name) {
    case "self_x":
      return actor.x;
    case "self_y":
      return actor.y;
    case "walkable":
      return walkable(world.atlas, a, b) ? 1 : 0;
    case "distance":
      // Kept in 64-bit floats until the end, so far-apart coordinates cannot wrap.
      return Math.min(0x7fffffff, Math.abs(a - actor.x) + Math.abs(b - actor.y));
    case "hp":
      return actor.hp;
    case "max_hp":
      return kindOf(world, actor).hp;
    case "threat_x":
      return (foe() ?? actor).x;
    case "threat_y":
      return (foe() ?? actor).y;
    case "threat_distance": {
      const enemy = foe();
      return enemy ? steps(actor, enemy) : NO_THREAT;
    }
    case "threat_hp":
      return foe()?.hp ?? 0;
    case "raid_gun":
      return world.raid?.end === 0 && gunPost(world, actor) && !flagPlace(world, actor) ? 1 : 0;
    case "boarder_distance": {
      const boarder = near.boarder();
      return boarder ? steps(actor, boarder) : NO_THREAT;
    }
    case "boarder_x":
      return (near.boarder() ?? actor).x;
    case "boarder_y":
      return (near.boarder() ?? actor).y;
    case "boarder_in_reach": {
      const boarder = near.boarder();
      return boarder && strikesFrom(world, actor, actor, boarder) ? 1 : 0;
    }
    case "threat_recovering": {
      // What the enemy has left once this tick is over. One that comes later in
      // the update order has not counted this tick off yet, so it is counted here.
      const enemy = foe();
      if (!enemy) return 0;
      const { order } = gridOf(world);
      const counted = (order.get(enemy) as number) < (order.get(actor) as number);
      return counted ? enemy.recover : Math.max(0, enemy.recover - 1);
    }
    case "danger":
      return danger(world, actor, a, b);
    case "danger_here":
      return danger(world, actor, actor.x, actor.y);
    case "stalled":
      return actor.stalled;
    case "level":
    case "xp": {
      // A skill is named by its position in SKILLS; a monster has none.
      const xp = actor.kind === ADVENTURER && a >= 0 && a < SKILLS.length ? actor.xp[a] : undefined;
      if (xp === undefined) return 0;
      return name === "level" ? levelFor(xp) : xp;
    }
    case "bag_free":
      return freeSlots(actor);
    case "carrying":
      return carrying(actor, a);
    case "banked":
      return banked(actor, a);
    case "at_bank":
      return atBank(world, actor) ? 1 : 0;
    case "node_distance": {
      const side = node(a);
      return side ? steps(actor, side) : NO_NODE;
    }
    case "node_x":
      return (node(a) ?? actor).x;
    case "node_y":
      return (node(a) ?? actor).y;
    case "at_fire":
      return atFire(world, actor) ? 1 : 0;
    case "threat_friends": {
      const enemy = foe();
      return enemy ? friendsWithin(world, enemy, FRIENDS_REACH) : 0;
    }
    case "friends_near":
      return friendsWithin(world, actor, a);
    case "threat_moving": {
      const enemy = foe();
      return enemy && (enemy.moveTicksLeft > 0 || enemy.path.length > 0) ? 1 : 0;
    }
    case "weapon_reach":
      return reachOf(world, actor);
    case "flask":
      return actor.flask;
    case "flagged":
      return flagPlace(world, actor) ? actor.flag : FLAG_NONE;
    case "flag_x":
      return (flagPlace(world, actor) ?? actor).x;
    case "flag_y":
      return (flagPlace(world, actor) ?? actor).y;
    case "flag_age":
      return actor.flag === FLAG_NONE ? 0 : Math.min(0x7fffffff, world.tick - actor.flagAt);
    case "flag_down":
      return flagDown(world, actor) ? 1 : 0;
    case "heard":
      return Math.min(HEARD_MOST, world.tick - actor.heard);
    case "lift_eta":
      return liftEta(world);
    case "front_eta":
      return frontEta(world);
    case "shield":
      return shieldLeft(world);
    case "siege_distance": {
      const swarm = siegeTarget(world, actor);
      return swarm ? steps(actor, swarm) : NO_PACK;
    }
    case "siege_x":
      return (siegeTarget(world, actor) ?? actor).x;
    case "siege_y":
      return (siegeTarget(world, actor) ?? actor).y;
    case "side_x":
      return sidePoint(world, actor).x;
    case "side_y":
      return sidePoint(world, actor).y;
    case "ramp_phase":
      return rampPhase(world);
    case "way_home":
      return wayHome(world, actor);
    case "bar_distance":
      return near.bar()?.steps ?? NO_THREAT;
    case "bar_x":
      return (near.bar() ?? actor).x;
    case "bar_y":
      return (near.bar() ?? actor).y;
    case "horde_distance":
      return hordeDistance(world, actor);
    case "down_distance": {
      const body = nearestDown(world, actor, aidRadius(world, actor));
      return body ? steps(actor, body) : NO_DOWN;
    }
    case "pack_distance": {
      const pack = near.pack(a);
      return pack ? steps(actor, pack) : NO_PACK;
    }
    case "pack_x":
      return (near.pack(a) ?? actor).x;
    case "pack_y":
      return (near.pack(a) ?? actor).y;
    case "den_distance": {
      const den = near.den(a);
      return den ? steps(actor, den) : NO_PACK;
    }
    case "way_pack": {
      const pack = near.pack(a);
      return pack ? wayThere(world, actor, pack) : NO_WAY;
    }
    case "way_den": {
      const den = near.den(a);
      return den ? wayThere(world, actor, den) : NO_WAY;
    }
    case "way_node": {
      const side = node(a);
      return side ? wayThere(world, actor, side) : NO_WAY;
    }
    case "den_x":
      return (near.den(a) ?? actor).x;
    case "den_y":
      return (near.den(a) ?? actor).y;
    case "aboard":
      return world.cycle && onDeck(world, actor.x, actor.y) ? 1 : 0;
    case "haul":
      return slotsOf(actor.haul);
    case "drop_distance":
      return dropSteps(actor, near.drop(a));
    case "way_drop": {
      const drop = near.drop(a);
      return drop ? wayThere(world, actor, drop) : NO_WAY;
    }
    case "drop_x":
      return (near.drop(a) ?? actor).x;
    case "drop_y":
      return (near.drop(a) ?? actor).y;
    case "flag_pack_distance": {
      const flag = flagPlace(world, actor);
      const pack = near.flagPack(a);
      return flag && pack ? steps(flag, pack) : NO_PACK;
    }
    case "flag_pack_x":
      return (near.flagPack(a) ?? actor).x;
    case "flag_pack_y":
      return (near.flagPack(a) ?? actor).y;
    default:
      return 0;
  }
}

/**
 * Drinks from the flask: a drink gives back DRINK_SHARE of the most
 * hitpoints the actor can have, up to that most. At full hitpoints, or with
 * an empty flask, nothing happens and the drink is kept.
 */
function drink(world: World, actor: Actor, events: WorldEvent[]): void {
  const most = kindOf(world, actor).hp;
  if (actor.flask <= 0 || actor.hp >= most) return;
  actor.flask--;
  actor.hp = Math.min(most, actor.hp + drinkOf(most));
  events.push({
    type: "drink",
    tick: world.tick,
    actor: actor.id,
    hp: actor.hp,
    flask: actor.flask,
  });
}

function act(
  world: World,
  actor: Actor,
  id: number,
  args: readonly number[],
  events: WorldEvent[],
): void {
  // Every decision starts a fresh walk, which may be re-routed once.
  actor.blocked = 0;
  const [a = 0, b = 0] = args;
  const name = syscall(id)?.name ?? "";
  // Counts up while the program keeps choosing to move and getting nowhere.
  const stalled = actor.stalled;
  actor.stalled = 0;
  // One that got nowhere last time goes round whoever is in the way, however far.
  const round = stalled > 0;
  switch (name) {
    case "wait":
      actor.wait = Math.max(IDLE_TICKS, Math.min(MAX_WAIT_ACTION_TICKS, a));
      return;
    case "walk_to": {
      // While the legs plant, a walk off the deck waits at the ramp's head (posts.ts).
      const to = { x: a, y: b };
      setPath(world, actor, wayTo(world, actor, musterAt(world, actor, to) ?? to, round));
      break;
    }
    case "guard_ramp": {
      const foot = rampFoot(world);
      if (!foot || actor.kind !== ADVENTURER || rampPhase(world) !== 1) break;
      // Guards give up ground a few steps before the black takes it, so the
      // line draws in to the foot as the black closes.
      const black = blackClock(world);
      const soon = world.tick + GUARD_GIVE * stepTicks(world, actor);
      const ground = guardGround(world).filter((p) => !black || black(p.x, p.y) > soon);
      const isGround = (p: Point): boolean => ground.some((g) => g.x === p.x && g.y === p.y);
      const grid = gridOf(world);
      // A tile of guard ground holds one guard: of two standing on it, the
      // lower id keeps it and the other moves on.
      const atPost =
        isGround(actor) &&
        allAt(
          grid,
          actor.x,
          actor.y,
          (o) => o !== actor && o.kind === ADVENTURER && o.path.length === 0 && o.id < actor.id,
        ).length === 0;
      if (atPost || !onDeck(world, actor.x, actor.y)) {
        const blocker = rampBlocker(world);
        const enemy =
          blocker && strikesFrom(world, actor, actor, blocker) ? blocker : threat(world, actor);
        if (
          enemy &&
          strikesFrom(world, actor, actor, enemy) &&
          attackAt(world, actor, enemy.x, enemy.y, events)
        )
          return;
      }
      if (atPost) {
        actor.aim = aimToward(actor, foot.dx, foot.dy);
        break;
      }
      // The nearest free ground to the foot. wayTo may end a walk on other
      // free ground when the tile asked for fills, which is as good. A walk
      // that gets only part of the way is kept if nothing better is found,
      // unless it stops on the ramp or on ground another guard holds.
      const { standing, ending } = tallyOf(grid);
      const own = actor.path.at(-1);
      const free = (p: Point): boolean => {
        if (p.x < grid.left || p.y < grid.top) return false;
        if (p.x >= grid.left + grid.width || p.y >= grid.top + grid.height) return false;
        const tile = tileOf(grid, p.x, p.y);
        const mine = own && own.x === p.x && own.y === p.y ? 1 : 0;
        return (standing[tile] as number) + (ending[tile] as number) - mine === 0;
      };
      // A guard out on the ground keeps off the ramp. Ground on the far side
      // is often nearest over the ramp's bottom row, and that walk would
      // board it and put it off again, with the log saying it went aboard.
      const onRamp = (p: Point): boolean =>
        world.atlas.map.tiles[tileAt(world.atlas, p.x, p.y)] === RAMP_TERRAIN;
      const outside = !onDeck(world, actor.x, actor.y) && !onRamp(actor);
      // From the horn on, a guard that has gone aboard stays aboard, and one
      // on the ramp walks on up it.
      const hold = world.atlas.places.find((p) => p.name === "hold");
      const toHold = (): Point[] =>
        hold ? wayTo(world, actor, musterAt(world, actor, hold) ?? hold, round) : [];
      if (!outside && world.cycle?.broke) {
        if (onRamp(actor)) setPath(world, actor, toHold());
        break;
      }
      let partial: Point[] = [];
      let tries = 0;
      let crossed = 0;
      let found = false;
      for (const spot of ground) {
        if (!free(spot)) continue;
        const path = wayTo(world, actor, spot, round);
        if (outside && path.some(onRamp)) {
          if (++crossed === GUARD_TRIES) break;
          continue;
        }
        const end = path.at(-1);
        if (end && isGround(end) && free(end)) {
          setPath(world, actor, path);
          found = true;
          break;
        }
        if (partial.length === 0 && end && !isGround(end) && !onRamp(end)) partial = path;
        if (++tries === GUARD_TRIES) break;
      }
      if (found) break;
      if (partial.length > 0) {
        setPath(world, actor, partial);
        break;
      }
      // With no free ground left, or the nearest only over the ramp, it goes
      // home to the hold.
      if (tries === 0 && !onDeck(world, actor.x, actor.y)) setPath(world, actor, toHold());
      break;
    }
    case "hold_wall": {
      if (actor.kind !== ADVENTURER || rampPhase(world) !== 1 || !holds(world)) break;
      const swarm = siegeTarget(world, actor);
      if (swarm) {
        if (
          !inBubble(world, actor.x, actor.y) &&
          strikesFrom(world, actor, actor, swarm) &&
          attackAt(world, actor, swarm.x, swarm.y, events)
        )
          return;
        const way = wallWay(world, actor, swarm);
        if (way.length > 0) {
          // A few steps at a time, since the swarm it walks to moves.
          setPath(world, actor, way.slice(0, WALL_STEPS));
          return;
        }
      }
      // With no swarm to fight, or none it can get to, it waits at its side.
      // That walk too goes a few steps at a time, so the citizen reads
      // `lift_eta` again on the way: one given the whole walk round the
      // bubble went on with it past the time to turn back.
      const side = sidePoint(world, actor);
      if (Math.max(Math.abs(side.x - actor.x), Math.abs(side.y - actor.y)) > 1) {
        setPath(world, actor, wayTo(world, actor, side, round).slice(0, WALL_STEPS));
        if (actor.path.length > 0) return;
      }
      actor.wait = IDLE_TICKS;
      return;
    }
    case "man": {
      const manning = man(world, actor, IDLE_TICKS);
      if (manning.to) setPath(world, actor, wayTo(world, actor, manning.to, round));
      if (actor.path.length > 0) return;
      actor.wait = Math.max(IDLE_TICKS, manning.wait);
      return;
    }
    case "wander": {
      // A citizen stops on the tile with room nearest the one drawn, as
      // walk_to does, so the deck keeps PER_TILE to a tile.
      const to = randomWalkableTile(world, actor);
      const way =
        actor.kind === ADVENTURER
          ? wayTo(world, actor, to, round)
          : (findPath(world.atlas, actor, to) ?? []);
      setPath(world, actor, way);
      break;
    }
    case "attack":
      if (attackAt(world, actor, a, b, events)) return;
      break;
    case "step_clear":
      setPath(world, actor, wayClear(world, actor));
      break;
    case "flee":
      setPath(world, actor, wayFrom(world, actor, { x: a, y: b }));
      break;
    case "step_to": {
      // The first step of the way walk_to would take, or more of a long way round.
      const to = { x: a, y: b };
      if (
        a === actor.x &&
        b === actor.y &&
        world.raid?.end === 0 &&
        actor.weapon !== "" &&
        isLine(actor.weapon) &&
        firstAt(gridOf(world), a, b, isBoarder)
      ) {
        // A line weapon needs a tile of separation. A step gives it a
        // straight shot at the boarder if it holds the tile.
        const at = NEIGHBOURS.map(([dx, dy]) => ({ x: a + dx, y: b + dy })).find(
          ({ x, y }) => canStep(world, actor, a, b, x, y) && !crowded(world, actor, x, y),
        );
        setPath(world, actor, at ? [at] : []);
        break;
      }
      setPath(world, actor, wayTo(world, actor, musterAt(world, actor, to) ?? to, round, true));
      break;
    }
    case "deposit":
    case "withdraw": {
      const moved = (name === "deposit" ? deposit : withdraw)(world, actor, a, b);
      if (moved > 0)
        events.push({
          type: name,
          tick: world.tick,
          actor: actor.id,
          good: GOODS[a - 1] as string,
          count: moved,
        });
      break;
    }
    case "bank_all":
      for (let id = 1; id <= GOODS.length; id++) {
        const moved = deposit(world, actor, id, BAG_SLOTS);
        if (moved > 0)
          events.push({
            type: "deposit",
            tick: world.tick,
            actor: actor.id,
            good: GOODS[id - 1] as string,
            count: moved,
          });
      }
      break;
    case "work":
      if (startWork(world, actor)) return;
      break;
    case "chop":
    case "fish":
      // A try takes a moment, whatever it gives; with no node beside it or no room, it is a pause.
      if (work(world, actor, name === "chop" ? "woodcutting" : "fishing", events)) {
        actor.wait = GATHER_TICKS;
        return;
      }
      break;
    case "cook":
      if (cook(world, actor, events)) {
        actor.wait = COOK_TICKS;
        return;
      }
      break;
    case "eat":
      // Quick enough to do between blows: the same short pause as any action that ends at once.
      eat(world, actor, events);
      break;
    case "drink":
      drink(world, actor, events);
      break;
    case "pick_up":
      pickUp(world, actor, events);
      break;
    case "revive": {
      const body = nearestDown(world, actor, aidRadius(world, actor));
      if (!body) break;
      if (canKneel(world, actor, body)) {
        startAid(world, actor, body);
        return;
      }
      let best: Point[] = [];
      for (const tile of aidTiles(world, body)) {
        const way = wayTo(world, actor, tile, round);
        const end = way.at(-1);
        if (end?.x === tile.x && end.y === tile.y && (!best.length || way.length < best.length))
          best = way;
      }
      setPath(world, actor, best.slice(0, 1));
      break;
    }
    default:
      // `idle`, and any action this build does not know.
      break;
  }
  // An action that leaves nothing to do costs a short pause. Together with the
  // floor on `wait`, this means a standing actor decides at most once every
  // IDLE_TICKS ticks, however its program is written.
  if (actor.path.length === 0) actor.wait = IDLE_TICKS;
  if (actor.path.length === 0 && MOVES.has(name))
    actor.stalled = Math.min(MAX_STALLED, stalled + 1);
}

/**
 * Begins a blow towards (x, y): turns to it, marks the tiles it will land on
 * and winds up. False, and nothing done, if the blow would land on no tile.
 */
export function attackAt(
  world: World,
  actor: Actor,
  x: number,
  y: number,
  events: WorldEvent[],
): boolean {
  const sameTile = x === actor.x && y === actor.y && world.raid?.end === 0;
  const aim = sameTile ? actor.aim : aimAt(actor, x, y);
  if (sameTile && !strikesFrom(world, actor, actor, { x, y })) return false;
  const tiles = aim < 0 ? [] : blowTiles(world, actor, aim);
  if (tiles.length === 0) return false;
  actor.aim = aim;
  actor.windup = blowTimesOf(world, actor).windup;
  for (const tile of tiles) addMark(world, { x: tile.x, y: tile.y, by: actor.id });
  events.push({ type: "attack", tick: world.tick, actor: actor.id, tiles, lands: actor.windup });
  return true;
}

/** The actions that walk somewhere, which `stalled` counts when they find nowhere to go. */
const MOVES = new Set(["walk_to", "wander", "step_clear", "flee", "step_to", "revive"]);
