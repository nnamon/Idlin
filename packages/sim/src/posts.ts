// Where each citizen aboard stands (docs/slice.md, section 2): a duty post
// or a place off watch for the transit, a place at the ramp's head while the
// legs plant, and a place at the rail on a landing. Every place is one of
// the deck's seats (deck.ts), two to a tile, and each is held by one citizen
// at most. A citizen's post is held from when it is given until the citizen
// leaves the world, through a landing too, so it comes back to the same post
// each transit. Its spot, the place it holds on a landing, goes when it steps
// off the deck, when the ramp comes down and at lift-off.

import { terrainOf } from "./atlas.ts";
import { type Cycle, landed, rampDown } from "./cycle.ts";
import { cityOf, landingFor, PER_TILE, type Posts, postsOf, type Seat } from "./deck.ts";
import type { Edge } from "./landing.ts";
import type { Point } from "./map.ts";
import { type Actor, ADVENTURER, type World } from "./world.ts";

/** The watch changes this many ticks after a cycle's 0:00, at 1:30 of the transit. */
export const WATCH_CHANGE = 900;
/** Ticks between one pair changing watch and the next. */
export const WATCH_STEP = 30;
/** Ticks a citizen at its place stands before its program decides again. */
export const MAN_TICKS = 20;
/**
 * The carrier's round, in ticks from a multiple of CARRY_ROUND: it sets off
 * from the hold at CARRY_OUT, waits at the forge or the galley until
 * CARRY_BACK, and comes back to the hold, where it waits for the next round.
 */
export const CARRY_ROUND = 120;
export const CARRY_OUT = 30;
export const CARRY_BACK = 90;

/** Whether (x, y) is the deck itself: a deck or hatch tile, not the ramp. */
export function onDeck(world: World, x: number, y: number): boolean {
  const terrain = terrainOf(world.atlas, x, y);
  return terrain === "deck" || terrain === "hatch";
}

/** The seats of the world's city. */
const postsFor = (cycle: Cycle): Posts => postsOf(cycle.city);

/** Whether a seat may be given out: every duty post and place off watch, but not the carrier's ends. */
export const usable = (posts: Posts, seat: number): boolean => {
  const s = posts.seats[seat];
  return s !== undefined && (s.duty || s.rank > 0);
};

const citizensOf = (world: World): Actor[] => world.actors.filter((a) => a.kind === ADVENTURER);

/**
 * Gives `actor` a post: the nearest duty post nobody holds, in grid steps
 * from where it stands and the lowest seat of those as near, or else the
 * first place off watch nobody holds. With every seat held it gets none.
 */
function givePost(world: World, actor: Actor, posts: Posts): void {
  const held = new Set<number>();
  for (const other of citizensOf(world))
    if (other !== actor && other.post >= 0) held.add(other.post);
  let best = -1;
  let bestSteps = 0;
  for (const seat of posts.duties) {
    if (held.has(seat)) continue;
    const s = posts.seats[seat] as Point;
    const steps = Math.abs(s.x - actor.x) + Math.abs(s.y - actor.y);
    if (best < 0 || steps < bestSteps) {
      best = seat;
      bestSteps = steps;
    }
  }
  if (best < 0) best = posts.offWatch.find((seat) => !held.has(seat)) ?? -1;
  if (best < 0) return;
  actor.post = best;
  actor.watch = world.tick;
}

/**
 * The seats taken on a landing, for giving out a spot: every spot another
 * citizen holds, and the post of every other citizen on the deck with no
 * spot, who stands it.
 */
function takenOnLanding(world: World, actor: Actor): Set<number> {
  const taken = new Set<number>();
  for (const other of citizensOf(world)) {
    if (other === actor) continue;
    if (other.spot >= 0) taken.add(other.spot);
    else if (other.post >= 0 && onDeck(world, other.x, other.y)) taken.add(other.post);
  }
  return taken;
}

/** The deck tile at the head of the ramp on side `side` of city `cycle.city`'s deck. */
function rampHead(cycle: Cycle, side: Edge): Point {
  const { width, height } = cityOf(cycle.city);
  if (side === "north") return { x: width >> 1, y: 0 };
  if (side === "south") return { x: width >> 1, y: height - 1 };
  if (side === "west") return { x: 0, y: height >> 1 };
  return { x: width - 1, y: height >> 1 };
}

