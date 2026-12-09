// The horde's front on a landing (docs/slice.md, section 1, "The front" and
// "The march"): the tick the black takes each tile, what it does to whatever
// stands on ground it holds, and `horde_distance`.
//
// From the sighting the black holds the ground fewer than g tiles from the
// rim or fewer than g steps' walk from a gap, where
// g = 1 + floor((G - 1) * (tick - 4,800) / (march - 4,800)) and G is the
// city's gather depth. From the march a tile is taken at
// march + ceil(750 * h / (h + d)), with h its walk from the black as it stood
// when the front marched and d its walk to the strip, and never before the
// tile before it on its way from the black. The strip and the yard are not
// taken before the break.
//
// All of that is a function of the landing and the march tick. The march is
// MARCH into the cycle until scouts' calls move it (piece 29), so the front at
// any tick follows from the cycle, which the snapshot saves and the hash
// covers. What the black does to the world (the monsters, drops and dens it
// takes, the life it costs) is ordinary state.

import { tileAt } from "./atlas.ts";
import { LIFT_TICKS, MARCH, MARCH_TICKS, SIGHTING } from "./cycle.ts";
import { fieldTo, stepsTo } from "./field.ts";
import { type CitySize, type Landing, RIM, STRIP } from "./landing.ts";
import { plateGround } from "./laying.ts";
import { NEIGHBOURS, type Point, TERRAINS } from "./map.ts";
import { landingOf } from "./packs.ts";
import { ADVENTURER, homeOf, kindOf, mending, type World } from "./world.ts";

/** How deep the black gathers along the rim by the march: G, by city (docs/slice.md, section 1). */
export const GATHER: Readonly<Record<CitySize, number>> = Object.freeze({ 1: 6, 2: 7 });
/** What `taken` holds for ground the black does not take before the break: the strip, the yard, and ground no walk reaches. */
export const NEVER = 0xffff;
/** `horde_distance` looks this many steps out; past that it reads NO_HORDE. */
export const HORDE_SIGHT = 24;
/** What `horde_distance` reads with no black within HORDE_SIGHT steps. */
export const NO_HORDE = 9999;
/**
 * A citizen on ground the black holds loses this part of its life, at least
 * 1, each whole second the black has held that tile from BLACK_GRACE on.
 */
export const BLACK_SHARE = 10;
const SECOND = 10;
/**
 * How long the black holds a tile before it harms a citizen there: time for
 * one it took the ground under, the rim at the sighting most often, to step
 * out across a few tiles of it.
 */
export const BLACK_GRACE = 3 * SECOND;

/** The front on one landing for one march. Ticks are counted from the cycle's 0:00. */
export interface Front {
  readonly width: number;
  readonly height: number;
  /** The march's tick. */
  readonly march: number;
  /** The tick the black takes each tile, row by row; NEVER for ground it does not take. */
  readonly taken: Uint16Array;
  /** Ticks since the break for the strip and yard. NEVER where the advance does not reach. */
  readonly advance: Uint16Array;
  /** Whether each tile is out on the landing: more than STRIP steps from the yard, counted over every tile. */
  readonly out: Uint8Array;
}

/** For each tile, how many steps it is from the yard over every tile, as the generator counts the strip. */
function fromYard(landing: Landing): Int32Array {
  const W = landing.width;
  const H = landing.height;
  const steps = new Int32Array(W * H).fill(-1);
  const queue: number[] = [];
  landing.districtAt.forEach((d, i) => {
    if (d !== 0) return;
    steps[i] = 0;
    queue.push(i);
  });
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head] as number;
    const x = i % W;
    const y = (i - x) / W;
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (steps[j] !== -1) continue;
      steps[j] = (steps[i] as number) + 1;
      queue.push(j);
    }
  }
  return steps;
}

