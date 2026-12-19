// The city's shield and the horde's siege of it (docs/slice.md, section 1,
// "The shield" and "The siege").
//
// The shield is one bubble over the yard, from legs-plant to lift-off, with
// one pool of strength and lamp posts round its foot. Each post holds an arc
// of the foot, and each of the wall's stations is on the arc of its nearest
// post. From the tick the front reaches the bubble the horde is owed weight
// a tick, and sends swarms to the posts in an order drawn at the sighting:
// each steps out of the black onto the emptiest station of its post's arc,
// or waits in the black behind them while the arc is full or the plate is
// at its cap. A swarm nobody is fighting slams; each tick the pool loses
// what slams on each arc, three times over on a dark post's, and a lit
// post's condition loses what its arc took. A post whose condition runs out
// goes dark for the rest of the landing, and the shield breaks on the tick
// the pool reaches 0.
//
// Everything here is integers. The posts' order and the first part owed
// come from a generator of their own, seeded from the landing's seed, so the
// world's own generator is not drawn from. A siege swarm is a laid pack on
// the plate (packs.ts) whose pocket is SIEGE_POCKET and whose post is its
// station, so pay, drops and the ten-levels-under rule are a laid pack's.

import { stepTile, terrainOf, tileAt, walkable } from "./atlas.ts";
import { attackAt } from "./brain.ts";
import { type Cycle, LEGS_PLANT, LIFT_TICKS, MARCH, SIGHTING, siegeAt } from "./cycle.ts";
import { landingFor } from "./deck.ts";
import { gridOf, setPath } from "./grid.ts";
import { isInt32 } from "./hash.ts";
import { RANKS, type Rank } from "./hit.ts";
import type { Landing } from "./landing.ts";
import { CAP, PACK_KINDS, shareOf } from "./laying.ts";
import { ABOARD, NEIGHBOURS, type Point } from "./map.ts";
import {
  closesOn,
  FODDER_PER_TILE,
  landingOf,
  monstersOnPlate,
  type PackState,
  type Plate,
} from "./packs.ts";
import { createRng, nextInt } from "./rng.ts";
import {
  type Actor,
  ADVENTURER,
  addMonster,
  armsOf,
  blockerAt,
  MOST_KIND_LEVEL,
  mending,
  reachOf,
  type World,
  type WorldEvent,
} from "./world.ts";

/** The pool at level 0, and what each level adds, in points. */
export const SHIELD_POINTS = 450;
export const POINTS_A_LEVEL = 90;
/** Posts at level 0, and what each level adds. */
export const SHIELD_POSTS = 10;
export const POSTS_A_LEVEL = 2;
/** A post's condition at level 0, and what each level adds, in points. */
export const POST_CONDITION = 20;
export const CONDITION_A_LEVEL = 1;
/** The highest shield level. */
export const MOST_SHIELD_LEVEL = 10;
/** Pool and conditions are held in thousandths of a point. */
export const MILLI = 1000;
/** A dark post's arc takes this many times what a lit post's does. */
export const DARK_TIMES = 3;
/** The pool loses this many points a tick for each siege's weight slamming. */
export const LOSS_A_WEIGHT = 14;
/** The siege is owed its weight over this many ticks, and this many more for each citizen counted past AWAKE_A_STATION. */
export const SHARE_TICKS = 4800;
export const SLOWER_A_CITIZEN = 10;
/** A station holds one swarm for each this many citizens counted, rounded up. */
export const AWAKE_A_STATION = 15;
/** What is owed grows as (PRESSURE + t) / PRESSURE. */
export const PRESSURE = 800;
/** A swarm has a fodder more for each FODDER_EVERY ticks of siege and a level more for each LEVEL_EVERY. */
export const FODDER_EVERY = 300;
export const LEVEL_EVERY = 60;
/** A swarm's fodder at the siege's start. */
export const SWARM_FODDER = 10;
/** Levels over the landing's for each place in the order of ten (laying.ts, ORDER). */
export const PLACES = [0, 0, 0, 0, 0, 5, 0, 0, 5, 10] as const;
/** The order's weight, 177, over 10 makes a pack's: a share's weight is its packs times 17.7. */
export const ORDER_WEIGHT = 177;
/** The first part owed, drawn at the sighting, is under a swarm's first weight: 13, in hundredths. */
const FIRST_PART = (SWARM_FODDER + 3) * 100;
/** The forward run behind `lift_eta` stops here. */
export const FORWARD_MOST = 8191;
/** A struck swarm's monsters come back to within this many tiles of their station before it slams again. */
export const BACK_REACH = 4;
/** Ticks a swarm's monster stands between slams. */
export const SLAM_TICKS = 20;
/** How far a swarm's monster looks for a way to its striker or back to its station. */
const WAY_REACH = 16;
/** The pocket a siege swarm has on the plate: no district's. */
export const SIEGE_POCKET = -1;
const SWARM = PACK_KINDS.indexOf("swarm");

/** A swarm waiting in the black behind its arc's stations. */
export interface Waiting {
  readonly post: number;
  readonly fodder: number;
  readonly level: number;
}

/** The shield and its siege, as the world holds them from legs-plant to lift-off. */
export interface Shield {
  /** The level the works have built, 0 to MOST_SHIELD_LEVEL. */
  readonly level: number;
  /** What the pool holds, in thousandths of a point. */
  pool: number;
  /** What the pool lost this tick, in thousandths. */
  loss: number;
  /** Each post's condition, in thousandths, in post order. */
  cond: number[];
  /** The tick each post went dark, 0 while it is lit. */
  dark: number[];
  /** The posts' order, drawn at the sighting; empty before. */
  order: number[];
  /** The citizens counted at the march, at least 1; 0 before it. */
  count: number;
  /** Hundredths of weight owed and not yet sent, and the part of a hundredth carried. */
  owed: number;
  rest: number;
  /** Swarms sent. */
  sent: number;
  /** Swarms waiting in the black, oldest first. */
  waiting: Waiting[];
  /** What the siege has paid each citizen, `[id, weight in hundredths]` in id order. */
  paid: [number, number][];
}