const sideOf = (cycle: Cycle): Edge => landingFor(cycle.city, cycle.landing).rampSide;

/** The deck tile at the head of the ramp on the cycle's landing. */
export const headOf = (cycle: Cycle): Point => rampHead(cycle, sideOf(cycle));

const orders = new Map<string, readonly number[]>();

/** The seats in the order they are given out for the muster: nearest the ramp's head first. */
function musterOrder(cycle: Cycle, side: Edge): readonly number[] {
  const key = `muster:${cycle.city}:${side}`;
  const kept = orders.get(key);
  if (kept) return kept;
  const posts = postsFor(cycle);
  const head = rampHead(cycle, side);
  const away = (seat: number): number => {
    const s = posts.seats[seat] as Point;
    return Math.abs(s.x - head.x) + Math.abs(s.y - head.y);
  };
  const order = posts.seats
    .map((_, seat) => seat)
    .filter((seat) => usable(posts, seat))
    .sort((a, b) => away(a) - away(b) || a - b);
  orders.set(key, order);
  return order;
}

/**
 * The seats in the order they are given out at the rail on a landing: the
 * side the ramp is on first, then the ends, then the far side; along each,
 * every other tile and then the ones between; and the second seat of every
 * tile after the first of all of them.
 */
function railOrder(cycle: Cycle, side: Edge): readonly number[] {
  const key = `rail:${cycle.city}:${side}`;
  const kept = orders.get(key);
  if (kept) return kept;
  const posts = postsFor(cycle);
  const { width, height } = cityOf(cycle.city);
  const row = (y: number): Point[] => Array.from({ length: width }, (_, x) => ({ x, y }));
  const column = (x: number): Point[] => Array.from({ length: height }, (_, y) => ({ x, y }));
  const sides: Record<Edge, Point[]> = {
    north: row(0),
    south: row(height - 1),
    west: column(0),
    east: column(width - 1),
  };
  const opposite: Record<Edge, Edge> = {
    north: "south",
    south: "north",
    east: "west",
    west: "east",
  };
  const ends: Edge[] = side === "north" || side === "south" ? ["west", "east"] : ["north", "south"];
  const tiles: Point[] = [];
  const seen = new Set<number>();
  for (const edge of [side, ...ends, opposite[side]]) {
    const along = sides[edge];
    for (const pass of [0, 1])
      for (let i = pass; i < along.length; i += 2) {
        const p = along[i] as Point;
        const index = p.y * width + p.x;
        if (seen.has(index)) continue;
        seen.add(index);
        tiles.push(p);
      }
  }
  const order: number[] = [];
  for (const k of [0, 1])
    for (const p of tiles) {
      const seat = (p.y * width + p.x) * 2 + k;
      if (usable(posts, seat)) order.push(seat);
    }
  orders.set(key, order);
  return order;
}

/** The first seat of `order` not taken on the landing, or -1. */
function firstFree(world: World, actor: Actor, order: readonly number[]): number {
  const taken = takenOnLanding(world, actor);
  return order.find((seat) => !taken.has(seat)) ?? -1;
}

/** What `man` does: the way to walk, or with none, how long to stand. */
export interface Manning {
  readonly to: Point | null;
  readonly wait: number;
}

/**
 * The `man` action (docs/tactics.md): a citizen on the deck goes to its
 * place, or stands there. On a landing once the ramp is down, a citizen
 * holding a spot stands that; otherwise it stands its post, given one now
 * if it has none. While the legs plant, manning lets go of a spot, since
 * the citizen is staying aboard. The hold's post is a walk (CARRY_ROUND).
 * Off the deck, or on a world of one map, it is a pause of `idle`.
 */