/** A walk over `open` from `starts`, 4-connected: the steps to each tile (-1 where it does not reach), and the order it reached them. */
function walk(
  W: number,
  H: number,
  open: (i: number) => boolean,
  starts: readonly number[],
): { dist: Int32Array; order: number[] } {
  const dist = new Int32Array(W * H).fill(-1);
  const order = [...starts];
  for (const s of starts) dist[s] = 0;
  for (let head = 0; head < order.length; head++) {
    const i = order[head] as number;
    const x = i % W;
    const y = (i - x) / W;
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (dist[j] !== -1 || !open(j)) continue;
      dist[j] = (dist[i] as number) + 1;
      order.push(j);
    }
  }
  return { dist, order };
}

/**
 * For each tile, the lesser of its rows in from the rim (0 on the first row
 * inside it, and in the rim) and its walk from a gap, by which the black
 * gathers; -1 for tiles the black never takes.
 */
const gathers = new WeakMap<Landing, Int32Array>();
export function gatherOf(landing: Landing): Int32Array {
  const known = gathers.get(landing);
  if (known) return known;
  const W = landing.width;
  const H = landing.height;
  const ground = plateGround(landing);
  const yard = fromYard(landing);
  const onGround = (i: number): boolean =>
    ground.open[i] === true && (ground.walk[i] as number) >= 0 && (yard[i] as number) > STRIP;
  const gaps = landing.entries
    .map((e) => e.y * W + e.x)
    .filter((i) => (ground.walk[i] as number) >= 0);
  const fromGap = walk(W, H, (i) => ground.open[i] === true, gaps).dist;
  const out = new Int32Array(W * H).fill(-1);
  for (let i = 0; i < W * H; i++) {
    if (!onGround(i)) continue;
    const x = i % W;
    const y = (i - x) / W;
    // Ground in the rim itself, the way in at a gap, is held from the sighting.
    const row = Math.max(0, Math.min(x, y, W - 1 - x, H - 1 - y) - RIM);
    const g = fromGap[i] as number;
    out[i] = g === -1 ? row : Math.min(row, g);
  }
  gathers.set(landing, out);
  return out;
}

const fronts = new WeakMap<Landing, Map<number, Front>>();

/** The front on `landing` for a march at `march` ticks into the cycle, worked out once and kept. */
export function frontOf(landing: Landing, march: number = MARCH): Front {
  let byMarch = fronts.get(landing);
  if (!byMarch) {
    byMarch = new Map();
    fronts.set(landing, byMarch);
  }
  const known = byMarch.get(march);
  if (known) return known;
  const W = landing.width;
  const H = landing.height;
  const N = W * H;
  const G = GATHER[landing.citySize];
  const ground = plateGround(landing);
  const yard = fromYard(landing);
  const gather = gatherOf(landing);
  const out = Uint8Array.from(yard, (s) => (s > STRIP || s === -1 ? 1 : 0));
  const taken = new Uint16Array(N).fill(NEVER);
  // The gather: a tile is held from the first tick g passes its gather.
  const starts: number[] = [];
  for (let i = 0; i < N; i++) {
    const k = gather[i] as number;
    if (k < 0 || k >= G) continue;
    taken[i] = G <= 1 ? SIGHTING : SIGHTING + Math.ceil(((march - SIGHTING) * k) / (G - 1));
    starts.push(i);
  }
  // The march, over the ground it takes: never the strip or the yard.
  const marchable = (i: number): boolean => gather[i] !== -1;
  const fromBlack = walk(W, H, marchable, starts);
  const strip: number[] = [];
  for (let i = 0; i < N; i++) if (ground.open[i] && out[i] === 0 && yard[i] !== 0) strip.push(i);
  const toStrip = walk(W, H, (i) => ground.open[i] === true, strip).dist;
  for (const i of fromBlack.order) {
    const h = fromBlack.dist[i] as number;
    if (h === 0) continue;
    const d = Math.max(1, toStrip[i] as number);
    let back = 0;
    const x = i % W;
    const y = (i - x) / W;
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (fromBlack.dist[j] === h - 1)
        back = back === 0 ? (taken[j] as number) : Math.min(back, taken[j] as number);
    }
    taken[i] = Math.max(march + Math.ceil((MARCH_TICKS * h) / (h + d)), back);
  }
  // Ground the march's walk does not reach from the black is taken as the front reaches the bubble.
  for (let i = 0; i < N; i++)
    if (gather[i] !== -1 && taken[i] === NEVER) taken[i] = march + MARCH_TICKS;
  const front: Front = {
    width: W,
    height: H,
    march,
    taken,
    advance: breakAdvance(landing, out, taken),
    out,
  };
  byMarch.set(march, front);
  return front;
}