export const shieldPoints = (level: number): number => SHIELD_POINTS + POINTS_A_LEVEL * level;
export const shieldPosts = (level: number): number => SHIELD_POSTS + POSTS_A_LEVEL * level;
export const postCondition = (level: number): number => POST_CONDITION + CONDITION_A_LEVEL * level;

/** A shield at `level`, as it stands at legs-plant: the pool full and every post at its condition. */
export function fullShield(level: number): Shield {
  const posts = shieldPosts(level);
  return {
    level,
    pool: shieldPoints(level) * MILLI,
    loss: 0,
    cond: new Array<number>(posts).fill(postCondition(level) * MILLI),
    dark: new Array<number>(posts).fill(0),
    order: [],
    count: 0,
    owed: 0,
    rest: 0,
    sent: 0,
    waiting: [],
    paid: [],
  };
}

/** The weight of a share at `level`, in hundredths: its packs times 17.7, rounded down. */
export const shareWeight = (level: number): number =>
  Math.floor((shareOf(level) * ORDER_WEIGHT) / 10);
/** The siege's weight W for `count` citizens on a landing of `level`, in hundredths. */
export const siegeWeight = (count: number, level: number): number => count * shareWeight(level);
/** The ticks over which the siege is owed W. */
export const siegePeriod = (count: number): number =>
  SHARE_TICKS + SLOWER_A_CITIZEN * Math.max(0, count - AWAKE_A_STATION);
/** The fodder in a swarm sent t ticks into the siege. */
export const swarmFodder = (t: number): number => SWARM_FODDER + Math.floor(t / FODDER_EVERY);
/** A swarm's weight: its fodder and its leader's 3. */
export const swarmWeight = (fodder: number): number =>
  fodder * RANKS.fodder.weight + RANKS.pack.weight;
/** The level of the `n`th swarm, sent t ticks into the siege of a landing at `level`. */
export const swarmLevel = (level: number, n: number, t: number): number =>
  Math.min(
    MOST_KIND_LEVEL,
    level + (PLACES[n % PLACES.length] as number) + Math.floor(t / LEVEL_EVERY),
  );
/** Swarms a station holds. */
export const roomOf = (count: number): number => Math.ceil(count / AWAKE_A_STATION);

/** The part of the pool lost a tick by `weight` slamming on one arc, in thousandths. */
export const arcLoss = (weight: number, dark: boolean, W: number): number =>
  W <= 0 ? 0 : Math.floor((LOSS_A_WEIGHT * MILLI * 100 * weight * (dark ? DARK_TIMES : 1)) / W);

// The shield's ground on a landing.

/** A landing's bubble, foot and posts, in landing tiles. */
export interface Ground {
  /** 1 for each tile of the yard. */
  readonly yard: Uint8Array;
  /** The foot: the yard's edge tiles, clockwise round the yard from the way out from the ramp's foot. */
  readonly foot: readonly number[];
}

const grounds = new WeakMap<Landing, Ground>();

/** The shield's ground on `landing`, worked out once. */
export function groundOf(landing: Landing): Ground {
  const known = grounds.get(landing);
  if (known) return known;
  const W = landing.width;
  const H = landing.height;
  const yard = new Uint8Array(W * H);
  landing.districtAt.forEach((d, i) => {
    if (d === 0) yard[i] = 1;
  });
  const edge: number[] = [];
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (let i = 0; i < W * H; i++) {
    if (!yard[i]) continue;
    const x = i % W;
    const y = (i - x) / W;
    sx += x;
    sy += y;
    n++;
    if (
      NEIGHBOURS.some(([dx, dy]) => {
        const nx = x + dx;
        const ny = y + dy;
        return nx >= 0 && ny >= 0 && nx < W && ny < H && !yard[ny * W + nx];
      })
    )
      edge.push(i);
  }
  // Vectors from the yard's middle, scaled by n so they stay whole.
  const vec = (i: number): [number, number] => {
    const x = i % W;
    return [n * x - sx, n * ((i - x) / W) - sy];
  };
  // The way out from the ramp's foot, a few tiles out.
  const [ox, oy] = OUT[landing.rampSide];
  const rx = n * (landing.ramp.x + 4 * ox) - sx;
  const ry = n * (landing.ramp.y + 4 * oy) - sy;
  // Clockwise on screen, y down, from the way out: the half turn from it first, then the other.
  const half = (vx: number, vy: number): number => {
    const cross = rx * vy - ry * vx;
    const dot = rx * vx + ry * vy;
    return cross > 0 || (cross === 0 && dot > 0) ? 0 : 1;
  };
  const foot = edge
    .map((i) => {
      const [vx, vy] = vec(i);
      return { i, vx, vy, h: half(vx, vy), r: vx * vx + vy * vy };
    })
    .sort((a, b) => {
      if (a.h !== b.h) return a.h - b.h;
      const cross = a.vx * b.vy - a.vy * b.vx;
      if (cross !== 0) return cross > 0 ? -1 : 1;
      return a.r - b.r || a.i - b.i;
    })
    .map((e) => e.i);
  const made = { yard, foot };
  grounds.set(landing, made);
  return made;
}

const OUT: Readonly<Record<Landing["rampSide"], readonly [number, number]>> = {
  north: [0, -1],
  south: [0, 1],
  east: [1, 0],
  west: [-1, 0],
};

/** The place on the foot of post `k` of `posts`: evenly by the foot's tiles, the way out midway between the last and the first. */
export const postPlace = (footLength: number, posts: number, k: number): number =>
  Math.floor(((2 * k + 1) * footLength) / (2 * posts));

/** The posts and arcs of a shield of `posts` on a landing, worked out once for each. */
export interface Posts {
  /** Each post's landing tile. */
  readonly tiles: readonly number[];
  /** Each post's place along the foot. */
  readonly places: readonly number[];
  /** The post whose arc each of the landing's stations is on. */
  readonly arcOf: readonly number[];
  /** The stations on each post's arc, in station order. */
  readonly stations: readonly (readonly number[])[];
}

