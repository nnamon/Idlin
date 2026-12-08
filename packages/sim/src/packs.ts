// The monsters on a landing, once they are laid (docs/slice.md, section 1):
// putting laying.ts's layout on the ground at legs-plant, the dens' clocks,
// the pack's own brain, keeping to the pocket, what the plate letters, the
// `pack_*` and `den_*` sensors, and the plate's part of a snapshot.
//
// A laid monster is an actor of one of the four rank kinds, at a level of its
// own, in a pack (`actor.pack`). It runs no Tactics program: the pack decides.
// A pack stands at its post until a citizen it will go for comes within 9
// tiles of any of it, inside its pocket or up to two tiles out from it along
// the grid; then the whole pack goes for that citizen. When the citizen goes
// down, goes aboard, or is out of the pocket and more than 9 tiles from all
// of it, it breaks off and walks back. While the citizen is out of the pocket
// but nearer, the pack only watches it: its monsters walk back towards their
// places, and it turns on any citizen it goes for that comes to the pocket or
// strikes it. It walks only over its pocket:
// its district and the gates of that district's passages. A den's pack comes
// up at a free post in any pocket at its level, on the tick the den lets it
// out: the one nearest the den's mouth with no citizen within 9 tiles of
// where it will stand, and never on or beside a citizen.
//
// Out on a landing, off the strip (`standsOff`), nothing that fights stands
// beside an enemy: a monster closes to two tiles from its citizen along the
// grid, where its blow of reach 2 lands, and the world, the citizens' walks
// and the step back in brain.ts keep both sides to that.

import { linked, stepTile, terrainOf, tileAt, walkable } from "./atlas.ts";
import { attackAt, wayOff } from "./brain.ts";
import { MARCH } from "./cycle.ts";
import { landingFor } from "./deck.ts";
import { blackNear } from "./front.ts";
import { type Grid, gridOf, setPath, tallyOf, tileOf } from "./grid.ts";
import { isInt32 } from "./hash.ts";
import type { Rank } from "./hit.ts";
import { type Landing, STRIP } from "./landing.ts";
import {
  AROUND,
  BRUTE_GAP,
  BRUTE_SLOTS,
  CAP,
  DEN_PACKS,
  gateOf,
  layPlate,
  MEMBERS,
  NEAR,
  onPost,
  PACK_KINDS,
  PAY_CAP,
  type PackKind,
  plateGround,
  roomOf,
  type Sharer,
  walkFrom,
} from "./laying.ts";
import { ABOARD, NEIGHBOURS, type Point } from "./map.ts";
import {
  type Actor,
  ADVENTURER,
  addMonster,
  armsOf,
  blockerAt,
  laidFodder,
  mending,
  reachOf,
  tooClose,
  type World,
  type WorldEvent,
} from "./world.ts";

/** A laid pack, as the world holds it. Coordinates are the world's. */
export interface PackState {
  readonly id: number;
  /** An index into PACK_KINDS. */
  readonly kind: number;
  /** Its post: for a guard the thing it stands beside, for an elite its den's mouth. */
  readonly x: number;
  readonly y: number;
  /** The district it keeps to. */
  readonly pocket: number;
  readonly level: number;
  /** It pays `pay / per` times what is written. */
  readonly pay: number;
  readonly per: number;
  /** The citizen whose share it was laid from, 0 for nobody's. */
  readonly owner: number;
  /** The den it came out of, or -1. */
  readonly den: number;
  /** Its leader's actor id; its other monsters' ids follow it. */
  readonly leader: number;
  /** The citizen it is going for, 0 while it stands. */
  target: number;
  /** Citizens that have struck it, in id order: it goes for them whatever their level. */
  struck: number[];
}

/** A pack waiting in a den. */
export interface Queued {
  readonly kind: number;
  readonly level: number;
  readonly pay: number;
  readonly per: number;
  readonly owner: number;
}

/** A den, as the world holds it. */
export interface DenState {
  /** Its mouth. */
  readonly x: number;
  readonly y: number;
  readonly pocket: number;
  readonly level: number;
  /** The packs still inside, in the order they were laid into it. */
  queue: Queued[];
  /** Ticks between its turns, fixed at legs-plant; 0 when nothing was left inside. */
  readonly every: number;
  /** The tick its clock owes the next turn. */
  next: number;
  /** Turns its clock has owed that no pack has taken yet: never more than the packs inside. */
  owed: number;
  /** The tick its last pack came out, legs-plant at first. */
  last: number;
}

export interface Plate {
  packs: PackState[];
  /** One for each of the landing's dens, in its order. */
  dens: DenState[];
  /** The id the next pack takes. */
  nextPack: number;
  /** Monsters killed on the landing since legs-plant. */
  kills: number;
  /** The indices of chests already opened, in opening order. */
  opened: number[];
}

/** The kind of a den's elite, as PackState holds it. */
export const ELITE = PACK_KINDS.indexOf("elite");

/** Ticks a pack's monster stands before it looks again, at its post. */
const POSTED_TICKS = 10;
/** A citizen within this many tiles of any of a pack, at its pocket, brings the pack on: its wake. */
export const SIGHT = 9;
/** A pack leaves alone a citizen this many levels over it or more, until struck by it. */
export const LEAVE_ALONE = 10;

/** A landing with its offset from world to landing tiles, and the districts each tile counts as. */
interface OnLanding {
  readonly landing: Landing;
  readonly ox: number;
  readonly oy: number;
  readonly pockets: Pockets;
}
/** Worked out once for each plate, which stands on one landing for its whole life. */
const plateLandings = new WeakMap<Plate, OnLanding>();

/** The landing the world stands on, if it is set down on one with its plate laid. */
export function landingOf(world: World): OnLanding | null {
  const { cycle, plate } = world;
  if (!cycle || plate === null) return null;
  let on = plateLandings.get(plate);
  if (!on) {
    const landing = landingFor(cycle.city, cycle.landing);
    on = { landing, ox: landing.city.x, oy: landing.city.y, pockets: pocketsOf(landing) };
    plateLandings.set(plate, on);
  }
  return on;
}

/** For each tile of a landing, the districts it counts as: its own, or the two a gate joins. */
interface Pockets {
  readonly a: Int16Array;
  readonly b: Int16Array;
}
const pocketMaps = new WeakMap<Landing, Pockets>();

function pocketsOf(landing: Landing): Pockets {
  const known = pocketMaps.get(landing);
  if (known) return known;
  const N = landing.width * landing.height;
  const a = new Int16Array(N).fill(-1);
  const b = new Int16Array(N).fill(-1);
  landing.districtAt.forEach((d, i) => {
    a[i] = d;
  });
  for (const passage of landing.passages)
    for (const t of passage.tiles) {
      const i = t.y * landing.width + t.x;
      if ((a[i] as number) < 0) {
        a[i] = passage.a;
        b[i] = passage.b;
      }
    }
  const made = { a, b };
  pocketMaps.set(landing, made);
  return made;
}

/** Whether world tile (x, y) is in `pocket`: a tile of the district or of one of its gates. */
export function inPocket(world: World, pocket: number, x: number, y: number): boolean {
  const on = landingOf(world);
  if (!on) return false;
  const { landing, ox, oy } = on;
  const lx = x + ox;
  const ly = y + oy;
  if (lx < 0 || ly < 0 || lx >= landing.width || ly >= landing.height) return false;
  const { a, b } = on.pockets;
  const i = ly * landing.width + lx;
  return a[i] === pocket || b[i] === pocket;
}

/** The pack a laid monster stands in. */
export function packOf(world: World, actor: Actor): PackState | undefined {
  const { plate } = world;
  if (!plate || actor.pack === 0) return undefined;
  return findPack(plate, actor.pack);
}

function findPack(plate: Plate, id: number): PackState | undefined {
  // Packs are kept in id order, so a binary search finds one.
  const { packs } = plate;
  let lo = 0;
  let hi = packs.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const p = packs[mid] as PackState;
    if (p.id === id) return p;
    if (p.id < id) lo = mid + 1;
    else hi = mid - 1;
  }
  return undefined;
}