/** The march's walk rule from its old edge to the hull, over the strip and yard. */
function breakAdvance(landing: Landing, out: Uint8Array, taken: Uint16Array): Uint16Array {
  const { width: W, height: H } = landing;
  const { open } = plateGround(landing);
  const camp = TERRAINS.indexOf("camp");
  const isYard = (i: number): boolean => open[i] === true && out[i] === 0;
  const edge: number[] = [];
  const hull: number[] = [];
  const neighbours = (i: number): number[] => {
    const x = i % W;
    const y = (i - x) / W;
    return NEIGHBOURS.flatMap(([dx, dy]) => {
      const nx = x + dx;
      const ny = y + dy;
      return nx >= 0 && ny >= 0 && nx < W && ny < H ? [ny * W + nx] : [];
    });
  };
  for (let i = 0; i < W * H; i++) {
    if (taken[i] !== NEVER && neighbours(i).some(isYard)) edge.push(i);
    if (isYard(i) && neighbours(i).some((j) => landing.tiles[j] === camp)) hull.push(i);
  }
  const fromBlack = walk(W, H, isYard, edge);
  const toHull = walk(W, H, isYard, hull).dist;
  const at = new Uint16Array(W * H).fill(NEVER);
  for (const i of fromBlack.order) {
    const h = fromBlack.dist[i] as number;
    if (h === 0) continue;
    const d = Math.max(0, toHull[i] as number);
    let back = LIFT_TICKS;
    for (const j of neighbours(i)) {
      if (fromBlack.dist[j] !== h - 1) continue;
      back = Math.min(back, h === 1 ? 0 : (at[j] as number));
    }
    at[i] = Math.max(Math.ceil((LIFT_TICKS * h) / (h + d)), back);
  }
  for (let i = 0; i < at.length; i++) if (isYard(i) && at[i] === NEVER) at[i] = LIFT_TICKS;
  return at;
}

/** When the black takes a tile, measured from the start of the cycle. */
export function takenAt(front: Front, tile: number, broke: number): number {
  const taken = front.taken[tile] as number;
  if (taken !== NEVER) return taken;
  const advance = front.advance[tile] as number;
  return broke > 0 && advance !== NEVER ? broke + advance : Number.POSITIVE_INFINITY;
}

/**
 * For each tile and each d from 0 to HORDE_SIGHT, the first tick the black
 * holds a tile within d steps of it in a straight grid line: `near[d * N + i]`.
 */
const nears = new WeakMap<Uint16Array, Uint16Array>();
function nearOf(front: Front, taken: Uint16Array): Uint16Array {
  const known = nears.get(taken);
  if (known) return known;
  const { width: W, height: H } = front;
  const N = W * H;
  const near = new Uint16Array(N * (HORDE_SIGHT + 1));
  near.set(taken, 0);
  for (let d = 1; d <= HORDE_SIGHT; d++) {
    const from = (d - 1) * N;
    const to = d * N;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        let m = near[from + i] as number;
        if (x > 0) m = Math.min(m, near[from + i - 1] as number);
        if (x < W - 1) m = Math.min(m, near[from + i + 1] as number);
        if (y > 0) m = Math.min(m, near[from + i - W] as number);
        if (y < H - 1) m = Math.min(m, near[from + i + W] as number);
        near[to + i] = m;
      }
  }
  nears.set(taken, near);
  return near;
}

/** What `cutOf` holds for ground the black never cuts off from the city. */
const OPEN_WAY = 0x7fffffff;