const postsMade = new WeakMap<Landing, Map<number, Posts>>();

export function postsOf(landing: Landing, posts: number): Posts {
  let byCount = postsMade.get(landing);
  if (!byCount) {
    byCount = new Map();
    postsMade.set(landing, byCount);
  }
  const known = byCount.get(posts);
  if (known) return known;
  const { foot } = groundOf(landing);
  const W = landing.width;
  const places = Array.from({ length: posts }, (_, k) => postPlace(foot.length, posts, k));
  const tiles = places.map((p) => foot[p] as number);
  const apart = (s: number, k: number): number => {
    const t = tiles[k] as number;
    const st = landing.stations[s] as Point;
    const tx = t % W;
    return (tx - st.x) ** 2 + ((t - tx) / W - st.y) ** 2;
  };
  const arcOf = landing.stations.map((_, s) => {
    let best = 0;
    for (let k = 1; k < posts; k++) if (apart(s, k) < apart(s, best)) best = k;
    return best;
  });
  // A post with no station nearest it takes the station nearest it from a
  // post that has two or more, so every post's swarms have somewhere to
  // step out to and can be fought.
  const held = (k: number): number => arcOf.reduce((n, p) => n + (p === k ? 1 : 0), 0);
  for (let k = 0; k < posts; k++) {
    if (held(k) > 0) continue;
    let best = -1;
    for (let s = 0; s < arcOf.length; s++) {
      if (held(arcOf[s] as number) < 2) continue;
      if (best < 0 || apart(s, k) < apart(best, k)) best = s;
    }
    if (best >= 0) arcOf[best] = k;
  }
  const stations: number[][] = Array.from({ length: posts }, () => []);
  for (let s = 0; s < arcOf.length; s++) stations[arcOf[s] as number]?.push(s);
  const made = { tiles, places, arcOf, stations };
  byCount.set(posts, made);
  return made;
}

/** The place along the foot nearest landing tile (lx, ly), the lower on a tie. */
export function footPlace(landing: Landing, lx: number, ly: number): number {
  const { foot } = groundOf(landing);
  const W = landing.width;
  let best = 0;
  let bestD = Number.POSITIVE_INFINITY;
  foot.forEach((t, k) => {
    const tx = t % W;
    const d = (tx - lx) ** 2 + ((t - tx) / W - ly) ** 2;
    if (d < bestD) {
      best = k;
      bestD = d;
    }
  });
  return best;
}

/** Whether foot places a and b are within a sixth of the way round a foot of `length`, either way. */
export const withinSixth = (length: number, a: number, b: number): boolean => {
  const d = Math.abs(a - b);
  return 6 * Math.min(d, length - d) <= length;
};

// The bubble in the world.

/** Whether the shield stands now: from legs-plant until the break. */
export const holds = (world: World): boolean =>
  world.shield !== null &&
  world.shield !== undefined &&
  world.cycle !== null &&
  world.cycle.broke === 0;

/** Whether world tile (x, y) is inside the bubble while the shield holds: the city's own ground or the yard. */
export function inBubble(world: World, x: number, y: number): boolean {
  if (!holds(world)) return false;
  const terrain = terrainOf(world.atlas, x, y);
  if (terrain !== undefined && ABOARD.has(terrain)) return true;
  const on = landingOf(world);
  if (!on) return false;
  const lx = x + on.ox;
  const ly = y + on.oy;
  const { landing } = on;
  if (lx < 0 || ly < 0 || lx >= landing.width || ly >= landing.height) return false;
  return groundOf(landing).yard[ly * landing.width + lx] === 1;
}

/** Whether a blow from `from` on `at` crosses the bubble's edge, where it does nothing. */
export const acrossBubble = (world: World, from: Point, at: Point): boolean =>
  holds(world) && inBubble(world, from.x, from.y) !== inBubble(world, at.x, at.y);

/** Whether a siege swarm's pack is one. */
export const isSiegePack = (pack: PackState): boolean => pack.pocket === SIEGE_POCKET;

// The siege's part of a tick.

/** The citizens the world counts as awake. */
const awakeNow = (world: World): number =>
  world.actors.reduce((n, a) => n + (a.kind === ADVENTURER ? 1 : 0), 0);

/** The generator the shield draws from: the landing's seed, kept apart from the world's. */
const shieldRng = (cycle: Pick<Cycle, "landing">) =>
  createRng((cycle.landing.seed ^ 0x53494547) | 0);

/** The posts in an order drawn from `rng`, and the first part owed. */
export function drawOrder(
  cycle: Pick<Cycle, "landing">,
  posts: number,
): { order: number[]; first: number } {
  const rng = shieldRng(cycle);
  const order = Array.from({ length: posts }, (_, k) => k);
  for (let i = posts - 1; i > 0; i--) {
    const j = nextInt(rng, i + 1);
    [order[i], order[j]] = [order[j] as number, order[i] as number];
  }
  return { order, first: nextInt(rng, FIRST_PART) };
}

/** The landing's level, which the siege is levelled from. */
const levelOf = (cycle: Cycle): number => cycle.landing.level;

/**
 * The shield's part of a tick, before the break is looked for: the shield
 * comes up at legs-plant, the posts' order is drawn at the sighting, the
 * citizens are counted at the march, and from the siege's first tick the
 * horde is owed, sends, steps out and slams. `empty` is a test's `break`
 * input, which empties the pool; a held cycle's shield takes no loss.
 */