/**
 * The pockets a citizen on world tile (x, y) is at: those the tile is in, and
 * those of the tiles up to two out from it in a straight line along the grid,
 * the second only over a walkable tile, from where a monster inside can
 * strike it with a reach of 2. Its blows count on their monsters and their
 * packs go for it; anywhere else it is outside. In no order, perhaps with
 * repeats; empty off the plate.
 */
export function pocketsAt(world: World, x: number, y: number): number[] {
  const on = landingOf(world);
  if (!on) return [];
  const { landing, ox, oy } = on;
  const { a, b } = on.pockets;
  const found: number[] = [];
  const add = (tx: number, ty: number): void => {
    const lx = tx + ox;
    const ly = ty + oy;
    if (lx < 0 || ly < 0 || lx >= landing.width || ly >= landing.height) return;
    const i = ly * landing.width + lx;
    const p = a[i] as number;
    const q = b[i] as number;
    if (p >= 0) found.push(p);
    if (q >= 0) found.push(q);
  };
  add(x, y);
  for (const [dx, dy] of NEIGHBOURS) {
    add(x + dx, y + dy);
    const far = { x: x + 2 * dx, y: y + 2 * dy };
    if (walkable(world.atlas, x + dx, y + dy) && walkable(world.atlas, far.x, far.y))
      add(far.x, far.y);
  }
  return found;
}

const outMasks = new WeakMap<Landing, Uint8Array>();

/**
 * Each landing tile marked 1 where it is out on the landing: more than STRIP
 * steps from the city's ground, counted 4-connected over every tile as the
 * generator counts the strip, so neither the yard nor the strip round it.
 */
function outOf(landing: Landing): Uint8Array {
  let out = outMasks.get(landing);
  if (out) return out;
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
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || steps[ny * W + nx] !== -1) continue;
      steps[ny * W + nx] = (steps[i] as number) + 1;
      queue.push(ny * W + nx);
    }
  }
  out = Uint8Array.from(steps, (s) => (s > STRIP || s === -1 ? 1 : 0));
  outMasks.set(landing, out);
  return out;
}

/**
 * Whether world tile (x, y) is out on a landing, off the strip and the city's
 * ground, where nothing that fights stands beside an enemy (docs/slice.md,
 * section 3.1, standing off). Never on the deck, in transit or on a world of
 * one map, nor before the plate is laid.
 */
export function standsOff(world: World, x: number, y: number): boolean {
  const on = landingOf(world);
  if (!on) return false;
  const { landing, ox, oy } = on;
  const lx = x + ox;
  const ly = y + oy;
  if (lx < 0 || ly < 0 || lx >= landing.width || ly >= landing.height) return false;
  return outOf(landing)[ly * landing.width + lx] === 1;
}

/**
 * Whether a citizen's blow on laid monster `target` counts, for a citizen at
 * the pockets `at` (see `pocketsAt`): it does nothing from outside the pocket.
 */
export function blowCountsAt(world: World, at: readonly number[], target: Actor): boolean {
  if (target.pack === 0) return true;
  const pack = packOf(world, target);
  return !pack || at.includes(pack.pocket);
}

/** Whether a citizen's blow on laid monster `target` counts: it does nothing from outside the pocket. */
export function blowCounts(world: World, attacker: Actor, target: Actor): boolean {
  if (target.pack === 0 || attacker.kind !== ADVENTURER) return true;
  return blowCountsAt(world, pocketsAt(world, attacker.x, attacker.y), target);
}

/**
 * A citizen struck a laid monster from inside its pocket: the pack goes for
 * it now, whatever its level, unless it is going for a citizen at its pocket
 * already. One it only watches from the edge it gives up for the striker.
 */
export function struckBy(world: World, target: Actor, attacker: Actor): void {
  const pack = packOf(world, target);
  if (!pack || attacker.kind !== ADVENTURER) return;
  if (!pack.struck.includes(attacker.id)) {
    pack.struck.push(attacker.id);
    pack.struck.sort((p, q) => p - q);
  }
  const held = pack.target === 0 ? undefined : gridOf(world).byId.get(pack.target);
  if (!held || !pocketsAt(world, held.x, held.y).includes(pack.pocket)) pack.target = attacker.id;
}

/** Whether a laid monster may stand on (x, y): only in its pocket. */
export function mayStand(world: World, actor: Actor, x: number, y: number): boolean {
  if (actor.pack === 0) return true;
  const pack = packOf(world, actor);
  return pack !== undefined && inPocket(world, pack.pocket, x, y);
}

const at = (landing: Landing, i: number, ox: number, oy: number): Point => ({
  x: (i % landing.width) - ox,
  y: Math.floor(i / landing.width) - oy,
});

/** The Arms of a citizen, as a share takes it. */
const sharerOf = (actor: Actor): Sharer => ({
  arms: armsOf(actor),
  carry: actor.carry,
  place: actor.place,
});

/**
 * Lays the landing's monsters, the tick the legs plant. The ground is the
 * landing's already. Every citizen awake gives a share, and keeps its carry
 * and place for the next landing.
 */
export function layLanding(world: World, events: WorldEvent[]): void {
  const { cycle } = world;
  if (!cycle) return;
  const landing = landingFor(cycle.city, cycle.landing);
  const ox = landing.city.x;
  const oy = landing.city.y;
  const citizens = world.actors.filter((a) => a.kind === ADVENTURER);
  const layout = layPlate(landing, citizens.map(sharerOf));
  citizens.forEach((c, i) => {
    const share = layout.shares[i];
    if (!share) return;
    c.carry = share.carry;
    c.place = share.place;
  });
  const tick = world.tick;
  const pocketOf = (i: number): number => landing.districtAt[i] as number;
  const ownerId = (owner: number): number => (owner < 0 ? 0 : (citizens[owner] as Actor).id);
  const plate: Plate = {
    packs: [],
    dens: landing.dens.map((d, n) => {
      const queue = (layout.inside[n] ?? []).map((p) => ({
        kind: PACK_KINDS.indexOf(p.kind),
        level: p.level,
        pay: p.pay,
        per: p.per,
        owner: ownerId(p.owner),
      }));
      const every = queue.length === 0 ? 0 : Math.floor(DEN_SPAN / queue.length);
      return {
        x: d.x - ox,
        y: d.y - oy,
        pocket: d.district,
        level: d.level,
        queue,
        every,
        next: tick + every,
        owed: 0,
        last: tick,
      };
    }),
    nextPack: 1,
    kills: 0,
    opened: [],
  };
  world.plate = plate;
  const occupied = occupancy(world);
  const near = besideCitizens(world);
  for (const p of layout.standing) {
    const post = at(landing, p.tile, ox, oy);
    const kind = PACK_KINDS.indexOf(p.kind);
    spawnPack(world, occupied, near, {
      kind,
      post,
      pocket: pocketOf(p.tile),
      level: p.level,
      pay: p.pay,
      per: p.per,
      owner: ownerId(p.owner),
      den: p.den,
    });
  }
  events.push({ type: "laid", tick, monsters: monstersOnPlate(world), room: layout.room });
}

/** From legs-plant to the sighting: a den's last turn is due by then. */
export const DEN_SPAN = 3_000;

/** Who stands on each tile, for putting new monsters down: citizens and monsters other than fodder, and fodder. */
interface Occupied {
  readonly solid: Set<number>;
  readonly fodder: Map<number, number>;
}

const key = (x: number, y: number): number => (y + 0x8000) * 0x10000 + (x + 0x8000);

function occupancy(world: World): Occupied {
  const solid = new Set<number>();
  const fodder = new Map<number, number>();
  for (const a of world.actors) {
    const k = key(a.x, a.y);
    if (a.pack > 0 && a.kind === "fodder") fodder.set(k, (fodder.get(k) ?? 0) + 1);
    else solid.add(k);
  }
  return { solid, fodder };
}