/**
 * For each tile, the last tick from which a citizen walking at `pace` ticks a
 * step can still set out and walk to the strip without standing on ground the
 * black holds: the least of the tick before the black takes the tile and,
 * over the tiles beside it, the best such tick there less a step. OPEN_WAY on
 * the strip and the yard, where nothing is cut off, and -1 where no walk gets
 * to the strip at all. Worked out once for each front and pace, from the strip
 * outward, the latest first.
 */
const cuts = new WeakMap<Front, Map<number, Int32Array>>();
function cutOf(front: Front, open: readonly boolean[], pace: number): Int32Array {
  let byPace = cuts.get(front);
  if (!byPace) {
    byPace = new Map();
    cuts.set(front, byPace);
  }
  const known = byPace.get(pace);
  if (known) return known;
  const { width: W, height: H, taken } = front;
  const best = new Int32Array(W * H).fill(-1);
  const buckets: number[][] = [];
  const relax = (i: number, v: number): void => {
    const x = i % W;
    const y = (i - x) / W;
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (!open[j] || taken[j] === NEVER) continue;
      const by = Math.min((taken[j] as number) - 1, v === OPEN_WAY ? OPEN_WAY : v - pace);
      if (by < 0 || by <= (best[j] as number)) continue;
      best[j] = by;
      let bucket = buckets[by];
      if (!bucket) {
        bucket = [];
        buckets[by] = bucket;
      }
      bucket.push(j);
    }
  };
  const safe: number[] = [];
  for (let i = 0; i < W * H; i++)
    if (open[i] && taken[i] === NEVER) {
      best[i] = OPEN_WAY;
      safe.push(i);
    }
  for (const i of safe) relax(i, OPEN_WAY);
  // A step only ever lowers the tick, so taking the buckets from the top down
  // settles each tile at its best before its neighbours are offered it.
  for (let v = buckets.length - 1; v >= 0; v--) {
    const bucket = buckets[v];
    if (!bucket) continue;
    for (const i of bucket) if (best[i] === v) relax(i, v);
  }
  byPace.set(pace, best);
  return best;
}

/**
 * The last tick `actor`, walking at `pace` ticks a step, can set out from
 * where it stands and still get to the strip with the black holding none of
 * the ground it walks on when it is there; -1 if it cannot now. Null where
 * nothing cuts it off: before the sighting, off the landing's ground (the
 * deck and the ramp among it), and on the strip and the yard.
 */
export function cutOff(world: World, p: Point, pace: number): number | null {
  return cutClock(world, pace)?.(p.x, p.y) ?? null;
}

/**
 * Whether the black takes world tile (x, y) at the sighting itself: the rim
 * and the row inside it, and the ways in at its gaps. A citizen fighting by
 * the rim keeps off it when it can (brain.ts, `strikeTileAt` and
 * `wayClear`), so that the sighting takes the monster rather than the
 * citizen. Null off a landing.
 */
export function sightingBand(world: World): ((x: number, y: number) => boolean) | null {
  const on = landingOf(world);
  if (!on) return null;
  const { landing, ox, oy } = on;
  const gather = gatherOf(landing);
  const { width: W, height: H } = landing;
  return (x, y) => {
    const lx = x + ox;
    const ly = y + oy;
    return lx >= 0 && ly >= 0 && lx < W && ly < H && gather[ly * W + lx] === 0;
  };
}

/**
 * `cutOff` for many tiles at one pace, with the front looked up once: for a
 * search that asks of many tiles. Null where there is no front to cut a
 * citizen off: before the sighting and from the break. The deck and the ramp
 * stand over ground the plate leaves out, and read null too.
 */
export function cutClock(
  world: World,
  pace: number,
): ((x: number, y: number) => number | null) | null {
  const on = onFront(world);
  if (!on || on.broke > 0) return null;
  const { front, ox, oy } = on;
  const { width: W, height: H } = front;
  const landing = (landingOf(world) as NonNullable<ReturnType<typeof landingOf>>).landing;
  const { open } = plateGround(landing);
  const cut = cutOf(front, open, pace);
  const start = (world.cycle as NonNullable<World["cycle"]>).start;
  return (x, y) => {
    const lx = x + ox;
    const ly = y + oy;
    if (lx < 0 || ly < 0 || lx >= W || ly >= H) return null;
    const i = ly * W + lx;
    if (!open[i]) return null;
    const by = cut[i] as number;
    if (by === OPEN_WAY) return null;
    return by < 0 ? -1 : start + by;
  };
}