export function runShield(world: World, events: WorldEvent[], empty: boolean): void {
  const { cycle, tick } = world;
  if (!cycle) return;
  if (tick === cycle.start + LEGS_PLANT) world.shield = fullShield(0);
  const shield = world.shield;
  if (!shield) return;
  shield.loss = 0;
  if (tick === cycle.start + SIGHTING) {
    const { order, first } = drawOrder(cycle, shield.cond.length);
    shield.order = order;
    shield.owed = first;
  }
  if (tick === cycle.start + MARCH) shield.count = Math.max(1, awakeNow(world));
  const siege = siegeAt(cycle);
  if (cycle.broke > 0 || tick < siege || shield.count === 0) return;
  if (empty || (cycle.breakBy !== undefined && tick >= cycle.breakBy)) {
    shield.loss = shield.pool;
    shield.pool = 0;
    return;
  }
  const on = landingOf(world);
  const plate = world.plate;
  if (!on || !plate) return;
  const t = tick - siege;
  const posts = postsOf(on.landing, shield.cond.length);
  const W = siegeWeight(shield.count, levelOf(cycle));
  dropTargets(world, plate);
  // First what slams, as the last tick left the wall: a swarm sent then and
  // killed in the same tick never slams. Then what the pool and the lit posts lose.
  if (!cycle.held) slam(shield, arcWeights(world, plate, shield, posts, true), W, tick, events);
  // What is owed this tick, and the swarms it sends to the posts in turn.
  const D = PRESSURE * siegePeriod(shield.count);
  shield.rest += W * (PRESSURE + t);
  const whole = Math.floor(shield.rest / D);
  shield.owed += whole;
  shield.rest -= whole * D;
  const fodder = swarmFodder(t);
  const weight = swarmWeight(fodder) * 100;
  while (shield.owed >= weight) {
    shield.owed -= weight;
    const n = shield.sent;
    shield.sent++;
    shield.waiting.push({
      post: shield.order[n % shield.order.length] as number,
      fodder,
      level: swarmLevel(levelOf(cycle), n, t),
    });
  }
  stepOut(world, plate, shield, posts);
}

/**
 * The pool's loss to `slamming`, the weight slamming on each arc: the
 * weight pressing on the shield, three times over on a dark post's arc,
 * times LOSS_A_WEIGHT over W, in thousandths rounded down once for the whole.
 */
export function poolLoss(
  slamming: readonly number[],
  dark: (p: number) => boolean,
  W: number,
): number {
  let pressed = 0;
  for (let p = 0; p < slamming.length; p++)
    pressed += (slamming[p] as number) * (dark(p) ? DARK_TIMES : 1);
  return W <= 0 ? 0 : Math.floor((LOSS_A_WEIGHT * MILLI * 100 * pressed) / W);
}

/** One tick's slams: the pool loses `poolLoss`, each lit post its arc's `arcLoss`, and a post with none left goes dark. */
function slam(
  shield: Shield,
  slamming: number[],
  W: number,
  tick: number,
  events: WorldEvent[],
): void {
  const loss = poolLoss(slamming, (p) => (shield.dark[p] as number) > 0, W);
  for (let p = 0; p < slamming.length; p++) {
    if ((shield.dark[p] as number) > 0) continue;
    shield.cond[p] = (shield.cond[p] as number) - arcLoss(slamming[p] as number, false, W);
    if ((shield.cond[p] as number) <= 0) {
      shield.cond[p] = 0;
      shield.dark[p] = tick;
      events.push({ type: "dark", tick, post: p });
    }
  }
  shield.loss = Math.min(loss, shield.pool);
  shield.pool -= shield.loss;
}

/** A siege swarm stops going for a citizen that is down, mending, gone or inside the bubble. */
function dropTargets(world: World, plate: Plate): void {
  const byId = gridOf(world).byId;
  for (const pack of plate.packs) {
    if (!isSiegePack(pack) || pack.target === 0) continue;
    const c = byId.get(pack.target);
    if (!c || c.hp <= 0 || mending(c) || inBubble(world, c.x, c.y)) pack.target = 0;
  }
}

/** The station's world tile. */
const stationAt = (world: World, s: number): Point | undefined => {
  const on = landingOf(world);
  const p = on?.landing.stations[s];
  return on && p ? { x: p.x - on.ox, y: p.y - on.oy } : undefined;
};

/** The station a siege pack holds, by its post (x, y); -1 if none. */
function stationOf(world: World, pack: PackState): number {
  const on = landingOf(world);
  if (!on) return -1;
  const lx = pack.x + on.ox;
  const ly = pack.y + on.oy;
  return on.landing.stations.findIndex((s) => s.x === lx && s.y === ly);
}

/** Each siege pack's live members, by pack id. */
function swarmMembers(world: World): Map<number, Actor[]> {
  const members = new Map<number, Actor[]>();
  for (const a of world.actors) {
    if (!a.siege || a.pack === 0 || a.hp <= 0) continue;
    const list = members.get(a.pack);
    if (list) list.push(a);
    else members.set(a.pack, [a]);
  }
  return members;
}

/** A monster's weight, by its rank. */
const weightOfActor = (a: Actor): number => RANKS[a.kind as Rank]?.weight ?? 0;

/**
 * The weight on each post's arc: every swarm at a station on it and every
 * one waiting against it, or with `slamOnly` those that slam: one waiting,
 * or one with no target whose monsters are all back within BACK_REACH of
 * its station.
 */
export function arcWeights(
  world: World,
  plate: Plate,
  shield: Shield,
  posts: Posts,
  slamOnly: boolean,
): number[] {
  const weights = new Array<number>(shield.cond.length).fill(0);
  for (const w of shield.waiting)
    weights[w.post] = (weights[w.post] as number) + swarmWeight(w.fodder);
  const members = swarmMembers(world);
  for (const pack of plate.packs) {
    if (!isSiegePack(pack)) continue;
    const s = stationOf(world, pack);
    const p = s < 0 ? undefined : posts.arcOf[s];
    const mine = members.get(pack.id);
    if (p === undefined || !mine) continue;
    if (slamOnly && !slams(pack, mine)) continue;
    weights[p] = (weights[p] as number) + mine.reduce((n, a) => n + weightOfActor(a), 0);
  }
  return weights;
}

/** Whether a swarm at its station slams: nobody it goes for, and all of it back by the station. */
export const slams = (pack: PackState, members: readonly Actor[]): boolean =>
  pack.target === 0 &&
  members.every((m) => Math.max(Math.abs(m.x - pack.x), Math.abs(m.y - pack.y)) <= BACK_REACH);