/** Whether a monster of `rank` may be put on (x, y) now. */
const roomFor = (occupied: Occupied, rank: Rank, x: number, y: number): boolean => {
  const k = key(x, y);
  if (occupied.solid.has(k)) return false;
  const fodder = occupied.fodder.get(k) ?? 0;
  return rank === "fodder" ? fodder < FODDER_PER_TILE : fodder === 0;
};

/** Up to three fodder share a tile (plan.md, section 2.2). */
export const FODDER_PER_TILE = 3;

/**
 * The set of BRUTE_SLOTS a brute pack on world tile `post` stands in. Laying
 * and the dens put a brute pack only on a post that has one; 0 elsewhere.
 */
function bruteSetAt(world: World, post: Point): number {
  const on = landingOf(world);
  if (!on) return 0;
  const tile = (post.y + on.oy) * on.landing.width + (post.x + on.ox);
  return plateGround(on.landing).brute.get(tile) ?? 0;
}

/**
 * The tile a pack's monster `slot` (0 its leader) stands on round its post;
 * `set` is the post's set of BRUTE_SLOTS, for a brute pack.
 */
function slotOf(kind: PackKind, post: Point, slot: number, set: number): Point {
  if (kind === "brutes") {
    const slots = BRUTE_SLOTS[set] as readonly (readonly [number, number])[];
    const [dx, dy] = slots[slot % slots.length] as readonly [number, number];
    return { x: post.x + dx, y: post.y + dy };
  }
  // A guard stands round the thing it guards; anything else has its leader on the post.
  const ring = kind === "guard" ? slot : slot - 1;
  if (ring < 0) return post;
  const [dx, dy] = AROUND[ring % AROUND.length] as readonly [number, number];
  return { x: post.x + dx, y: post.y + dy };
}

interface NewPack {
  readonly kind: number;
  readonly post: Point;
  readonly pocket: number;
  readonly level: number;
  readonly pay: number;
  readonly per: number;
  readonly owner: number;
  readonly den: number;
}

/** The tiles on or beside a citizen, a king's move away: no monster is put down on them. */
function besideCitizens(world: World): Set<number> {
  const near = new Set<number>();
  for (const a of world.actors) {
    if (a.kind !== ADVENTURER) continue;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) near.add(key(a.x + dx, a.y + dy));
  }
  return near;
}

/**
 * The landing tiles within two of a citizen, counting a diagonal step as
 * one, marked 1: a post on one has a citizen on it, round it or beside those.
 */
function nearCitizens(world: World, on: OnLanding): Uint8Array {
  const { landing, ox, oy } = on;
  const W = landing.width;
  const H = landing.height;
  const marked = new Uint8Array(W * H);
  for (const a of world.actors) {
    if (a.kind !== ADVENTURER) continue;
    const lx = a.x + ox;
    const ly = a.y + oy;
    for (let y = Math.max(0, ly - 2); y <= Math.min(H - 1, ly + 2); y++)
      for (let x = Math.max(0, lx - 2); x <= Math.min(W - 1, lx + 2); x++) marked[y * W + x] = 1;
  }
  return marked;
}

/**
 * Puts a pack's monsters down on its post and gives the pack its id, as a
 * pack laid there at legs-plant and a den's pack coming up there alike: each
 * monster on its own place round the post, or the free tile of the pocket
 * nearest the post. Nothing is put on a tile someone stands on, nor on one
 * in `near`, the tiles on or beside a citizen.
 */
function spawnPack(
  world: World,
  occupied: Occupied,
  near: ReadonlySet<number>,
  made: NewPack,
): void {
  const plate = world.plate as Plate;
  const kind = PACK_KINDS[made.kind] as PackKind;
  const ranks = MEMBERS[kind];
  const id = plate.nextPack++;
  const leader = world.nextActorId;
  const set = kind === "brutes" ? bruteSetAt(world, made.post) : 0;
  ranks.forEach((rank, slot) => {
    let spot: Point | undefined = slotOf(kind, made.post, slot, set);
    if (
      !walkable(world.atlas, spot.x, spot.y) ||
      !inPocket(world, made.pocket, spot.x, spot.y) ||
      near.has(key(spot.x, spot.y)) ||
      !roomFor(occupied, rank, spot.x, spot.y)
    )
      spot = nearFree(world, occupied, made.pocket, made.post, [rank], near)[0];
    // Laying leaves room round every post, and a den's post has nobody
    // within two tiles, so this is never reached; if it were, the monster
    // would not be put down on top of someone.
    if (!spot) return;
    const k = key(spot.x, spot.y);
    if (rank === "fodder") occupied.fodder.set(k, (occupied.fodder.get(k) ?? 0) + 1);
    else occupied.solid.add(k);
    addMonster(world, rank, made.level, id, spot.x, spot.y);
  });
  plate.packs.push({
    id,
    kind: made.kind,
    x: made.post.x,
    y: made.post.y,
    pocket: made.pocket,
    level: made.level,
    pay: made.pay,
    per: made.per,
    owner: made.owner,
    den: made.den,
    leader,
    target: 0,
    struck: [],
  });
}

/**
 * The tiles of `pocket` nearest `from` by the walk that have room for each
 * rank in turn, leaving out the tiles in `avoid`.
 */
function nearFree(
  world: World,
  occupied: Occupied,
  pocket: number,
  from: Point,
  ranks: readonly Rank[],
  avoid: ReadonlySet<number>,
): Point[] {
  const { atlas } = world;
  const found: Point[] = [];
  const taken = new Map<number, number>();
  const seen = new Set<number>([key(from.x, from.y)]);
  const queue: Point[] = [from];
  let r = 0;
  for (let head = 0; head < queue.length && r < ranks.length; head++) {
    const here = queue[head] as Point;
    const k = key(here.x, here.y);
    // Fill each tile as far as it takes, before the next.
    for (;;) {
      const rank = ranks[r] as Rank | undefined;
      if (!rank) break;
      const extra = taken.get(k) ?? 0;
      const fodder = (occupied.fodder.get(k) ?? 0) + extra;
      const solid = occupied.solid.has(k) || (extra > 0 && ranks[r - 1] !== "fodder");
      const fits =
        walkable(atlas, here.x, here.y) &&
        !solid &&
        !avoid.has(k) &&
        (rank === "fodder" ? fodder < FODDER_PER_TILE : fodder === 0 && extra === 0);
      if (!fits) break;
      found.push(here);
      taken.set(k, extra + 1);
      r++;
      if (rank !== "fodder") break;
    }
    for (const [dx, dy] of NEIGHBOURS) {
      const x = here.x + dx;
      const y = here.y + dy;
      const n = key(x, y);
      if (seen.has(n) || !linked(atlas, here.x, here.y, x, y) || !inPocket(world, pocket, x, y))
        continue;
      seen.add(n);
      queue.push({ x, y });
    }
  }
  return found;
}

/** Monsters on the plate now: every monster in the world. */
export const monstersOnPlate = (world: World): number =>
  world.actors.reduce((n, a) => n + (a.kind === ADVENTURER ? 0 : 1), 0);

/**
 * The plate's part of a tick, before blows land: packs with no monster left
 * are gone and free their posts, dens with a turn let a pack out, and every
 * standing pack looks for someone to go for.
 */
export function runPlate(world: World, events: WorldEvent[]): void {
  const { plate, cycle } = world;
  if (!plate || !cycle) return;
  const members = membersOf(world);
  plate.packs = plate.packs.filter((p) => (members.get(p.id)?.length ?? 0) > 0);
  if (world.tick < cycle.start + MARCH) runDens(world, events);
  lookOut(world, membersOf(world));
}

/** Each pack's monsters, in id order. */
function membersOf(world: World): Map<number, Actor[]> {
  const members = new Map<number, Actor[]>();
  for (const a of world.actors) {
    if (a.pack === 0) continue;
    const list = members.get(a.pack);
    if (list) list.push(a);
    else members.set(a.pack, [a]);
  }
  return members;
}