/**
 * Whether the black holds world tile (x, y) by tick `by`, from the sighting
 * on. A citizen's walk keeps off such ground (brain.ts, `wayTo`).
 */
export function blackBy(world: World, x: number, y: number, by: number): boolean {
  const at = blackClock(world);
  return at !== null && at(x, y) <= by;
}

/**
 * The tick the black takes world tile (x, y), for the world as it stands,
 * with the front looked up once: for a search that asks of many tiles.
 * Infinity for ground it does not take; null where there is no black to keep
 * off, before the sighting and off a landing.
 */
export function blackClock(world: World): ((x: number, y: number) => number) | null {
  const on = onFront(world);
  if (!on) return null;
  const { front, ox, oy, broke } = on;
  const { width: W, height: H } = front;
  const start = (world.cycle as NonNullable<World["cycle"]>).start;
  return (x, y) => {
    const lx = x + ox;
    const ly = y + oy;
    if (lx < 0 || ly < 0 || lx >= W || ly >= H) return Number.POSITIVE_INFINITY;
    return start + takenAt(front, ly * W + lx, broke);
  };
}

/** How near the black a citizen is pressed by it (see `pressed`), in steps. */
export const PRESS = 9;

/**
 * Whether the horde's black is within PRESS steps of `p` (`horde_distance`
 * under 9): a citizen pressed by it decides its walk again at each step, may
 * take the long way round to the deck, and a walk a monster near it bars
 * counts as getting nowhere, so its program can cut through rather than be
 * pinned against the black.
 */
export const pressed = (world: World, p: Point): boolean => hordeDistance(world, p) < PRESS;

/**
 * Whether tile (x, y) is a way out for a citizen the black holds, getting
 * there by tick `by` at `pace`: the black does not hold it then, and its way
 * home is still open from there (`cutOff`). A pocket the black has cut off is
 * no way out, though the black has not reached it yet.
 */
export function wayOut(
  world: World,
  black: (x: number, y: number) => number,
  x: number,
  y: number,
  by: number,
  pace: number,
): boolean {
  if (black(x, y) <= by) return false;
  const cut = cutOff(world, { x, y }, pace);
  return cut === null || cut >= by;
}

/** Whether `next` is nearer home than `p` by the walk. */
export function nearerHome(world: World, p: Point, next: Point): boolean {
  const { atlas } = world;
  const home = homeOf(world);
  const field = fieldTo(world, tileAt(atlas, home.x, home.y));
  const there = stepsTo(world, field, tileAt(atlas, next.x, next.y));
  return there >= 0 && there < stepsTo(world, field, tileAt(atlas, p.x, p.y));
}

/**
 * A citizen on open ground keeps off tiles the black will hold when the
 * step finishes. One already caught takes an open exit when it has one.
 * If every exit is held, it can still cross the black.
 */
export function keepsOff(
  at: (x: number, y: number) => number,
  from: Point,
  to: Point,
  now: number,
  by: number,
  openExit: boolean,
): boolean {
  return at(to.x, to.y) <= by && (openExit || at(from.x, from.y) > now);
}

/** The world's front and where its landing sits, from the sighting until lift-off; null otherwise. */
function onFront(
  world: World,
): { front: Front; ox: number; oy: number; t: number; broke: number } | null {
  const { cycle } = world;
  if (!cycle) return null;
  const t = world.tick - cycle.start;
  if (t < SIGHTING) return null;
  const on = landingOf(world);
  if (!on) return null;
  return {
    front: frontOf(on.landing, MARCH),
    ox: on.ox,
    oy: on.oy,
    t,
    broke: cycle.broke === 0 ? 0 : cycle.broke - cycle.start,
  };
}