/**
 * Swarms waiting in the black step out, oldest first, onto the station of
 * their post's arc with the fewest swarms, the lower station on a tie, while
 * a station there has room and the plate is under its cap. A station with
 * room by count but not enough ground near it for the swarm's monsters is
 * passed over for the next.
 */
function stepOut(world: World, plate: Plate, shield: Shield, posts: Posts): void {
  if (shield.waiting.length === 0) return;
  const room = roomOf(shield.count);
  const onStation = new Map<number, number>();
  const members = swarmMembers(world);
  for (const pack of plate.packs) {
    // A swarm whose last monster fell this tick has left its station.
    if (!isSiegePack(pack) || !members.has(pack.id)) continue;
    const s = stationOf(world, pack);
    onStation.set(s, (onStation.get(s) ?? 0) + 1);
  }
  let onPlate = monstersOnPlate(world);
  const left: Waiting[] = [];
  let capped = false;
  for (const w of shield.waiting) {
    const size = w.fodder + 1;
    if (capped || onPlate + size > CAP) {
      capped = true;
      left.push(w);
      continue;
    }
    const choices = [...(posts.stations[w.post] ?? [])]
      .filter((s) => (onStation.get(s) ?? 0) < room)
      .sort((a, b) => (onStation.get(a) ?? 0) - (onStation.get(b) ?? 0) || a - b);
    let placed = false;
    for (const s of choices) {
      const at = stationAt(world, s);
      const spots = at ? spotsNear(world, at, w.fodder) : null;
      if (!at || !spots) continue;
      layStation(world, plate, at, w, spots);
      onStation.set(s, (onStation.get(s) ?? 0) + 1);
      onPlate += size;
      placed = true;
      break;
    }
    if (!placed) left.push(w);
  }
  shield.waiting = left;
}

const key = (x: number, y: number): number => (y + 0x8000) * 0x10000 + (x + 0x8000);

/**
 * Tiles for a swarm's leader and `fodder` fodder near station `at`, within
 * BACK_REACH of it, outside the bubble and on nobody's tile, fodder three to
 * a tile: the nearest by the walk from the station. Null if they do not fit.
 */
function spotsNear(world: World, at: Point, fodder: number): Point[] | null {
  const solid = new Set<number>();
  const shared = new Map<number, number>();
  for (const a of world.actors) {
    const k = key(a.x, a.y);
    if (a.pack > 0 && a.kind === "fodder") shared.set(k, (shared.get(k) ?? 0) + 1);
    else solid.add(k);
  }
  const { atlas } = world;
  const out: Point[] = [];
  let leader = false;
  let left = fodder;
  const seen = new Set<number>([key(at.x, at.y)]);
  const queue: Point[] = [at];
  for (let head = 0; head < queue.length && (left > 0 || !leader); head++) {
    const here = queue[head] as Point;
    const k = key(here.x, here.y);
    if (walkable(atlas, here.x, here.y) && !inBubble(world, here.x, here.y) && !solid.has(k)) {
      const n = shared.get(k) ?? 0;
      if (!leader && n === 0) {
        out.unshift(here);
        leader = true;
      } else {
        for (let c = n; c < FODDER_PER_TILE && left > 0; c++) {
          out.push(here);
          left--;
        }
      }
    }
    for (const [dx, dy] of NEIGHBOURS) {
      const x = here.x + dx;
      const y = here.y + dy;
      const nk = key(x, y);
      if (seen.has(nk) || Math.max(Math.abs(x - at.x), Math.abs(y - at.y)) > BACK_REACH) continue;
      if (!walkable(atlas, x, y)) continue;
      seen.add(nk);
      queue.push({ x, y });
    }
  }
  return leader && left === 0 ? out : null;
}

/** Puts a waiting swarm down at its station: its leader first, then its fodder. */
function layStation(world: World, plate: Plate, at: Point, w: Waiting, spots: Point[]): void {
  const id = plate.nextPack++;
  const leader = world.nextActorId;
  spots.forEach((p, i) => {
    addMonster(world, i === 0 ? "pack" : "fodder", w.level, id, p.x, p.y);
    (world.actors[world.actors.length - 1] as Actor).siege = true;
  });
  plate.packs.push({
    id,
    kind: SWARM,
    x: at.x,
    y: at.y,
    pocket: SIEGE_POCKET,
    level: w.level,
    pay: 1,
    per: 1,
    owner: 0,
    den: -1,
    leader,
    target: 0,
    struck: [],
    size: spots.length,
  });
}

/** A citizen struck a siege swarm: it goes for that citizen, unless it is going for one already. */
export function siegeStruck(world: World, pack: PackState, attacker: Actor): void {
  if (!pack.struck.includes(attacker.id)) {
    pack.struck.push(attacker.id);
    pack.struck.sort((p, q) => p - q);
  }
  if (pack.target !== 0) return;
  pack.target = attacker.id;
  // It turns on the striker now, not at its next slam.
  for (const a of world.actors) if (a.pack === pack.id && a.windup === 0) a.wait = 0;
}

// A siege swarm's monster.

/**
 * A siege monster's decision, while the shield holds: strike the citizen its
 * swarm goes for if it is in reach, else close on it outside the bubble;
 * with nobody to go for, back to within BACK_REACH of its station, and there
 * it slams.
 */