/** A post of the landing, in world tiles, with its landing tile, its key, its pocket and its ground level. */
interface Post extends Point {
  readonly tile: number;
  readonly key: number;
  readonly pocket: number;
  readonly ground: number;
}
const postLists = new WeakMap<Landing, readonly Post[]>();

/** The landing's posts, in tile order, worked out once per landing. */
function postsOf(on: OnLanding): readonly Post[] {
  const { landing, ox, oy } = on;
  let posts = postLists.get(landing);
  if (!posts) {
    const ground = plateGround(landing);
    posts = ground.posts.map((t) => {
      const p = at(landing, t, ox, oy);
      return {
        ...p,
        tile: t,
        key: key(p.x, p.y),
        pocket: landing.districtAt[t] as number,
        ground: ground.level[t] as number,
      };
    });
    postLists.set(landing, posts);
  }
  return posts;
}

/**
 * The dens' part of a tick (docs/slice.md, section 1, dens). A den whose
 * clock comes owes one more turn, never more than the packs inside. Then the
 * dens that owe one go in turn, the one whose last pack came out longest ago
 * first, then the lower den number, the plate counted again after each. Each
 * lets its next pack out if the plate holds fewer than its gate (`gateOfWorld`)
 * and a post in the pack's reach is free; otherwise the turn stays owed. A
 * pack let out comes up on its post on this tick and holds it, so the next
 * den finds it held. The post is the free one with the shortest walk from
 * the den's mouth among those with no citizen out within SIGHT of any tile
 * the pack will stand on; when none is clear, the one farthest from the
 * citizens.
 */
function runDens(world: World, events: WorldEvent[]): void {
  const plate = world.plate as Plate;
  const { tick } = world;
  const due = new Set<number>();
  plate.dens.forEach((den, n) => {
    if (den.queue.length === 0 || den.every === 0 || den.next > tick) return;
    den.next += den.every;
    if (den.owed < den.queue.length) den.owed++;
    due.add(n);
  });
  const owing = plate.dens
    .map((den, n) => ({ den, n }))
    .filter(({ den }) => den.owed > 0 && den.queue.length > 0);
  if (owing.length === 0) return;
  owing.sort((p, q) => p.den.last - q.den.last || p.n - q.n);
  const on = landingOf(world) as OnLanding;
  const gate = gateOfWorld(world);
  const posts = postsOf(on);
  const held = new Set(plate.packs.map((p) => key(p.x, p.y)));
  // The posts packs stand on, and those brute packs stand on, for BRUTE_GAP.
  const onPosts: Point[] = [];
  const brutesOn: Point[] = [];
  for (const p of plate.packs) {
    const kind = PACK_KINDS[p.kind] as PackKind;
    if (!onPost({ kind })) continue;
    onPosts.push(p);
    if (kind === "brutes") brutesOn.push(p);
  }
  const within = (list: readonly Point[], p: Point, gap: number): boolean =>
    list.some((q) => Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) <= gap);
  let out: readonly Point[] | undefined;
  // Worked out once a tick, when first needed: citizens do not move while
  // the dens take their turns.
  let crowded: Uint8Array | undefined;
  let walk: readonly number[] | undefined;
  let occupied: Occupied | undefined;
  let near: Set<number> | undefined;
  let monsters = monstersOnPlate(world);
  for (const { den, n } of owing) {
    const counted = monsters;
    let why: "" | "cap" | "post" = "";
    if (monsters >= gate) why = "cap";
    else {
      const next = den.queue[0] as Queued;
      // The reach: the posts of any pocket whose ground is within NEAR of
      // the pack, none of whose nine tiles the black holds. A post
      // is free while no pack holds it and nobody stands on it, round it,
      // or beside those; for a brute pack, while it has a set of slots
      // (BRUTE_SLOTS) with room for a brute on each and none on or beside a
      // citizen, and no pack stands on a post within BRUTE_GAP of it; and
      // for any pack while no brute pack does.
      crowded ??= nearCitizens(world, on);
      const taken = crowded;
      const brutes = PACK_KINDS[next.kind] === "brutes";
      const ground = plateGround(on.landing);
      if (brutes) {
        occupied ??= occupancy(world);
        near ??= besideCitizens(world);
      }
      const slotsFree = (p: Post): boolean => {
        const set = ground.brute.get(p.tile);
        if (set === undefined) return false;
        return (BRUTE_SLOTS[set] as readonly (readonly [number, number])[]).every(
          ([dx, dy]) =>
            !(near as Set<number>).has(key(p.x + dx, p.y + dy)) &&
            roomFor(occupied as Occupied, "brute", p.x + dx, p.y + dy),
        );
      };
      const free = posts.filter(
        (p) =>
          Math.abs(p.ground - next.level) <= NEAR &&
          taken[p.tile] === 0 &&
          !held.has(p.key) &&
          !blackNear(world, p.x, p.y) &&
          !within(brutes ? onPosts : brutesOn, p, BRUTE_GAP) &&
          (!brutes || slotsFree(p)),
      );
      if (free.length === 0) why = "post";
      else {
        // A pack stands within a tile of its post, a brute pack within two.
        // That holds while its places are free, which they are for a brute
        // pack (slotsFree); a pack whose place is taken stands on the free
        // tile nearest the post (spawnPack), which can be farther out.
        out ??= citizensOut(world);
        const reach = SIGHT + (brutes ? 2 : 1);
        const clear = free.filter((p) => !within(out as Point[], p, reach));
        let post: Post;
        if (clear.length > 0) post = nearest(mouthWalk(on, n), clear);
        else {
          walk ??= walkFromCitizens(world, on);
          post = farthest(walk, free);
        }
        occupied ??= occupancy(world);
        near ??= besideCitizens(world);
        const before = world.actors.length;
        spawnPack(world, occupied, near, {
          kind: next.kind,
          post: { x: post.x, y: post.y },
          pocket: post.pocket,
          level: next.level,
          pay: next.pay,
          per: next.per,
          owner: next.owner,
          den: n,
        });
        monsters += world.actors.length - before;
        held.add(post.key);
        onPosts.push(post);
        if (brutes) brutesOn.push(post);
        den.queue.shift();
        den.owed--;
        den.last = tick;
      }
    }
    if (why === "" || due.has(n))
      events.push({
        type: "den",
        tick,
        den: n,
        monsters: counted,
        due: due.has(n),
        out: why === "",
        why,
        owed: den.owed,
      });
  }
}

/** The room of the landing the world stands on. */
export function roomOfWorld(world: World): number {
  const on = landingOf(world);
  return on ? roomOf(on.landing) : 0;
}

/** The plate holds this many at most. */
export const capOf = (_world: World): number => CAP;

/**
 * The dens' gate on the landing the world stands on: its room and 50, two
 * more for each citizen awake past 15, and 650 at most. The citizens awake
 * are every citizen in the world, the set laying took shares from.
 */
export const gateOfWorld = (world: World): number =>
  gateOf(
    roomOfWorld(world),
    world.actors.reduce((n, a) => n + (a.kind === ADVENTURER ? 1 : 0), 0),
  );

/** The citizens out on the plate: on open ground, not aboard and not mending. */
function citizensOut(world: World): Point[] {
  const on = landingOf(world) as OnLanding;
  const { landing, ox, oy } = on;
  const ground = plateGround(landing);
  const W = landing.width;
  const found: Point[] = [];
  for (const a of world.actors) {
    if (a.kind !== ADVENTURER || mending(a)) continue;
    const terrain = terrainOf(world.atlas, a.x, a.y);
    if (terrain === undefined || ABOARD.has(terrain)) continue;
    if (ground.open[(a.y + oy) * W + (a.x + ox)]) found.push(a);
  }
  return found;
}

/**
 * Steps from each landing tile to the nearest citizen out on the plate;
 * while nobody is out, to the ramp.
 */