export function man(world: World, actor: Actor, idle: number): Manning {
  const { cycle } = world;
  const stand = { to: null, wait: idle };
  if (!cycle || actor.kind !== ADVENTURER || !onDeck(world, actor.x, actor.y)) return stand;
  const posts = postsFor(cycle);
  const down = rampDown(cycle, world.tick);
  if (landed(cycle, world.tick) && !down) actor.spot = -1;
  let seat = down ? actor.spot : -1;
  if (seat < 0) {
    if (actor.post < 0) givePost(world, actor, posts);
    seat = actor.post;
  }
  let at = posts.seats[seat];
  if (!at) return stand;
  if (seat === actor.post && (actor.x !== at.x || actor.y !== at.y)) {
    const stray = strayOn(world, actor, posts, at);
    if (stray) {
      tradePosts(actor, stray);
      seat = actor.post;
      at = posts.seats[seat] as Seat;
    }
  }
  const here = actor.x === at.x && actor.y === at.y;
  if (seat === actor.post && at.name === "hold") return carry(world, actor, posts, at, here);
  return here ? { to: null, wait: MAN_TICKS } : { to: at, wait: idle };
}

/** Whether `actor` stands still: no walk left and no step under way. */
const still = (actor: Actor): boolean => actor.path.length === 0 && actor.moveTicksLeft === 0;

/**
 * A citizen standing on the tile of `actor`'s post when that tile is full,
 * but not at its own post (and holding no spot), that the two can trade
 * posts with; or undefined. Two citizens each on the other's post's tile,
 * with both tiles full, would otherwise wait for each other for ever, as
 * would a ring of three or more. The carrier's post is never traded.
 */
function strayOn(world: World, actor: Actor, posts: Posts, at: Seat): Actor | undefined {
  if (actor.spot >= 0 || at.name === "hold") return undefined;
  let standing = 0;
  let stray: Actor | undefined;
  for (const other of citizensOf(world)) {
    if (other === actor || other.x !== at.x || other.y !== at.y || !still(other)) continue;
    standing++;
    const own = posts.seats[other.post];
    if (stray || !own || own.name === "hold" || other.spot >= 0) continue;
    if (own.x !== at.x || own.y !== at.y) stray = other;
  }
  return standing >= PER_TILE ? stray : undefined;
}

/**
 * Two citizens trade posts, and with them when each came on or off watch,
 * which goes with the post: one taking a duty post takes the time its
 * holder came on watch.
 */
function tradePosts(a: Actor, b: Actor): void {
  const post = a.post;
  const watch = a.watch;
  a.post = b.post;
  a.watch = b.watch;
  b.post = post;
  b.watch = watch;
}

/**
 * The carrier's round: it waits at the hold until CARRY_OUT, walks to the
 * forge or the galley (the one by the round's number), waits there until
 * CARRY_BACK and walks back to the hold.
 */
function carry(world: World, actor: Actor, posts: Posts, hold: Point, here: boolean): Manning {
  const phase = world.tick % CARRY_ROUND;
  const round = (world.tick - phase) / CARRY_ROUND;
  const end = posts.carry[round % 2] as Point;
  const atEnd = posts.carry.some((p) => p.x === actor.x && p.y === actor.y);
  if (here) {
    if (phase >= CARRY_OUT && phase < CARRY_BACK - CARRY_OUT) return { to: end, wait: 0 };
    const until = phase < CARRY_OUT ? CARRY_OUT : CARRY_ROUND + CARRY_OUT;
    return { to: null, wait: until - phase };
  }
  if (atEnd && phase >= CARRY_OUT && phase < CARRY_BACK)
    return { to: null, wait: CARRY_BACK - phase };
  return { to: hold, wait: 0 };
}

/**
 * The muster (docs/slice.md, section 2): while the legs plant and the ramp
 * is up, a citizen on the deck walking for a tile off it goes to the ramp's
 * head instead, the free seat nearest it, there to wait for the ramp. The
 * tile to walk to, or null when this is not such a walk.
 */
export function musterAt(world: World, actor: Actor, to: Point): Point | null {
  const { cycle } = world;
  if (!cycle || actor.kind !== ADVENTURER) return null;
  if (!landed(cycle, world.tick) || rampDown(cycle, world.tick)) return null;
  if (!onDeck(world, actor.x, actor.y) || onDeck(world, to.x, to.y)) return null;
  if (actor.spot < 0) actor.spot = firstFree(world, actor, musterOrder(cycle, sideOf(cycle)));
  const seat = postsFor(cycle).seats[actor.spot];
  return seat ? { x: seat.x, y: seat.y } : null;
}