export function swarmThink(world: World, actor: Actor, events: WorldEvent[]): void {
  if (actor.wait > 0) {
    actor.wait--;
    return;
  }
  const plate = world.plate;
  const pack = plate?.packs.find((p) => p.id === actor.pack);
  if (!pack) {
    actor.wait = SLAM_TICKS;
    return;
  }
  const target = pack.target === 0 ? undefined : gridOf(world).byId.get(pack.target);
  if (target) {
    const dx = target.x - actor.x;
    const dy = target.y - actor.y;
    if (
      (dx === 0 || dy === 0) &&
      Math.abs(dx) + Math.abs(dy) <= reachOf(world, actor) &&
      (dx !== 0 || dy !== 0) &&
      attackAt(world, actor, target.x, target.y, events)
    )
      return;
    const way = siegeWay(world, actor, (x, y) => closesOn(target, x, y));
    if (way.length > 0) setPath(world, actor, way.slice(0, 1));
    else actor.wait = 2;
    return;
  }
  const near = (x: number, y: number): boolean =>
    Math.max(Math.abs(x - pack.x), Math.abs(y - pack.y)) <= BACK_REACH;
  if (near(actor.x, actor.y)) {
    actor.wait = SLAM_TICKS;
    return;
  }
  const way = siegeWay(world, actor, near);
  if (way.length > 0) setPath(world, actor, way.slice(0, 1));
  else actor.wait = 2;
}

/** Whether a siege monster may stand on (x, y): anywhere outside the bubble. */
export const swarmMayStand = (world: World, x: number, y: number): boolean =>
  !inBubble(world, x, y);

/**
 * The shortest walk from a siege monster to a tile `goal` accepts, outside
 * the bubble and round anyone in its way, within WAY_REACH tiles of where it
 * stands; [] if there is none.
 */
function siegeWay(world: World, actor: Actor, goal: (x: number, y: number) => boolean): Point[] {
  const { atlas } = world;
  const start = tileAt(atlas, actor.x, actor.y);
  if (start < 0) return [];
  const W = atlas.width;
  const from = new Map<number, number>([[start, -1]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head] as number;
    const hx = (here % W) + atlas.left;
    const hy = Math.floor(here / W) + atlas.top;
    if (head > 0 && goal(hx, hy)) {
      const path: Point[] = [];
      for (let t = here; t !== start; t = from.get(t) as number)
        path.push({ x: (t % W) + atlas.left, y: Math.floor(t / W) + atlas.top });
      return path.reverse();
    }
    for (let d = 0; d < 4; d++) {
      const t = stepTile(atlas, here, d);
      if (t < 0 || from.has(t)) continue;
      const x = (t % W) + atlas.left;
      const y = Math.floor(t / W) + atlas.top;
      if (Math.max(Math.abs(x - actor.x), Math.abs(y - actor.y)) > WAY_REACH) continue;
      if (inBubble(world, x, y) || blockerAt(world, x, y, actor)) continue;
      from.set(t, here);
      queue.push(t);
    }
  }
  return [];
}

// Pay.

/**
 * Whether a siege kill may still pay `citizen`: the siege pays a citizen up
 * to its share's weight a landing. Past that a kill gives no experience and
 * drops nothing.
 */
export function siegePays(world: World, citizen: Actor): boolean {
  const shield = world.shield;
  if (!shield) return true;
  const paid = shield.paid.find(([id]) => id === citizen.id)?.[1] ?? 0;
  return paid < shareWeight(armsOf(citizen));
}

/** Counts a siege kill's weight to the citizen who made it. */
export function paySiege(world: World, citizen: Actor, monster: Actor): void {
  const shield = world.shield;
  if (!shield) return;
  const weight = weightOfActor(monster) * 100;
  const at = shield.paid.findIndex(([id]) => id >= citizen.id);
  const entry = shield.paid[at];
  if (entry && entry[0] === citizen.id) entry[1] = Math.min(0x7fffffff, entry[1] + weight);
  else if (at < 0) shield.paid.push([citizen.id, weight]);
  else shield.paid.splice(at, 0, [citizen.id, weight]);
}

// Sensors.

/**
 * `shield`: the part of the pool left, 0 to 100, rounded up, so it reads 0
 * only with no shield standing.
 */
export function shieldLeft(world: World): number {
  const shield = world.shield;
  if (!shield || !holds(world)) return 0;
  const full = shieldPoints(shield.level) * MILLI;
  return Math.floor((100 * shield.pool + full - 1) / full);
}

/** What `lift_eta` reads before the sighting. */
const NOT_SEEN = 9999;

/**
 * The siege run forward with nobody in it, from `from` at siege time `t0`
 * (the first tick it runs): every swarm slams, each sent from now is against
 * the arc it is sent to. The siege time the pool would reach 0, or t0 +
 * FORWARD_MOST if it would not by then.
 */
export function forwardBreak(
  from: {
    pool: number;
    cond: readonly number[];
    dark: readonly number[];
    owed: number;
    rest: number;
    sent: number;
    onArc: readonly number[];
  },
  order: readonly number[],
  count: number,
  level: number,
  t0: number,
): number {
  const W = siegeWeight(count, level);
  const D = PRESSURE * siegePeriod(count);
  const onArc = from.onArc.slice();
  const cond = from.cond.slice();
  const dark = from.dark.map((d) => d > 0);
  let { pool, owed, rest, sent } = from;
  for (let t = t0; t < t0 + FORWARD_MOST; t++) {
    // As `runShield` has it: the slam first, then what is owed and sent.
    pool -= poolLoss(onArc, (p) => dark[p] as boolean, W);
    for (let p = 0; p < onArc.length; p++) {
      if (dark[p]) continue;
      cond[p] = (cond[p] as number) - arcLoss(onArc[p] as number, false, W);
      if ((cond[p] as number) <= 0) dark[p] = true;
    }
    if (pool <= 0) return t;
    rest += W * (PRESSURE + t);
    const whole = Math.floor(rest / D);
    owed += whole;
    rest -= whole * D;
    const weight = swarmWeight(swarmFodder(t));
    while (owed >= weight * 100) {
      owed -= weight * 100;
      const p = order[sent % order.length] as number;
      onArc[p] = (onArc[p] as number) + weight;
      sent++;
    }
  }
  return t0 + FORWARD_MOST;
}

const etas = new WeakMap<World, { tick: number; eta: number }>();
const before = new WeakMap<Shield, Map<number, number>>();