function walkFromCitizens(world: World, on: OnLanding): readonly number[] {
  const { landing, ox, oy } = on;
  const ground = plateGround(landing);
  const W = landing.width;
  const starts = citizensOut(world).map((a) => (a.y + oy) * W + (a.x + ox));
  return starts.length === 0 ? ground.walk : walkFrom(W, landing.height, ground.open, starts);
}

const mouthWalks = new WeakMap<Landing, (readonly number[])[]>();

/**
 * Steps from den `n`'s mouth to each landing tile over open ground, the yard
 * left out: a den's pack goes down into the den and comes up in a pocket.
 */
function mouthWalk(on: OnLanding, n: number): readonly number[] {
  const { landing } = on;
  let walks = mouthWalks.get(landing);
  if (!walks) {
    walks = [];
    mouthWalks.set(landing, walks);
  }
  let walk = walks[n];
  if (!walk) {
    const den = landing.dens[n] as Landing["dens"][number];
    const open = plateGround(landing).open.map((o, i) => o && landing.districtAt[i] !== 0);
    walk = walkFrom(landing.width, landing.height, open, [den.y * landing.width + den.x]);
    walks[n] = walk;
  }
  return walk;
}

/** Of `posts`, in tile order, the one with the longest `walk`, then the lower tile. */
function farthest(walk: readonly number[], posts: readonly Post[]): Post {
  let best = posts[0] as Post;
  for (const p of posts) if ((walk[p.tile] as number) > (walk[best.tile] as number)) best = p;
  return best;
}

/** Of `posts`, in tile order, the one with the shortest `walk`, then the lower tile; one it cannot reach last. */
function nearest(walk: readonly number[], posts: readonly Post[]): Post {
  const steps = (p: Post): number => {
    const s = walk[p.tile] as number;
    return s < 0 ? Number.MAX_SAFE_INTEGER : s;
  };
  let best = posts[0] as Post;
  for (const p of posts) if (steps(p) < steps(best)) best = p;
  return best;
}

/** Whether a pack goes for `citizen`: one under 10 levels over it, or one that struck it. */
const goesFor = (pack: PackState, citizen: Actor): boolean =>
  armsOf(citizen) < pack.level + LEAVE_ALONE || pack.struck.includes(citizen.id);

/** A pack keeps watch on a citizen out of its pocket while it is this many tiles from any of it. */
export const KEEP = SIGHT;

/** Whether citizen `c`, out of a pack's pocket, is on the ground within KEEP tiles of one of `mine`. */
function watching(world: World, mine: readonly Actor[], c: Actor): boolean {
  const terrain = terrainOf(world.atlas, c.x, c.y);
  if (terrain === undefined || ABOARD.has(terrain)) return false;
  return mine.some((m) => Math.max(Math.abs(m.x - c.x), Math.abs(m.y - c.y)) <= KEEP);
}

/**
 * Every pack going for a citizen keeps on while the citizen is standing and
 * either at its pocket (see `pocketsAt`) or on the ground within KEEP tiles
 * of any of its monsters; otherwise it breaks off. Taking at SIGHT inside the
 * pocket and letting go only past KEEP outside it means a citizen stepping
 * over the pocket's edge and back does not wake and rest the pack each step.
 * Every pack standing, or only watching a citizen out of its pocket, goes for
 * the nearest citizen at its pocket within SIGHT tiles of any of its monsters
 * that it goes for, then the lower id.
 */
function lookOut(world: World, members: Map<number, Actor[]>): void {
  const plate = world.plate as Plate;
  const byId = new Map<number, Actor>();
  // A citizen is in a pack's reach at its pocket (see `pocketsAt`): the
  // citizens standing, by the pockets they are at.
  const at = new Map<number, number[]>();
  const outAt = new Map<number, Actor[]>();
  for (const a of world.actors) {
    if (a.kind !== ADVENTURER) continue;
    byId.set(a.id, a);
    if (a.hp <= 0 || mending(a)) continue;
    const pockets = pocketsAt(world, a.x, a.y);
    at.set(a.id, pockets);
    for (const p of new Set(pockets)) {
      const list = outAt.get(p);
      if (list) list.push(a);
      else outAt.set(p, [a]);
    }
  }
  const inIt = (pack: PackState, c: Actor): boolean => {
    let pockets = at.get(c.id);
    if (!pockets) {
      pockets = pocketsAt(world, c.x, c.y);
      at.set(c.id, pockets);
    }
    return pockets.includes(pack.pocket);
  };
  for (const pack of plate.packs) {
    const mine = members.get(pack.id) ?? [];
    if (pack.target !== 0) {
      const c = byId.get(pack.target);
      const stands = c !== undefined && c.hp > 0 && !mending(c) && goesFor(pack, c);
      if (stands && inIt(pack, c)) continue;
      // Watched from the edge: kept only until a citizen at the pocket is there to go for.
      if (!stands || !watching(world, mine, c)) pack.target = 0;
    }
    let best: Actor | undefined;
    let bestSteps = SIGHT + 1;
    for (const c of outAt.get(pack.pocket) ?? []) {
      if (!goesFor(pack, c)) continue;
      for (const m of mine) {
        const steps = Math.max(Math.abs(m.x - c.x), Math.abs(m.y - c.y));
        if (steps < bestSteps || (steps === bestSteps && best && c.id < best.id)) {
          best = c;
          bestSteps = steps;
        }
      }
    }
    if (best) pack.target = best.id;
  }
}

/**
 * The tiles a laid monster closes on `target` from: in a straight line along
 * the grid from it, one per grid line, the tile beside the target where
 * neither of them is out on the landing (standsOff), else two out over a
 * walkable tile. `outOn` gives how far out on a line. Chosen per line, not
 * from the target's tile alone: a citizen on the strip's outer tile has its
 * tile beside it on the strip on some lines and out on the landing on
 * others, and on those only two out will do.
 */
export function closesOn(
  world: World,
  target: Point,
): { outOn: (dx: number, dy: number) => number; closes: (x: number, y: number) => boolean } {
  const near = !standsOff(world, target.x, target.y);
  const outOn = (dx: number, dy: number): number =>
    near && !standsOff(world, target.x + dx, target.y + dy) ? 1 : 2;
  const closes = (x: number, y: number): boolean => {
    const ex = x - target.x;
    const ey = y - target.y;
    if (ex !== 0 && ey !== 0) return false;
    const steps = Math.abs(ex) + Math.abs(ey);
    if (steps !== 1 && steps !== 2) return false;
    const dx = Math.sign(ex);
    const dy = Math.sign(ey);
    if (steps !== outOn(dx, dy)) return false;
    return steps === 1 || walkable(world.atlas, target.x + dx, target.y + dy);
  };
  return { outOn, closes };
}

/**
 * A laid monster's decision, when it has nothing left to do: strike the
 * citizen its pack goes for if it is in reach, else close on it over the
 * pocket; with nobody to go for, back to its place round the post. While its
 * pack only watches a citizen out of the pocket, it walks back to its place a
 * step at a time and looks again after each, so it is out of the pocket's
 * gates and turns round as soon as the citizen steps back in.
 */