/**
 * A citizen's step from `from` onto `to`: stepping off the deck lets go of
 * its spot, and stepping up from the ramp onto the deck once the ramp is
 * down gives it a place at the rail.
 */
export function stepped(world: World, actor: Actor, from: Point, to: Point): void {
  const { cycle } = world;
  if (!cycle || actor.kind !== ADVENTURER) return;
  const was = onDeck(world, from.x, from.y);
  const is = onDeck(world, to.x, to.y);
  if (was && !is) actor.spot = -1;
  else if (!was && is && rampDown(cycle, world.tick))
    actor.spot = firstFree(world, actor, railOrder(cycle, sideOf(cycle)));
}

/** Every citizen lets go of its spot: as the ramp comes down, and at lift-off. */
export function clearSpots(world: World): void {
  for (const actor of world.actors) actor.spot = -1;
}

/**
 * The change of watch, from 1:30 (WATCH_CHANGE): every WATCH_STEP ticks the
 * citizen longest off watch takes the post of the one longest on, one pair
 * at a time so the deck is never a crowd on the move. Longest goes by when
 * each last came on or off watch, then by id, and only those on or off since
 * before the change began change, so nobody is relieved twice. The one
 * relieved takes the first place off watch nobody holds on a tile with room,
 * or with none, its relief's place. It decides at once, and its relief two
 * ticks on at the soonest, so the post's tile has room when the relief
 * comes, and neither waits on the other. Called every tick of a city.
 */
export function changeWatch(world: World): void {
  const { cycle } = world;
  if (!cycle) return;
  const began = cycle.start + WATCH_CHANGE;
  const since = world.tick - began;
  const posts = postsFor(cycle);
  if (since < 0 || since % WATCH_STEP !== 0 || since >= WATCH_STEP * posts.duties.length) return;
  let coming: Actor | undefined;
  let going: Actor | undefined;
  const longer = (a: Actor, b: Actor | undefined): boolean =>
    a.watch < began && (!b || a.watch < b.watch || (a.watch === b.watch && a.id < b.id));
  for (const actor of citizensOf(world)) {
    const seat = posts.seats[actor.post];
    if (!seat) continue;
    if (seat.duty) {
      if (longer(actor, going)) going = actor;
    } else if (longer(actor, coming)) coming = actor;
  }
  if (!coming || !going) return;
  const held = new Set<number>();
  const standing = new Map<number, number>();
  for (const actor of citizensOf(world)) {
    held.add(actor.post);
    const tile = actor.y * cityOf(cycle.city).width + actor.x;
    standing.set(tile, (standing.get(tile) ?? 0) + 1);
  }
  const room = (seat: number): boolean => {
    const s = posts.seats[seat] as Seat;
    return (standing.get(s.y * cityOf(cycle.city).width + s.x) ?? 0) < PER_TILE;
  };
  const free = posts.offWatch.find((seat) => !held.has(seat) && room(seat));
  const seat = free ?? coming.post;
  coming.post = going.post;
  going.post = seat;
  coming.watch = world.tick;
  going.watch = world.tick;
  if (going.wait > 0 && going.rule >= 0) going.wait = 0;
  if (coming.rule >= 0) coming.wait = Math.max(coming.wait, 2);
}

/**
 * Whether the posts and spots of a world's citizens are ones it could hold:
 * on a city, each a seat that may be given out or -1, no seat held twice,
 * and a spot only on a landing; on a world of one map, none. A monster holds
 * none.
 */
export function postsFit(world: World): boolean {
  const { cycle } = world;
  const posts = cycle ? postsFor(cycle) : null;
  const onLanding = cycle !== null && landed(cycle, world.tick);
  const heldPosts = new Set<number>();
  const heldSpots = new Set<number>();
  for (const actor of world.actors) {
    const { post, spot } = actor;
    if (post === -1 && spot === -1) continue;
    if (!posts || actor.kind !== ADVENTURER) return false;
    if (post !== -1 && (!usable(posts, post) || heldPosts.has(post))) return false;
    if (spot !== -1 && (!onLanding || !usable(posts, spot) || heldSpots.has(spot))) return false;
    heldPosts.add(post);
    heldSpots.add(spot);
  }
  return true;
}