/**
 * `lift_eta`: ticks until lift-off. From the sighting, the ticks to the
 * front, then the ticks the shield would last if nothing more were killed
 * and nobody struck anything (`forwardBreak`), and LIFT_TICKS more, 9998 at
 * most; from the break, the ticks to the lift. 9999 before the sighting.
 * Worked out once a tick.
 */
export function liftEta(world: World): number {
  const { cycle, tick } = world;
  if (!cycle || tick < cycle.start + SIGHTING) return NOT_SEEN;
  if (cycle.broke > 0)
    return tick < cycle.broke + LIFT_TICKS
      ? Math.min(NOT_SEEN - 1, cycle.broke + LIFT_TICKS - tick)
      : NOT_SEEN;
  const shield = world.shield;
  if (!shield || shield.order.length === 0) return NOT_SEEN;
  const known = etas.get(world);
  if (known && known.tick === tick) return known.eta;
  const siege = siegeAt(cycle);
  let breakTick: number;
  // A held cycle's shield takes no loss: it breaks by a test's input, or on
  // its `breakBy` tick.
  if (cycle.held) breakTick = cycle.breakBy ?? Number.POSITIVE_INFINITY;
  else if (tick < siege) {
    const count = shield.count > 0 ? shield.count : Math.max(1, awakeNow(world));
    let byCount = before.get(shield);
    if (!byCount) {
      byCount = new Map();
      before.set(shield, byCount);
    }
    let t = byCount.get(count);
    if (t === undefined) {
      const full = fullShield(shield.level);
      t = forwardBreak(
        {
          ...full,
          owed: shield.owed,
          rest: 0,
          sent: 0,
          onArc: new Array<number>(full.cond.length).fill(0),
        },
        shield.order,
        count,
        levelOf(cycle),
        0,
      );
      byCount.set(count, t);
    }
    breakTick = siege + t;
  } else {
    const on = landingOf(world);
    const plate = world.plate;
    if (!on || !plate) return NOT_SEEN;
    const posts = postsOf(on.landing, shield.cond.length);
    const onArc = arcWeights(world, plate, shield, posts, false);
    breakTick =
      siege +
      forwardBreak(
        { ...shield, onArc },
        shield.order,
        shield.count,
        levelOf(cycle),
        tick - siege + 1,
      );
  }
  const eta = Math.min(NOT_SEEN - 1, breakTick + LIFT_TICKS - tick);
  etas.set(world, { tick, eta });
  return eta;
}

/** The point of the bubble's edge a citizen last came in at, as a place on the foot. */
export function sideOf(world: World, actor: Actor): number {
  const on = landingOf(world);
  if (!on) return 0;
  const length = groundOf(on.landing).foot.length;
  if (length === 0) return 0;
  if (actor.side !== undefined && actor.side < length) return actor.side;
  let h = 0;
  for (let i = 0; i < actor.account.length; i++)
    h = (Math.imul(h, 31) + actor.account.charCodeAt(i)) | 0;
  return ((h % length) + length) % length;
}

/** The world tile of a citizen's side on the foot. */
export function sidePoint(world: World, actor: Actor): Point {
  const on = landingOf(world);
  if (!on) return actor;
  const { foot } = groundOf(on.landing);
  const W = on.landing.width;
  const n = foot.length;
  const s = sideOf(world, actor);
  // The foot runs through woods and rock in places. A side drawn from the
  // account can fall there, and nobody can walk to it, so the nearest open
  // tile of the foot either way round stands for it, the clockwise one first.
  for (let k = 0; k <= n >> 1; k++)
    for (const i of [(s + k) % n, (s - k + n) % n]) {
      const t = foot[i] as number;
      const at = { x: (t % W) - on.ox, y: Math.floor(t / W) - on.oy };
      if (walkable(world.atlas, at.x, at.y)) return at;
    }
  return actor;
}

/** Marks where a citizen came into the bubble, as it steps in from outside. */
export function cameIn(world: World, actor: Actor, from: Point, to: Point): void {
  if (actor.kind !== ADVENTURER || !holds(world)) return;
  if (inBubble(world, from.x, from.y) || !inBubble(world, to.x, to.y)) return;
  const on = landingOf(world);
  if (!on) return;
  actor.side = footPlace(on.landing, to.x + on.ox, to.y + on.oy);
}

const choices = new WeakMap<World, { tick: number; by: Map<number, Actor | null> }>();

/** The `over` a citizen's program reads, 10 if it has none. */
const overOf = (world: World, actor: Actor): number => {
  const program = world.programs[actor.program];
  const at = program?.params.findIndex((p) => p.name === "over") ?? -1;
  return at < 0 ? 10 : (actor.params[at] ?? 10);
};

/**
 * The siege swarm's monster `siege_distance` finds for a citizen: of the
 * swarms at a station on the arcs of the posts within a sixth of the way
 * round the foot of its side, at any level up to its Arms plus `over`, one
 * it has struck that still stands first; then one on a dark post's arc,
 * then on the lit post with the least condition left; of those, one fewer
 * than three citizens are striking, one nobody is striking before one
 * somebody is, and the nearest. The swarm's monster nearest the citizen, or
 * undefined.
 */
export function siegeTarget(world: World, actor: Actor): Actor | undefined {
  const { cycle, plate, shield } = world;
  if (!cycle || !plate || !shield || cycle.broke > 0 || world.tick < siegeAt(cycle))
    return undefined;
  let memo = choices.get(world);
  if (!memo || memo.tick !== world.tick) {
    memo = { tick: world.tick, by: new Map() };
    choices.set(world, memo);
  }
  const known = memo.by.get(actor.id);
  if (known !== undefined) return known ?? undefined;
  const found = chooseSwarm(world, actor, plate, shield);
  memo.by.set(actor.id, found ?? null);
  return found;
}