export function packThink(world: World, actor: Actor, events: WorldEvent[]): void {
  // Put beside a citizen out on the landing, it steps back before anything else.
  const back = wayOff(world, actor);
  if (back.length > 0) {
    setPath(world, actor, back);
    return;
  }
  if (actor.wait > 0) {
    actor.wait--;
    return;
  }
  const pack = packOf(world, actor);
  if (!pack) {
    actor.wait = POSTED_TICKS;
    return;
  }
  const grid = gridOf(world);
  const target = pack.target === 0 ? undefined : grid.byId.get(pack.target);
  if (target) {
    const dx = target.x - actor.x;
    const dy = target.y - actor.y;
    const reach = reachOf(world, actor);
    if ((dx === 0 || dy === 0) && Math.abs(dx) + Math.abs(dy) <= reach && (dx !== 0 || dy !== 0)) {
      if (attackAt(world, actor, target.x, target.y, events)) return;
    }
    // At its pocket it is closed on. Out of it no tile of the pocket is in reach of it, so it is watched.
    if (pocketsAt(world, target.x, target.y).includes(pack.pocket)) {
      // The search can end only on one of the four tiles `closesOn` takes;
      // with none there is no way, and the search would cover the pocket.
      const { outOn, closes } = closesOn(world, target);
      const open = NEIGHBOURS.some(([dx, dy]) => {
        const out = outOn(dx, dy);
        const x = target.x + dx * out;
        const y = target.y + dy * out;
        return (
          closes(x, y) &&
          inPocket(world, pack.pocket, x, y) &&
          !blockerAt(world, x, y, actor) &&
          !tooClose(world, actor, x, y)
        );
      });
      const way = !open ? [] : pocketWay(world, actor, pack, closes, undefined, target);
      if (way.length > 0) setPath(world, actor, way.slice(0, 1));
      else actor.wait = 2;
      return;
    }
  }
  const rest = target ? 2 : POSTED_TICKS;
  const kind = PACK_KINDS[pack.kind] as PackKind;
  const post = { x: pack.x, y: pack.y };
  const set = kind === "brutes" ? bruteSetAt(world, post) : 0;
  let spot = slotOf(kind, post, actor.id - pack.leader, set);
  if (!walkable(world.atlas, spot.x, spot.y) || !inPocket(world, pack.pocket, spot.x, spot.y))
    spot = { x: pack.x, y: pack.y };
  if (actor.x === spot.x && actor.y === spot.y) {
    actor.wait = rest;
    return;
  }
  const way = pocketWay(world, actor, pack, (x, y) => x === spot.x && y === spot.y, spot);
  if (way.length > 0) setPath(world, actor, target ? way.slice(0, 1) : way);
  else actor.wait = rest;
}

/**
 * The shortest walk from `actor` over its pack's pocket to a tile `goal`
 * accepts, round anyone in its way and over no tile beside a citizen where
 * it stands off (`tooClose`); `through` may be stepped onto even if someone
 * stands there, as the end of a walk back to its place. [] if there is none.
 * `target` is the citizen `goal` closes on (`closesOn`), when it does.
 *
 * Packs that cannot reach the citizen they go for ask this of the whole
 * pocket every few ticks, each of their monsters in turn, so it is written
 * for speed. Tiles go by number, `linked` as `stepTile`, and `inPocket`,
 * `standsOff`, `blockerAt` and `besideEnemy` are worked out from the
 * landing and the grid's tally fetched once; the scratch arrays are reused
 * from call to call (`searchScratch`). A closing search that finds no way
 * leaves its tiles marked for its packmates (`Miss`). With all that it
 * returns the walk a plain breadth-first search over those tests returns.
 */
export function pocketWay(
  world: World,
  actor: Actor,
  pack: PackState,
  goal: (x: number, y: number) => boolean,
  through?: Point,
  target?: Actor,
): Point[] {
  const { atlas } = world;
  const on = landingOf(world);
  const start = tileAt(atlas, actor.x, actor.y);
  // Off a landing no tile is in the pocket.
  if (!on || start < 0) return [];
  const { landing, ox, oy } = on;
  const { a, b } = on.pockets;
  const out = outOf(landing);
  const LW = landing.width;
  const LH = landing.height;
  const { pocket } = pack;
  const grid = gridOf(world);
  const { standing, monsters } = tallyOf(grid);
  const GL = grid.left;
  const GT = grid.top;
  const GR = grid.left + grid.width - 1;
  const GB = grid.top + grid.height - 1;
  const citizen = actor.kind === ADVENTURER;
  const W = atlas.width;
  const left = atlas.left;
  const top = atlas.top;
  const endTile = through === undefined ? -1 : tileAt(atlas, through.x, through.y);
  // besideEnemy, off the tally fetched above.
  const enemyBeside = (x: number, y: number): boolean => {
    const right = Math.min(GR, x + 1);
    const bottom = Math.min(GB, y + 1);
    for (let ty = Math.max(GT, y - 1); ty <= bottom; ty++)
      for (let tx = Math.max(GL, x - 1); tx <= right; tx++) {
        const tile = tileOf(grid, tx, ty);
        const m = monsters[tile] as number;
        if ((citizen ? m : (standing[tile] as number) - m) > 0) return true;
      }
    return false;
  };
  /** Whether the search may step onto tile `t`: inPocket, blockerAt and tooClose. */
  const enters = (t: number): boolean => {
    const tx = t % W;
    const x = tx + left;
    const y = (t - tx) / W + top;
    const lx = x + ox;
    const ly = y + oy;
    if (lx < 0 || ly < 0 || lx >= LW || ly >= LH) return false;
    const li = ly * LW + lx;
    if (a[li] !== pocket && b[li] !== pocket) return false;
    // blockerAt, asked only of a tile the tally has someone standing on.
    if (t !== endTile) {
      const inBox = x >= GL && y >= GT && x <= GR && y <= GB;
      const empty = inBox && (standing[tileOf(grid, x, y)] as number) === 0;
      if (!empty && blockerAt(world, x, y, actor)) return false;
    }
    // tooClose: out on the landing (standsOff) with an enemy on the tile or beside it.
    return !(out[li] === 1 && enemyBeside(x, y));
  };
  const goalAt = (t: number): boolean => {
    const tx = t % W;
    return goal(tx + left, (t - tx) / W + top);
  };

  // A packmate's search for the same target that found no way, with nobody
  // moved since: its tiles are taken as seen, so they are not walked again.
  const side = citizen ? 2 : laidFodder(actor) ? 1 : 0;
  let missed: Map<number, Miss> | undefined;
  let miss: Miss | undefined;
  if (target !== undefined && through === undefined) {
    missed = misses.get(grid);
    if (!missed) {
      missed = new Map();
      misses.set(grid, missed);
    }
    const last = missed.get(pack.id);
    if (
      last !== undefined &&
      last.moves === grid.moves &&
      last.epoch === scratch.epoch &&
      last.target === target.id &&
      last.x === target.x &&
      last.y === target.y &&
      last.side === side &&
      last.starts.every((s) => s === start || !enters(s) || !goalAt(s))
    )
      miss = last;
  }
  const mark = miss ? miss.mark : searchScratch(W * atlas.height);
  const { seen, from, queue } = scratch;
  seen[start] = mark;
  queue[0] = start;
  let tail = 1;
  for (let head = 0; head < tail; head++) {
    const here = queue[head] as number;
    if (head > 0 && goalAt(here)) {
      // Its tiles are no longer all ones that end no search.
      if (miss) missed?.delete(pack.id);
      const path: Point[] = [];
      for (let t = here; t !== start; t = from[t] as number) {
        const cx = t % W;
        path.push({ x: cx + left, y: (t - cx) / W + top });
      }
      return path.reverse();
    }
    for (let d = 0; d < 4; d++) {
      const t = stepTile(atlas, here, d);
      if (t < 0 || seen[t] === mark || !enters(t)) continue;
      seen[t] = mark;
      from[t] = here;
      queue[tail++] = t;
    }
  }
  if (miss) miss.starts.push(start);
  else if (missed && target)
    missed.set(pack.id, {
      moves: grid.moves,
      epoch: scratch.epoch,
      mark,
      target: target.id,
      x: target.x,
      y: target.y,
      side,
      starts: [start],
    });
  return [];
}