/** Whether the black holds world tile (x, y) now. */
export function blackAt(world: World, x: number, y: number): boolean {
  const on = onFront(world);
  return on !== null && heldAt(on, x, y);
}

const heldAt = (on: NonNullable<ReturnType<typeof onFront>>, x: number, y: number): boolean =>
  heldFor(on, x, y) >= 0;

/** How many ticks the black has held world tile (x, y), 0 on the tick it takes it; -1 while it does not. */
function heldFor(on: NonNullable<ReturnType<typeof onFront>>, x: number, y: number): number {
  const { front, ox, oy, t, broke } = on;
  const lx = x + ox;
  const ly = y + oy;
  if (lx < 0 || ly < 0 || lx >= front.width || ly >= front.height) return -1;
  const taken = takenAt(front, ly * front.width + lx, broke);
  return taken <= t ? t - taken : -1;
}

/** Whether the black holds any of the nine tiles of a post at world tile (x, y): it is then in no pack's reach. */
export function blackNear(world: World, x: number, y: number): boolean {
  const on = onFront(world);
  if (!on) return false;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) if (heldAt(on, x + dx, y + dy)) return true;
  return false;
}

/** `horde_distance`: steps in a straight grid line from `p` to the nearest tile the black holds, NO_HORDE if none within HORDE_SIGHT. */
export function hordeDistance(world: World, p: Point): number {
  const on = onFront(world);
  if (!on) return NO_HORDE;
  const { front, ox, oy, t, broke } = on;
  const lx = p.x + ox;
  const ly = p.y + oy;
  if (lx < 0 || ly < 0 || lx >= front.width || ly >= front.height) return NO_HORDE;
  const N = front.width * front.height;
  const i = ly * front.width + lx;
  // The front has come to the strip. On its safe side the siege and ramp
  // rules decide when to leave.
  if (broke === 0 && t >= MARCH + MARCH_TICKS && front.out[i] === 0) return NO_HORDE;
  const near = nearOf(front, front.taken);
  const advance = broke > 0 ? nearOf(front, front.advance) : null;
  for (let d = 0; d <= HORDE_SIGHT; d++) {
    const tile = d * N + i;
    if ((near[tile] as number) <= t || (advance && (advance[tile] as number) <= t - broke))
      return d;
  }
  return NO_HORDE;
}

/**
 * The black's part of a tick, from the sighting to lift-off: a monster on
 * ground it holds is removed, uncounted, with no drop and no experience; a
 * drop there is lost; a den whose mouth it holds loses the packs still in it;
 * and a citizen there loses a tenth of its life (BLACK_SHARE) each whole
 * second the black has held its tile, from the third (BLACK_GRACE), which can
 * down it as a blow would.
 */
export function runFront(world: World): void {
  const on = onFront(world);
  if (!on) return;
  const plate = world.plate;
  let gone: Set<number> | null = null;
  for (const actor of world.actors) {
    const held = heldFor(on, actor.x, actor.y);
    if (held < 0) continue;
    if (actor.siege) continue;
    if (actor.kind !== ADVENTURER) {
      gone ??= new Set();
      gone.add(actor.id);
    } else if (
      held >= BLACK_GRACE &&
      held % SECOND === 0 &&
      !mending(actor) &&
      actor.hp > 0 &&
      (actor.safeUntil ?? 0) <= world.tick
    ) {
      actor.hp -= Math.max(1, Math.floor(kindOf(world, actor).hp / BLACK_SHARE));
    }
  }
  if (gone) {
    const out = gone;
    world.actors = world.actors.filter((a) => !out.has(a.id));
    world.marks = world.marks.filter((m) => !out.has(m.by));
  }
  if (world.drops.some((d) => heldAt(on, d.x, d.y)))
    world.drops = world.drops.filter((d) => !heldAt(on, d.x, d.y));
  if (plate)
    for (const den of plate.dens)
      if (den.queue.length > 0 && heldAt(on, den.x, den.y)) {
        den.queue = [];
        den.owed = 0;
      }
}