function chooseSwarm(world: World, actor: Actor, plate: Plate, shield: Shield): Actor | undefined {
  const on = landingOf(world);
  if (!on) return undefined;
  const { foot } = groundOf(on.landing);
  const posts = postsOf(on.landing, shield.cond.length);
  const side = sideOf(world, actor);
  const top = armsOf(actor) + overOf(world, actor);
  const members = swarmMembers(world);
  const citizens = world.actors.filter(
    (a) => a.kind === ADVENTURER && a !== actor && a.hp > 0 && !mending(a),
  );
  const cheb = (a: Point, b: Point): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  interface Choice {
    nearest: Actor;
    steps: number;
    rank: number;
    strikers: number;
    mine: boolean;
  }
  const found: Choice[] = [];
  for (const pack of plate.packs) {
    if (!isSiegePack(pack)) continue;
    const mine = members.get(pack.id);
    if (!mine || mine.length === 0) continue;
    const s = stationOf(world, pack);
    const p = s < 0 ? undefined : posts.arcOf[s];
    if (p === undefined) continue;
    const struck = pack.struck.includes(actor.id);
    if (!struck && (pack.level > top || !withinSixth(foot.length, posts.places[p] as number, side)))
      continue;
    let nearest = mine[0] as Actor;
    for (const m of mine) if (cheb(actor, m) < cheb(actor, nearest)) nearest = m;
    const strikers = citizens.filter(
      (c) => pack.struck.includes(c.id) && mine.some((m) => cheb(c, m) <= 2),
    ).length;
    const dark = (shield.dark[p] as number) > 0;
    found.push({
      nearest,
      steps: cheb(actor, nearest),
      rank: dark ? -1 : (shield.cond[p] as number),
      strikers,
      mine: struck,
    });
  }
  found.sort(
    (a, b) =>
      Number(b.mine) - Number(a.mine) ||
      a.rank - b.rank ||
      Number(a.strikers >= 3) - Number(b.strikers >= 3) ||
      Number(a.strikers > 0) - Number(b.strikers > 0) ||
      a.steps - b.steps ||
      a.nearest.id - b.nearest.id,
  );
  return found[0]?.nearest;
}

// The state.

/** The shield as numbers, for the world's hash. */
export const shieldInts = (shield: Shield): number[] => [
  shield.level,
  shield.pool,
  shield.loss,
  shield.cond.length,
  ...shield.cond,
  ...shield.dark.flatMap(halves),
  shield.order.length,
  ...shield.order,
  shield.count,
  shield.owed,
  ...halves(shield.rest),
  shield.sent,
  shield.waiting.length,
  ...shield.waiting.flatMap((w) => [w.post, w.fodder, w.level]),
  shield.paid.length,
  ...shield.paid.flat(),
];

const halves = (n: number): number[] => [
  n % 0x1_0000_0000,
  (n - (n % 0x1_0000_0000)) / 0x1_0000_0000,
];

/**
 * A saved shield read back for a world at `tick` on cycle `cycle`, or null
 * if it is not one a world could hold.
 */
export function readShield(
  raw: unknown,
  cycle: Cycle,
  tick: number,
  nextActorId: number,
): Shield | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const { level, pool, loss, cond, dark, order, count, owed, rest, sent, waiting, paid } =
    raw as Record<string, unknown>;
  if (!isInt32(level) || level < 0 || level > MOST_SHIELD_LEVEL) return null;
  const posts = shieldPosts(level);
  const full = shieldPoints(level) * MILLI;
  if (!isInt32(pool) || pool < 0 || pool > full) return null;
  if (!isInt32(loss) || loss < 0 || loss > full) return null;
  const whole = (v: unknown, most: number): v is number[] =>
    Array.isArray(v) && v.length === posts && v.every((n) => isInt32(n) && n >= 0 && n <= most);
  if (!whole(cond, postCondition(level) * MILLI)) return null;
  if (
    !Array.isArray(dark) ||
    dark.length !== posts ||
    !dark.every((d) => typeof d === "number" && Number.isSafeInteger(d) && d >= 0 && d <= tick)
  )
    return null;
  // A dark post has nothing left, and a lit one something.
  if (dark.some((d, p) => d > 0 !== ((cond[p] as number) === 0))) return null;
  const sighted = tick >= cycle.start + SIGHTING;
  if (!Array.isArray(order) || order.length !== (sighted ? posts : 0)) return null;
  if (
    !order.every((p) => isInt32(p) && p >= 0 && p < posts) ||
    new Set(order).size !== order.length
  )
    return null;
  const marched = tick >= cycle.start + MARCH;
  if (!isInt32(count) || (marched ? count < 1 : count !== 0)) return null;
  if (!isInt32(owed) || owed < 0) return null;
  if (typeof rest !== "number" || !Number.isSafeInteger(rest) || rest < 0) return null;
  if (!isInt32(sent) || sent < 0) return null;
  if (!Array.isArray(waiting) || waiting.length > sent) return null;
  const ws: Waiting[] = [];
  for (const w of waiting as unknown[]) {
    if (typeof w !== "object" || w === null) return null;
    const { post, fodder, level: l } = w as Record<string, unknown>;
    if (!isInt32(post) || post < 0 || post >= posts) return null;
    if (!isInt32(fodder) || fodder < SWARM_FODDER || fodder > 0xffff) return null;
    if (!isInt32(l) || l < 1 || l > MOST_KIND_LEVEL) return null;
    ws.push({ post, fodder, level: l });
  }
  if (!Array.isArray(paid)) return null;
  const ps: [number, number][] = [];
  for (const e of paid as unknown[]) {
    if (!Array.isArray(e) || e.length !== 2) return null;
    const [id, w] = e as unknown[];
    if (!isInt32(id) || id < 1 || id >= nextActorId || !isInt32(w) || w < 0) return null;
    const last = ps[ps.length - 1];
    if (last && last[0] >= id) return null;
    ps.push([id, w]);
  }
  return {
    level,
    pool,
    loss,
    cond: [...cond],
    dark: [...(dark as number[])],
    order: [...(order as number[])],
    count,
    owed,
    rest,
    sent,
    waiting: ws,
    paid: ps,
  };
}

/** The landing a cycle stands on, for the siege's checks. */
export const landingOfCycle = (cycle: Cycle): Landing => landingFor(cycle.city, cycle.landing);