/**
 * The tiles a pack's closing searches for one target walked and found no
 * way from, in a grid nobody has moved in since: those holding `mark` in
 * the scratch's `seen`, and `starts`, the tiles each search started from.
 *
 * A packmate's search for the same target takes them as seen, and returns
 * the walk it would have found without them. What `pocketWay` lets a
 * monster step onto depends on where everyone stands, and on the monster
 * only through whether it is fodder (`side`), except on the tiles the
 * monsters themselves stand on. Every marked tile was let in, found to be no
 * goal, and had every tile beside it it could step onto marked too; so from
 * a marked tile the only tiles to be reached are marked ones, and the starts
 * of earlier searches, which were never asked whether they are goals. A
 * search may take the marks only while no start it could step onto is a
 * goal; then no way to a goal passes a marked tile, and the tiles it does
 * walk come in the order they would have. A tile a later search marks
 * again no longer holds the mark and is walked as usual, which changes
 * nothing either. A search that took the marks and finds a way drops its
 * pack's miss; one that did not take them leaves it as it is.
 *
 * Derived state: kept per held grid, so it lasts at most one tick, and
 * neither saved nor hashed. A world resumed from a snapshot finds the same
 * walks without it.
 */
interface Miss {
  readonly moves: number;
  readonly epoch: number;
  readonly mark: number;
  readonly target: number;
  readonly x: number;
  readonly y: number;
  readonly side: number;
  readonly starts: number[];
}
const misses = new WeakMap<Grid, Map<number, Miss>>();

/**
 * `pocketWay`'s scratch: tile marks, parents and its queue, reused while
 * the map is no bigger. `epoch` counts the times `seen` was started afresh,
 * which ends every `Miss` made before.
 */
const scratch = {
  seen: new Int32Array(0),
  from: new Int32Array(0),
  queue: new Int32Array(0),
  mark: 0,
  epoch: 0,
};

/**
 * A mark for a search over `tiles` tiles that no tile of `seen` holds yet:
 * a tile is seen in the search when it holds the mark. Nothing in the
 * scratch arrays is read before the search writes it, but for a `Miss`.
 */
function searchScratch(tiles: number): number {
  if (scratch.seen.length < tiles) {
    scratch.seen = new Int32Array(tiles);
    scratch.from = new Int32Array(tiles);
    scratch.queue = new Int32Array(tiles);
    scratch.mark = 0;
    scratch.epoch++;
  }
  if (scratch.mark >= 0x7fffffff) {
    scratch.seen.fill(0);
    scratch.mark = 0;
    scratch.epoch++;
  }
  return ++scratch.mark;
}

/** What `pack_distance` and `den_distance` read when there is none. */
export const NO_PACK = 9999;

/** The range of levels `pack_distance(n)` looks for: from Arms plus n to Arms plus `over`. */
function levelRange(world: World, actor: Actor, n: number): [number, number] {
  const arms = armsOf(actor);
  const program = world.programs[actor.program];
  const index = program ? program.params.findIndex((p) => p.name === "over") : -1;
  const over = index < 0 ? 0 : (actor.params[index] as number);
  const from = Math.max(-9, Math.min(30, n));
  return [arms + from, arms + over];
}

/**
 * The laid monster nearest `from` (the actor itself unless given) in a
 * straight grid line whose level `pack_distance(n)` takes, with the lower id
 * first if several are as near, or undefined. `flag_pack_*` give the flag.
 */
export function packNear(
  world: World,
  actor: Actor,
  n: number,
  from: Point = actor,
): Actor | undefined {
  if (!world.plate) return undefined;
  const [low, high] = levelRange(world, actor, n);
  let best: Actor | undefined;
  let bestSteps = 0;
  for (const a of gridOf(world).actors) {
    if (a.pack === 0 || a.hp <= 0 || a.level < low || a.level > high) continue;
    const steps = Math.abs(a.x - from.x) + Math.abs(a.y - from.y);
    if (!best || steps < bestSteps) {
      best = a;
      bestSteps = steps;
    }
  }
  return best;
}

/** The mouth of the nearest den with packs still inside whose level `den_distance(n)` takes, then the lower den. */
export function denNear(world: World, actor: Actor, n: number): Point | undefined {
  if (!world.plate) return undefined;
  const [low, high] = levelRange(world, actor, n);
  let best: Point | undefined;
  let bestSteps = 0;
  for (const den of world.plate.dens) {
    if (den.queue.length === 0 || den.level < low || den.level > high) continue;
    const steps = Math.abs(den.x - actor.x) + Math.abs(den.y - actor.y);
    if (!best || steps < bestSteps) {
      best = den;
      bestSteps = steps;
    }
  }
  return best;
}

/** One thing the plate letters on the ground: its text and the landing tile it stands at. */
export interface Letter extends Point {
  readonly text: string;
}

/**
 * What the plate letters (docs/slice.md, section 1): each den's mouth as
 * `den B 28`, and each pocket's level once, at its gate on the city's side:
 * the middle of its passage to the district one passage nearer the city.
 * Landing tiles.
 */
export function plateLetters(landing: Landing): Letter[] {
  const letters: Letter[] = landing.dens.map((d) => ({
    x: d.x,
    y: d.y,
    text: `den ${d.letter} ${d.level}`,
  }));
  const { districts, passages } = landing;
  for (const d of districts) {
    if (d.id === 0) continue;
    let gate: Point | undefined;
    for (const p of d.passages) {
      const passage = passages[p];
      if (!passage) continue;
      const other = passage.a === d.id ? passage.b : passage.a;
      if ((districts[other] as { steps: number }).steps === d.steps - 1) {
        gate = passage;
        break;
      }
    }
    if (gate) letters.push({ x: gate.x, y: gate.y, text: `${d.level}` });
  }
  return letters;
}

/** The plate as numbers, for the world's hash. */
export const plateInts = (plate: Plate): number[] => [
  plate.nextPack,
  plate.kills,
  ...(plate.opened.length ? [-1, plate.opened.length, ...plate.opened] : []),
  plate.packs.length,
  ...plate.packs.flatMap((p) => [
    p.id,
    p.kind,
    p.x,
    p.y,
    p.pocket,
    p.level,
    p.pay,
    p.per,
    p.owner,
    p.den,
    p.leader,
    p.target,
    p.struck.length,
    ...p.struck,
  ]),
  plate.dens.length,
  ...plate.dens.flatMap((d) => [
    d.x,
    d.y,
    d.pocket,
    d.level,
    d.every,
    d.owed,
    ...halvesOf(d.next),
    ...halvesOf(d.last),
    d.queue.length,
    ...d.queue.flatMap((q) => [q.kind, q.level, q.pay, q.per, q.owner]),
  ]),
];

const halvesOf = (n: number): number[] => [
  n % 0x1_0000_0000,
  (n - (n % 0x1_0000_0000)) / 0x1_0000_0000,
];

const tickLike = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 0;

/** A pay a pack could have: positive, and no more than PAY_CAP times. */
const payFits = (pay: unknown, per: unknown): boolean =>
  isInt32(pay) && isInt32(per) && pay >= 1 && per >= 1 && pay <= PAY_CAP * per;

/** The tiles a pack of each kind may hold as its post, landing tiles, worked out once per landing. */
interface PostTiles {
  /** The posts packs stand on. */
  readonly posts: ReadonlySet<number>;
  /** The chests, shrines and wrecks guards stand beside. */
  readonly guarded: ReadonlySet<number>;
}
const postTiles = new WeakMap<Landing, PostTiles>();

function postTilesOf(landing: Landing): PostTiles {
  let known = postTiles.get(landing);
  if (!known) {
    const W = landing.width;
    known = {
      posts: new Set(plateGround(landing).posts),
      guarded: new Set(
        [...landing.caches, ...landing.shrines, ...landing.wrecks].map((g) => g.y * W + g.x),
      ),
    };
    postTiles.set(landing, known);
  }
  return known;
}

/**
 * Whether a saved pack's post is one it could hold, with the pocket and den
 * that go with it: an elite at its den's mouth, a guard beside a chest,
 * shrine or wreck, and anything else on one of the landing's posts, in the
 * post's pocket, a brute pack on one with room for its brutes; a pack out of a den within NEAR levels of the den and of
 * its post's ground.
 */
function postFits(landing: Landing, p: PackState): boolean {
  const W = landing.width;
  const tile = (p.y + landing.city.y) * W + (p.x + landing.city.x);
  const kind = PACK_KINDS[p.kind] as PackKind;
  const den = p.den < 0 ? undefined : landing.dens[p.den];
  if (kind === "elite")
    return (
      !!den && den.y * W + den.x === tile && p.pocket === den.district && p.level === den.elite
    );
  if (p.pocket !== landing.districtAt[tile]) return false;
  if (kind === "guard") return p.den === -1 && postTilesOf(landing).guarded.has(tile);
  if (!postTilesOf(landing).posts.has(tile)) return false;
  if (kind === "brutes" && !plateGround(landing).brute.has(tile)) return false;
  const ground = plateGround(landing).level[tile] as number;
  return !den || (Math.abs(p.level - den.level) <= NEAR && Math.abs(p.level - ground) <= NEAR);
}

/**
 * Whether a read plate fits the actors read with it: each laid monster at its
 * pack's level, of one of its kind's ranks, with an id among those that
 * follow its leader's; and no pack going for, or struck by, a monster.
 */
export function plateFits(plate: Plate, actors: readonly Actor[]): boolean {
  const monsters = new Set<number>();
  for (const a of actors) {
    if (a.kind !== ADVENTURER) monsters.add(a.id);
    if (a.pack === 0) continue;
    const pack = findPack(plate, a.pack);
    if (!pack || a.level !== pack.level) return false;
    const ranks = MEMBERS[PACK_KINDS[pack.kind] as PackKind];
    if (!ranks.includes(a.kind as Rank)) return false;
    if (a.id < pack.leader || a.id >= pack.leader + ranks.length) return false;
  }
  return plate.packs.every(
    (p) => !monsters.has(p.target) && !p.struck.some((s) => monsters.has(s)),
  );
}

/** Ticks between a den's turns at least: one with DEN_PACKS inside. */
const FASTEST_DEN = Math.floor(DEN_SPAN / DEN_PACKS);

/**
 * The most a den on a clock of `every` can owe with `inside` packs left after
 * `turns` turns. Its clock is DEN_SPAN over what it held at legs-plant, so it
 * held at least floor(DEN_SPAN / (every + 1)) + 1 then, and each pack let out
 * since took one of the turns.
 */
export function owedAtMost(every: number, turns: number, inside: number): number {
  const atPlant = Math.floor(DEN_SPAN / (every + 1)) + 1;
  return turns - Math.max(0, atPlant - inside);
}

/**
 * A saved plate read back for a world on the landing `landing` at `tick`,
 * laid at `plant`, or null if it is not one a world could hold.
 * `nextActorId` bounds the ids it names.
 */
export function readPlate(
  raw: unknown,
  landing: Landing,
  nextActorId: number,
  tick: number,
  plant: number,
): Plate | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const { packs, dens, nextPack, kills, opened } = raw as Record<string, unknown>;
  if (!Array.isArray(opened) || opened.length > landing.caches.length) return null;
  for (const n of opened) if (!isInt32(n) || n < 0 || n >= landing.caches.length) return null;
  if (new Set(opened).size !== opened.length) return null;
  if (!isInt32(nextPack) || nextPack < 1) return null;
  // Every monster killed had an id of its own, so the count stays under the next one.
  if (!isInt32(kills) || kills < 0 || kills >= nextActorId) return null;
  if (!Array.isArray(packs) || !Array.isArray(dens) || dens.length !== landing.dens.length)
    return null;
  const ox = landing.city.x;
  const oy = landing.city.y;
  const level = (n: unknown): n is number => isInt32(n) && n >= 1 && n <= 99;
  const id = (n: unknown): n is number => isInt32(n) && n >= 0 && n < nextActorId;
  const plate: Plate = { packs: [], dens: [], nextPack, kills, opened: [...opened] };
  const held = new Set<number>();
  let lastId = 0;
  for (const item of packs as unknown[]) {
    if (typeof item !== "object" || item === null) return null;
    const p = item as Record<string, unknown>;
    if (!isInt32(p.id) || p.id <= lastId || p.id >= nextPack) return null;
    lastId = p.id;
    if (!isInt32(p.kind) || p.kind < 0 || p.kind >= PACK_KINDS.length) return null;
    if (!isInt32(p.x) || !isInt32(p.y) || !isInt32(p.pocket) || !level(p.level)) return null;
    const lx = p.x + ox;
    const ly = p.y + oy;
    if (lx < 0 || ly < 0 || lx >= landing.width || ly >= landing.height) return null;
    if (p.pocket < 1 || p.pocket >= landing.districts.length) return null;
    if (!payFits(p.pay, p.per) || !id(p.owner) || !id(p.target)) return null;
    // Its monsters' ids follow its leader's, and are handed out already.
    const members = MEMBERS[PACK_KINDS[p.kind] as PackKind].length;
    if (!isInt32(p.leader) || p.leader < 1 || p.leader + members > nextActorId) return null;
    if (!isInt32(p.den) || p.den < -1 || p.den >= landing.dens.length) return null;
    // No two packs hold one post.
    const post = ly * landing.width + lx;
    if (held.has(post)) return null;
    held.add(post);
    if (!Array.isArray(p.struck) || p.struck.length > nextActorId) return null;
    const struck = p.struck as unknown[];
    if (!struck.every((s, i) => id(s) && s > 0 && (i === 0 || (struck[i - 1] as number) < s)))
      return null;
    const pack: PackState = {
      id: p.id,
      kind: p.kind,
      x: p.x,
      y: p.y,
      pocket: p.pocket,
      level: p.level,
      pay: p.pay as number,
      per: p.per as number,
      owner: p.owner as number,
      den: p.den,
      leader: p.leader,
      target: p.target as number,
      struck: [...(struck as number[])],
    };
    if (!postFits(landing, pack)) return null;
    plate.packs.push(pack);
  }
  for (let n = 0; n < dens.length; n++) {
    const item: unknown = dens[n];
    const mouth = landing.dens[n];
    if (typeof item !== "object" || item === null || !mouth) return null;
    const d = item as Record<string, unknown>;
    if (d.x !== mouth.x - ox || d.y !== mouth.y - oy || d.pocket !== mouth.district) return null;
    if (d.level !== mouth.level) return null;
    if (!isInt32(d.every) || d.every < 0 || d.every > DEN_SPAN) return null;
    if (!tickLike(d.next) || !tickLike(d.last) || !isInt32(d.owed)) return null;
    if (!Array.isArray(d.queue) || d.queue.length > DEN_PACKS) return null;
    const { every, next, last, owed } = d;
    // Its clock is fixed at legs-plant from what was inside then, which only
    // shrinks, and its turns fall on it. It owes no more than the packs
    // inside, nor more than the turns its clock has had less the packs let
    // out since; a pack comes out on any tick a post frees, but never after
    // the den's next turn.
    if (last < plant || last > tick) return null;
    if (owed < 0 || owed > d.queue.length) return null;
    if (every === 0) {
      if (d.queue.length > 0 || next !== plant || last !== plant || owed !== 0) return null;
    } else {
      if (every < FASTEST_DEN || d.queue.length * every > DEN_SPAN) return null;
      if ((next - plant) % every !== 0) return null;
      if (next <= last || next > tick + every) return null;
      if (owed > owedAtMost(every, (next - plant) / every - 1, d.queue.length)) return null;
    }
    const queue: Queued[] = [];
    for (const q of d.queue as unknown[]) {
      if (typeof q !== "object" || q === null) return null;
      const { kind, level: l, pay, per, owner } = q as Record<string, unknown>;
      if (!isInt32(kind) || kind < 0 || kind > 2 || !level(l) || !payFits(pay, per) || !id(owner))
        return null;
      if (Math.abs(l - mouth.level) > NEAR) return null;
      queue.push({
        kind,
        level: l,
        pay: pay as number,
        per: per as number,
        owner: owner as number,
      });
    }
    plate.dens.push({
      x: d.x as number,
      y: d.y as number,
      pocket: mouth.district,
      level: mouth.level,
      queue,
      every: d.every,
      next: d.next,
      owed,
      last: d.last,
    });
  }
  return plate;
}
