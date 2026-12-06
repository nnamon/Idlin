// The country of a landing at the tile's scale (docs/art.md, sections 1 and 8, and the art brief
// on #531): the yard the city stands in, a river with its fords, the districts the map is cut
// into, woods and ridges laid on the borders between districts with passages left as gaps, worn
// paths out of the yard, and where the ground marks lie. It also places the trees and rocks that
// will stand on the woods and ridges (`placeWood`, `ridgeHighs`), for the drawing that puts them
// there (#535). Nothing here draws.
//
// The districts are cut from this map by a small seeded helper, as the look target's landings
// always have been. The generator's own district field (#532) takes their place in the game.
// Distances are in tiles from the map's corner, x east and y south.

import { hash, noise1, noise2, rng } from "./geom.ts";
import { BACK } from "./stage.ts";
import { footAt, HULL, LEGS, rampFoot } from "./topcity.ts";

// ---------------------------------------------------------------- what a country is

export interface CountrySpec {
  cols: number;
  rows: number;
  /** Pixels a tile. */
  T: number;
  /** Districts besides the yard: about one for each 600 tiles of ground. */
  pockets: number;
  seed: number;
  /** Rectangles on screen (x0, y0, x1, y1, …) that no pocket's clear ground lies under: the corner slips. */
  keepOff?: readonly number[];
}

/** The first city's medium and large landings (docs/slice.md, section 1). */
export const MEDIUM: Omit<CountrySpec, "seed"> = { cols: 128, rows: 72, T: 14.4, pockets: 13 };
export const LARGE: Omit<CountrySpec, "seed"> = { cols: 144, rows: 81, T: 12.8, pockets: 17 };

/** The bubble's ground: a rectangle with its corners rounded. */
export interface Yard {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  r: number;
}

export interface Ford {
  /** How far down the river its middle is, and half its length along the river. */
  s: number;
  half: number;
  x: number;
  y: number;
  /** Across the river from the west bank to the east, as a unit vector. */
  ax: number;
  ay: number;
  /** Where a path meets it on each bank, a tile out from the water. */
  banks: [number, number, number, number];
  /** Flat stones from bank to bank, west first. */
  stones: Stone[];
}

/**
 * A flat stone in plan: its middle, its size (the longest way across) in tiles, and its outline,
 * an irregular shape with one straight side. The pen starts at the outline's first point, a
 * corner, and goes round to end just past it or just short of it.
 */
export interface Stone {
  x: number;
  y: number;
  size: number;
  pts: number[];
  overshoot: boolean;
  seed: number;
}

export interface River {
  /** Its middle line every half tile from beyond the north edge to beyond the south. */
  centre: number[];
  /** How far down the river each point is, and the river's width there. */
  s: number[];
  width: number[];
  /** The banks, west and east, each with its own wander. */
  west: number[];
  east: number[];
  fords: Ford[];
}

export interface Border {
  /** The two districts it lies between, the lower first. */
  a: number;
  b: number;
  /** Its line, smoothed, every half tile. */
  pts: number[];
  length: number;
}

/** Where trees stand on a wood, and what of it is bare, for the drawing that puts them there. */
export interface WoodPlacement {
  /**
   * Foot of each tree in tiles, which of eight builds it is, its height in pixels, whether it is
   * in a copse outside the wash, and the number of its clump (or copse).
   */
  trees: {
    x: number;
    y: number;
    build: number;
    height: number;
    copse: boolean;
    clump: number;
  }[];
  /** The share of the wash with no tree on it, and the bare patches' areas in tiles. */
  bare: number;
  patches: number[];
}

export interface Wood {
  outline: number[];
  /** The stretch of border it is laid along, and the borders that stretch runs on. */
  spine: number[];
  length: number;
  depth: number;
  borders: number[];
  seed: number;
  /** The seed of the rim's curve its outline is cut along (`rimDepth`), and how much deeper. */
  rim: number;
  rimIn: number;
  place: WoodPlacement;
}

export interface Ridge {
  /** The crest, every half tile, and which side of it the ground falls to: +1 to its left. */
  crest: number[];
  fall: 1 | -1;
  length: number;
  borders: number[];
  seed: number;
  /** Three to six high points on the crest (x, y, …), where rocks will stand. */
  highs: number[];
}

export interface Passage {
  x: number;
  y: number;
  ford: boolean;
}

/** A pocket: its district, and the middle of the clear ground where its place will stand. */
export interface CountryPocket {
  n: number;
  x: number;
  y: number;
}

export interface Clump {
  x: number;
  y: number;
  /** Tufts (0) and stones (1). */
  marks: { x: number; y: number; kind: 0 | 1; seed: number }[];
}

/**
 * What a path's end meets: the ramp's foot, the path it forks from, a ford's bank line, or the
 * clear ground of its pocket, where it wears out.
 */
export type PathEnd = "ramp" | "path" | "ford" | "pocket";

export interface Path {
  pts: number[];
  /** The pocket it ends in, and whether it forks off another path rather than leaving the yard. */
  to: number;
  fork: boolean;
  /** What its first and last points meet. */
  ends: [PathEnd, PathEnd];
  /** Its stones, in groups of two or three at the band's edge. */
  stones: Stone[][];
}

export interface Country {
  spec: CountrySpec;
  cols: number;
  rows: number;
  T: number;
  ox: number;
  oy: number;
  city: { x: number; y: number };
  /** The city's px a tile as a share of the map's, which makes its 15.1-tile drawing 13 tiles long. */
  cityScale: number;
  rampFoot: [number, number];
  yard: Yard;
  /** Each tile's district: -1 none (the strip round the yard), 0 the yard, n a pocket. */
  district: Int16Array;
  pockets: CountryPocket[];
  borders: Border[];
  river: River;
  woods: Wood[];
  ridges: Ridge[];
  passages: Passage[];
  paths: Path[];
  clumps: Clump[];
}

/** A pocket's clear ground, where its place will stand: 8 tiles across. */
export const CLEAR = 4;
/** The rim: the map's last two tiles. */
export const RIM = 2;
/** A path's half width. */
export const PATH_HALF = 0.75;
/** The strip of open ground round the yard, in no district. */
const STRIP = 2;
/** How far a path's forks leave from the yard at the least. */
export const FORK_OUT = 8;

// ---------------------------------------------------------------- small geometry

const at = (p: ArrayLike<number>, i: number): number => p[i] as number;

export function polyArea(p: readonly number[]): number {
  let s = 0;
  const n = p.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++)
    s += at(p, j * 2) * at(p, i * 2 + 1) - at(p, i * 2) * at(p, j * 2 + 1);
  return Math.abs(s) / 2;
}

export function insidePoly(p: readonly number[], x: number, y: number): boolean {
  let inside = false;
  const n = p.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = at(p, i * 2);
    const yi = at(p, i * 2 + 1);
    const xj = at(p, j * 2);
    const yj = at(p, j * 2 + 1);
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const u = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - ax - dx * u, py - ay - dy * u);
}

/** How far a point is from a line through the points, closed or not. */
export function distToLine(p: readonly number[], x: number, y: number, closed = false): number {
  const n = p.length / 2;
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i + 1 < n; i++)
    best = Math.min(
      best,
      segDist(x, y, at(p, i * 2), at(p, i * 2 + 1), at(p, i * 2 + 2), at(p, i * 2 + 3)),
    );
  if (closed && n > 2)
    best = Math.min(best, segDist(x, y, at(p, n * 2 - 2), at(p, n * 2 - 1), at(p, 0), at(p, 1)));
  if (n === 1) best = Math.hypot(x - at(p, 0), y - at(p, 1));
  return best;
}

export function lengthOf(p: readonly number[]): number {
  let s = 0;
  for (let i = 2; i < p.length; i += 2)
    s += Math.hypot(at(p, i) - at(p, i - 2), at(p, i + 1) - at(p, i - 1));
  return s;
}

/** The line resampled every `step` along its length, ends kept. */
export function resample(p: readonly number[], step: number): number[] {
  const n = p.length / 2;
  if (n < 2) return [...p];
  const out: number[] = [at(p, 0), at(p, 1)];
  let carry = 0;
  for (let i = 0; i + 1 < n; i++) {
    const x0 = at(p, i * 2);
    const y0 = at(p, i * 2 + 1);
    const x1 = at(p, i * 2 + 2);
    const y1 = at(p, i * 2 + 3);
    const l = Math.hypot(x1 - x0, y1 - y0);
    let s = step - carry;
    while (s <= l) {
      out.push(x0 + ((x1 - x0) * s) / l, y0 + ((y1 - y0) * s) / l);
      s += step;
    }
    carry = l - (s - step);
  }
  const lx = at(p, n * 2 - 2);
  const ly = at(p, n * 2 - 1);
  if (Math.hypot(lx - at(out, out.length - 2), ly - at(out, out.length - 1)) > step * 0.3)
    out.push(lx, ly);
  else {
    out[out.length - 2] = lx;
    out[out.length - 1] = ly;
  }
  return out;
}

/** A moving average along an open line, its ends kept where they are. */
function smoothLine(p: readonly number[], radius: number, passes: number): number[] {
  let cur = [...p];
  const n = cur.length / 2;
  for (let pass = 0; pass < passes; pass++) {
    const next = [...cur];
    for (let i = 1; i < n - 1; i++) {
      const r = Math.min(radius, i, n - 1 - i);
      let sx = 0;
      let sy = 0;
      for (let k = -r; k <= r; k++) {
        sx += at(cur, (i + k) * 2);
        sy += at(cur, (i + k) * 2 + 1);
      }
      next[i * 2] = sx / (2 * r + 1);
      next[i * 2 + 1] = sy / (2 * r + 1);
    }
    cur = next;
  }
  return cur;
}

/** The part of a line from `s0` to `s1` along it. */
export function cut(p: readonly number[], s0: number, s1: number): number[] {
  const out: number[] = [];
  let s = 0;
  for (let i = 0; i + 2 < p.length; i += 2) {
    const l = Math.hypot(at(p, i + 2) - at(p, i), at(p, i + 3) - at(p, i + 1));
    if (s + l >= s0 && s <= s1) {
      if (out.length === 0) {
        const u = l > 0 ? Math.max(0, (s0 - s) / l) : 0;
        out.push(
          at(p, i) + (at(p, i + 2) - at(p, i)) * u,
          at(p, i + 1) + (at(p, i + 3) - at(p, i + 1)) * u,
        );
      }
      if (s + l <= s1) out.push(at(p, i + 2), at(p, i + 3));
      else {
        const u = l > 0 ? (s1 - s) / l : 0;
        out.push(
          at(p, i) + (at(p, i + 2) - at(p, i)) * u,
          at(p, i + 1) + (at(p, i + 3) - at(p, i + 1)) * u,
        );
        break;
      }
    }
    s += l;
  }
  return out;
}

/** The unit normal to the left of the line's direction at each point (x, y, …). */
function normals(p: readonly number[]): number[] {
  const n = p.length / 2;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    const tx = at(p, b * 2) - at(p, a * 2);
    const ty = at(p, b * 2 + 1) - at(p, a * 2 + 1);
    const l = Math.hypot(tx, ty) || 1;
    out.push(ty / l, -tx / l);
  }
  return out;
}

// ---------------------------------------------------------------- the yard

/** Where the city's planted feet stand on the map, drawn at `scale` of the map's tile. */
export function plantedFeet(city: { x: number; y: number }, scale: number): [number, number][] {
  return LEGS.map((leg) => {
    const f = footAt(leg, 0, 0, 1);
    return [city.x + f.x * scale, city.y + f.y * BACK * scale];
  });
}

/** The yard: the ground the feet stand on and 2 tiles round it, its corners rounded at 3. */
export function yardOf(city: { x: number; y: number }, scale: number): Yard {
  const feet = plantedFeet(city, scale);
  const xs = feet.map((f) => f[0]);
  const ys = feet.map((f) => f[1]);
  return {
    x0: Math.min(...xs) - 2,
    y0: Math.min(...ys) - 2,
    x1: Math.max(...xs) + 2,
    y1: Math.max(...ys) + 2,
    r: 3,
  };
}

/** How far a point is outside the yard; 0 or less inside it. */
export function yardDist(Y: Yard, x: number, y: number): number {
  const dx = Math.max(Y.x0 + Y.r - x, 0, x - (Y.x1 - Y.r));
  const dy = Math.max(Y.y0 + Y.r - y, 0, y - (Y.y1 - Y.r));
  return Math.hypot(dx, dy) - Y.r;
}

/** The city's 15.1-tile drawing at this share of the map's tile is the first city's 13 tiles. */
export const CITY_SCALE =
  13 /
  (Math.max(...HULL.filter((_, i) => i % 2 === 0)) -
    Math.min(...HULL.filter((_, i) => i % 2 === 0)));

// ---------------------------------------------------------------- the river

/** The river's width at `s` down it: 2 to 3 tiles, changing slowly, and the full 3 at a ford. */
export function riverWidth(
  base: (s: number) => number,
  fords: readonly { s: number; half: number }[],
  s: number,
): number {
  let w = base(s);
  for (const f of fords) w = Math.max(w, 3 - 0.1 * Math.max(0, Math.abs(s - f.s) - f.half));
  return Math.min(3, w);
}

function riverOf(
  spec: CountrySpec,
  random: () => number,
): { river: River; xAt: (y: number) => number } {
  const { cols, rows, seed } = spec;
  const x0 = cols * (0.19 + 0.05 * random());
  const p1 = random() * Math.PI * 2;
  const p2 = random() * Math.PI * 2;
  const p3 = random() * Math.PI * 2;
  // Three bends of lengths that never line up, so it wanders and does not snake on a beat. The
  // tightest bend this can make has a radius of about two and a half tiles.
  const xAt = (y: number): number =>
    x0 +
    4.5 * Math.sin((2 * Math.PI * y) / 52 + p1) +
    1.6 * Math.sin((2 * Math.PI * y) / 23 + p2) +
    0.5 * Math.sin((2 * Math.PI * y) / 9.5 + p3);
  const raw: number[] = [];
  for (let y = -2.5; y <= rows + 2.5; y += 0.2) raw.push(xAt(y), y);
  const centre = resample(raw, 0.5);
  const n = centre.length / 2;
  const s: number[] = [];
  for (let i = 0; i < n; i++) s.push(i * 0.5);
  const q1 = random() * Math.PI * 2;
  const q2 = random() * Math.PI * 2;
  const base = (v: number): number =>
    2.5 +
    0.27 * Math.sin((2 * Math.PI * v) / 34 + q1) +
    0.16 * Math.sin((2 * Math.PI * v) / 55 + q2);
  // A ford in each of two stretches, where the river is widest.
  const total = (n - 1) * 0.5;
  const spans: { s: number; half: number }[] = [];
  for (const [lo, hi] of [
    [0.24, 0.42],
    [0.58, 0.76],
  ] as const) {
    let best = total * lo;
    for (let v = total * lo; v <= total * hi; v += 0.5) if (base(v) > base(best)) best = v;
    spans.push({ s: best, half: 1.5 + 0.5 * random() });
  }
  const width = s.map((v) => riverWidth(base, spans, v));
  const across = normals(centre);
  const west: number[] = [];
  const east: number[] = [];
  for (let i = 0; i < n; i++) {
    const v = s[i] as number;
    // Each bank wanders a little on its own, and not at all across a ford.
    const still = Math.min(
      1,
      ...spans.map((f) => Math.max(0, Math.abs(v - f.s) - f.half - 0.5) / 2),
    );
    const ew = 0.05 * noise1(v / 2.5, seed + 11) * still;
    const ee = 0.05 * noise1(v / 2.7, seed + 12) * still;
    const w = width[i] as number;
    const ax = at(across, i * 2);
    const ay = at(across, i * 2 + 1);
    // The normal to the left of a line running south points east; west is the other way.
    west.push(at(centre, i * 2) - ax * (w / 2 + ew), at(centre, i * 2 + 1) - ay * (w / 2 + ew));
    east.push(at(centre, i * 2) + ax * (w / 2 + ee), at(centre, i * 2 + 1) + ay * (w / 2 + ee));
  }
  const fords: Ford[] = spans.map((f, k) => {
    const i = Math.round(f.s / 0.5);
    const x = at(centre, i * 2);
    const y = at(centre, i * 2 + 1);
    const ax = at(across, i * 2);
    const ay = at(across, i * 2 + 1);
    return {
      s: f.s,
      half: f.half,
      x,
      y,
      ax,
      ay,
      banks: [x - ax * 2.5, y - ay * 2.5, x + ax * 2.5, y + ay * 2.5],
      stones: fordStones(x, y, ax, ay, seed * 31 + k * 10),
    };
  });
  return { river: { centre, s, width, west, east, fords }, xAt };
}

/**
 * One end of the river at the rim: the last point of each bank line (indices into its banks), and
 * the wash's end, a tongue from where it meets the west bank to where it meets the east, with the
 * points it meets them at.
 */
export interface RiverEnd {
  west: number;
  east: number;
  meetWest: number;
  meetEast: number;
  /** The tongue, from the west bank to the east, not counting the two points on the banks. */
  tongue: number[];
}

/**
 * How the river ends at the top of the map and at the bottom (the look pass on #563). The two bank
 * lines stop at different places, the longer within the rim and the shorter 1.2 to 2.5 tiles
 * further in, and the wash ends between them in an uneven tongue whose tip falls short of the
 * longer line's end.
 */
export function riverEnds(
  c: Pick<Country, "river" | "cols" | "rows">,
  seed: number,
): [RiverEnd, RiverEnd] {
  const r = c.river;
  const n = r.s.length;
  const edge = (p: readonly number[], i: number): number =>
    Math.min(at(p, i * 2), at(p, i * 2 + 1), c.cols - at(p, i * 2), c.rows - at(p, i * 2 + 1));
  const ends: RiverEnd[] = [];
  for (const [e, dir] of [
    [0, 1],
    [1, -1],
  ] as const) {
    const first = dir > 0 ? 0 : n - 1;
    // The first index along from this end where a bank is `depth` in from the edge.
    const inFrom = (bank: readonly number[], depth: number): number => {
      let i = first;
      while (i >= 0 && i < n && edge(bank, i) < depth) i += dir;
      return i;
    };
    const westLong = hash(seed, e, 94) < 0.5;
    const long = westLong ? r.west : r.east;
    const short = westLong ? r.east : r.west;
    // All by how far in from the map's edge, so the stagger shows wherever the river slants. The
    // long line's last point is the last still within 1.4 to 1.8 tiles of the edge; the short
    // line stops 1.2 to 2.5 tiles further in.
    const dLong = 1.4 + 0.4 * hash(seed, e, 95);
    const dShort = dLong + 1.2 + 1.3 * hash(seed, e, 96);
    const iLong = inFrom(long, dLong) - dir;
    const iShort = inFrom(short, dShort);
    // The wash meets the long bank one and a half to two tiles in from its end, and the short one
    // about at its end.
    const meetLong = inFrom(long, dLong + 1.5 + 0.5 * hash(seed, e, 97));
    const meetShort = inFrom(short, dShort - 0.2 + 0.4 * hash(seed, e, 98));
    const point = (i: number, u: number): [number, number] => {
      const lx = at(long, i * 2);
      const ly = at(long, i * 2 + 1);
      return [lx + (at(short, i * 2) - lx) * u, ly + (at(short, i * 2 + 1) - ly) * u];
    };
    // The tip: a third of the way across or so, half a tile to a tile in from the long line's end.
    const across = 0.22 + 0.25 * hash(seed, e, 100);
    const tipIn = dLong + 0.5 + 0.5 * hash(seed, e, 99);
    let iTip = iLong;
    const edgeAt = (q: [number, number]): number =>
      Math.min(q[0], q[1], c.cols - q[0], c.rows - q[1]);
    while (iTip !== meetLong && edgeAt(point(iTip, across)) < tipIn) iTip += dir;
    const tip = point(iTip, across);
    const fromShort = point(meetShort, 1);
    const toLong = point(meetLong, 0);
    // Short bank to the tip, bowing outward, then back in to the long bank; a little uneven.
    const curve: number[] = [];
    const bow = (
      a: [number, number],
      b: [number, number],
      ctl: [number, number],
      k0: number,
    ): void => {
      for (let k = 1; k <= 5; k++) {
        const u = k / 6;
        const wob = (hash(seed, e * 20 + k0 + k, 101) - 0.5) * 0.18;
        curve.push(
          (1 - u) ** 2 * a[0] + 2 * (1 - u) * u * ctl[0] + u * u * b[0] + wob,
          (1 - u) ** 2 * a[1] + 2 * (1 - u) * u * ctl[1] + u * u * b[1] + wob,
        );
      }
    };
    bow(fromShort, tip, point(iTip + dir * Math.round((iShort - iTip) * dir * 0.35), 0.85), 0);
    curve.push(...tip);
    bow(tip, toLong, point(iTip + dir, 0.05), 10);
    // The curve runs short bank to long; the tongue is kept west to east.
    const tongue = westLong ? reversedPts(curve) : curve;
    ends.push({
      west: westLong ? iLong : iShort,
      east: westLong ? iShort : iLong,
      meetWest: westLong ? meetLong : meetShort,
      meetEast: westLong ? meetShort : meetLong,
      tongue,
    });
  }
  return [ends[0] as RiverEnd, ends[1] as RiverEnd];
}

function reversedPts(p: readonly number[]): number[] {
  const out: number[] = [];
  for (let i = p.length - 2; i >= 0; i -= 2) out.push(at(p, i), at(p, i + 1));
  return out;
}

/**
 * A stone's outline in plan, about its middle: five or six corners, uneven, one side between two
 * of them left straight, turned to `turn` and seen at 0.8 of its depth. It comes out `size` tiles
 * across its longest way. The first point is a corner, where the pen starts. Each corner has two
 * more points close beside it on its sides, so the pen's curve turns there and does not round the
 * stone into an ellipse.
 */
export function stoneShape(size: number, turn: number, seed: number): number[] {
  const n = 5 + Math.floor(hash(seed, 1) * 2);
  const corners: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + (hash(seed, i, 2) - 0.5) * 0.6) / n) * Math.PI * 2;
    // A little longer one way than the other, so it lies as a flat stone does.
    const r = (0.72 + 0.28 * hash(seed, i, 3)) * (1 + 0.15 * Math.cos(2 * a));
    corners.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  const flat = 1 + Math.floor(hash(seed, 4) * (n - 2));
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const p = corners[i] as [number, number];
    const q = corners[(i + 1) % n] as [number, number];
    const o = corners[(i + n - 1) % n] as [number, number];
    // The corner, with a point a sixth of the way along each side from it (none before the first,
    // where the pen starts and ends).
    if (i > 0) out.push([p[0] + (o[0] - p[0]) * 0.16, p[1] + (o[1] - p[1]) * 0.16]);
    out.push(p);
    out.push([p[0] + (q[0] - p[0]) * 0.16, p[1] + (q[1] - p[1]) * 0.16]);
    // One side straight: more points along it keep the curve from bowing there.
    if (i === flat)
      for (const u of [0.4, 0.6]) out.push([p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]);
  }
  const last = corners[n - 1] as [number, number];
  const first = corners[0] as [number, number];
  out.push([first[0] + (last[0] - first[0]) * 0.16, first[1] + (last[1] - first[1]) * 0.16]);
  const cs = Math.cos(turn);
  const sn = Math.sin(turn);
  const turned = out.map(([x, y]) => [x * cs - y * sn, (x * sn + y * cs) * BACK] as const);
  let across = 0;
  for (const p of turned)
    for (const q of turned) across = Math.max(across, Math.hypot(p[0] - q[0], p[1] - q[1]));
  const k = size / (across || 1);
  return turned.flatMap(([x, y]) => [x * k, y * k]);
}

/** Where a shape starts and ends along a direction, in tiles from its origin. */
function span(pts: readonly number[], dx: number, dy: number): [number, number] {
  let lo = Number.POSITIVE_INFINITY;
  let hi = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < pts.length; i += 2) {
    const v = at(pts, i) * dx + at(pts, i + 1) * dy;
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  return [lo, hi];
}

/**
 * A ford's stones (the look pass on #563): four flat stones from the west bank to the east, the
 * first and last on the banks where the paths meet them (five of these sizes leave no gap between
 * them across three tiles). The largest is about twice the smallest, at 0.43 to 0.83 of a tile
 * across (6 to 12 px on the medium), and no two neighbours are near one size. They stagger up and
 * down the river within three quarters of a tile, so no three sit on a line, with uneven gaps.
 */
export function fordStones(x: number, y: number, ax: number, ay: number, seed: number): Stone[] {
  const tx = -ay;
  const ty = ax;
  const count = 4;
  // Sizes from the smallest to about twice it, then laid so that small and large take turns.
  const small = 0.43 + 0.025 * hash(seed, 6);
  const large = Math.min(0.83, small * (1.88 + 0.12 * hash(seed, 7)));
  const sorted = Array.from({ length: count }, (_, j) =>
    j === 0
      ? small
      : j === count - 1
        ? large
        : small + ((large - small) * (j + (hash(seed, j, 8) - 0.5) * 0.4)) / (count - 1),
  );
  const order = [1, 3, 0, 2];
  if (hash(seed, 9) < 0.5) order.reverse();
  let best: Stone[] = [];
  let bestOff = -1;
  for (let attempt = 0; attempt < 24; attempt++) {
    const r = seed * 7 + attempt * 101;
    const stones = order.map((o, j) => {
      const size = sorted[o] as number;
      // Its long way mostly along the river, turned off that by up to 35 degrees either way.
      const turn = Math.atan2(ty, tx) + (hash(r, j, 10) - 0.5) * 1.2;
      return { size, pts: stoneShape(size, turn, r + j * 13), seed: r + j * 13 };
    });
    // From bank to bank: the first stone's west side and the last's east side a little inside
    // the banks, the gaps between them uneven.
    const spans = stones.map((st) => span(st.pts, ax, ay));
    const along = spans.map(([lo, hi]) => hi - lo);
    const free = 2.9 - along.reduce((s, v) => s + v, 0);
    const weights = stones.slice(1).map((_, j) => 0.55 + hash(r, j, 11));
    const wsum = weights.reduce((s, v) => s + v, 0);
    // Up and down the river by turns, by different amounts, within three quarters of a tile.
    const flip = hash(r, 12) < 0.5 ? 1 : -1;
    const offs = stones.map((_, j) => (j % 2 === 0 ? flip : -flip) * (0.1 + 0.27 * hash(r, j, 13)));
    let u = -1.45;
    const laid: Stone[] = stones.map((st, j) => {
      // Its west side at u.
      const lo = (spans[j] as [number, number])[0];
      const cx = x + ax * (u - lo) + tx * (offs[j] as number);
      const cy = y + ay * (u - lo) + ty * (offs[j] as number);
      u += (along[j] as number) + (j < count - 1 ? (free * (weights[j] as number)) / wsum : 0);
      return {
        x: cx,
        y: cy,
        size: st.size,
        pts: st.pts.map((v, i) => v + (i % 2 === 0 ? cx : cy)),
        overshoot: hash(st.seed, 14) < 0.5,
        seed: st.seed,
      };
    });
    // How far the stone nearest to lying on the line of two others is off it.
    const off = offLine(laid);
    if (free / (count - 1) >= 0.15 && off > bestOff) {
      bestOff = off;
      best = laid;
    }
    if (bestOff >= 0.15) break;
  }
  return best;
}

/** Of every three stones, how far the middle one lies off the line through the other two, the least. */
export function offLine(stones: readonly { x: number; y: number }[]): number {
  let least = Number.POSITIVE_INFINITY;
  for (let i = 0; i < stones.length; i++)
    for (let j = i + 1; j < stones.length; j++)
      for (let k = j + 1; k < stones.length; k++) {
        const a = stones[i] as { x: number; y: number };
        const b = stones[j] as { x: number; y: number };
        const c = stones[k] as { x: number; y: number };
        least = Math.min(least, segDist(b.x, b.y, a.x, a.y, c.x, c.y));
      }
  return least;
}

// ---------------------------------------------------------------- the districts

// A stand-in for the generator's district field (#532), for the lookdev country only. It misses a
// rule on some seeds (see country.test.ts); the game takes #532's districts, never these.
function districtsOf(
  spec: CountrySpec,
  random: () => number,
  yard: Yard,
  near: (x: number, y: number) => number,
  xAt: (y: number) => number,
  keepOff: readonly number[],
): { district: Int16Array; pockets: CountryPocket[] } {
  const { cols, rows, seed } = spec;
  const under = (x: number, y: number, m: number): boolean => {
    for (let i = 0; i + 3 < keepOff.length; i += 4)
      if (
        x > at(keepOff, i) - m &&
        x < at(keepOff, i + 2) + m &&
        y > at(keepOff, i + 1) - m &&
        y < at(keepOff, i + 3) + m
      )
        return true;
    return false;
  };
  const edge = CLEAR + RIM + 1;
  const pockets: CountryPocket[] = [];
  // A ring of pockets close round the yard first, so the borders beyond them run round the city
  // as well as out from it; then the rest spread as far from each other as they can be.
  const inner = Math.round(spec.pockets / 3);
  const turn = random() * Math.PI * 2;
  for (let n = 0; n < spec.pockets; n++) {
    let best: [number, number] | null = null;
    let score = Number.NEGATIVE_INFINITY;
    for (let c = 0; c < 500; c++) {
      const x = edge + random() * (cols - edge * 2);
      const y = edge + random() * (rows - edge * 2);
      const yd = yardDist(yard, x, y);
      if (yd < STRIP + CLEAR + 2.5) continue;
      if (near(x, y) < CLEAR + 3) continue;
      if (under(x, y, CLEAR + 0.5)) continue;
      let m = yd + 6;
      for (const p of pockets) m = Math.min(m, Math.hypot(p.x - x, p.y - y));
      if (n < inner) {
        // Near the yard, and round it from the last one by a share of the turn.
        if (yd < STRIP + CLEAR + 5 || yd > STRIP + CLEAR + 9.5) continue;
        const want = turn + (n * Math.PI * 2) / inner;
        let da = Math.abs(
          Math.atan2(y - yard.y0 - (yard.y1 - yard.y0) / 2, x - yard.x0 - (yard.x1 - yard.x0) / 2) -
            want,
        );
        da = Math.min(da % (Math.PI * 2), Math.PI * 2 - (da % (Math.PI * 2)));
        m = -da;
      }
      if (m > score) {
        score = m;
        best = [x, y];
      }
    }
    if (best) pockets.push({ n: pockets.length + 1, x: best[0], y: best[1] });
  }
  const west = (x: number, y: number): boolean => x < xAt(y);
  const district = new Int16Array(cols * rows);
  const W = 3.5;
  const L = 9;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const x = i + 0.5;
      const y = j + 0.5;
      const yd = yardDist(yard, x, y);
      if (yd <= 0) {
        district[j * cols + i] = 0;
        continue;
      }
      if (yd <= STRIP) {
        district[j * cols + i] = -1;
        continue;
      }
      const wx = x + W * (noise2(x / L, y / L, seed + 21) * 2 - 1);
      const wy = y + W * (noise2(x / L + 17.3, y / L + 5.1, seed + 22) * 2 - 1);
      const side = west(x, y);
      let best = -1;
      let bd = Number.POSITIVE_INFINITY;
      for (const p of pockets) {
        if (west(p.x, p.y) !== side) continue;
        const d = Math.hypot(p.x - wx, p.y - wy);
        if (d < bd) {
          bd = d;
          best = p.n;
        }
      }
      district[j * cols + i] = best;
    }
  // Each district one piece: a stray island goes to the district round it.
  for (let pass = 0; pass < 4; pass++) {
    let moved = 0;
    for (const p of pockets) {
      const seen = new Uint8Array(cols * rows);
      const start = Math.floor(p.y) * cols + Math.floor(p.x);
      if (district[start] !== p.n) continue;
      const stack = [start];
      seen[start] = 1;
      while (stack.length > 0) {
        const k = stack.pop() as number;
        const i = k % cols;
        const j = (k - i) / cols;
        for (const [di, dj] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const ni = i + di;
          const nj = j + dj;
          if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
          const nk = nj * cols + ni;
          if (seen[nk] || district[nk] !== p.n) continue;
          seen[nk] = 1;
          stack.push(nk);
        }
      }
      for (let k = 0; k < cols * rows; k++) {
        if (district[k] !== p.n || seen[k]) continue;
        const i = k % cols;
        const j = (k - i) / cols;
        const votes = new Map<number, number>();
        for (const [di, dj] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const ni = i + di;
          const nj = j + dj;
          if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
          const v = district[nj * cols + ni] as number;
          if (v >= 1 && v !== p.n) votes.set(v, (votes.get(v) ?? 0) + 1);
        }
        let pick = -1;
        let most = 0;
        for (const [v, c] of votes)
          if (c > most) {
            most = c;
            pick = v;
          }
        if (pick > 0) {
          district[k] = pick;
          moved++;
        }
      }
    }
    if (moved === 0) break;
  }
  return { district, pockets };
}

/** The borders between neighbouring pockets, each traced along its tile edges and smoothed. */
function bordersOf(cols: number, rows: number, district: Int16Array): Border[] {
  const edges = new Map<number, number[]>();
  const add = (a: number, b: number, x0: number, y0: number, x1: number, y1: number): void => {
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const key = lo * 1000 + hi;
    let list = edges.get(key);
    if (!list) {
      list = [];
      edges.set(key, list);
    }
    list.push(x0, y0, x1, y1);
  };
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const d = district[j * cols + i] as number;
      if (d < 1) continue;
      if (i + 1 < cols) {
        const e = district[j * cols + i + 1] as number;
        if (e >= 1 && e !== d) add(d, e, i + 1, j, i + 1, j + 1);
      }
      if (j + 1 < rows) {
        const e = district[(j + 1) * cols + i] as number;
        if (e >= 1 && e !== d) add(d, e, i, j + 1, i + 1, j + 1);
      }
    }
  const out: Border[] = [];
  for (const [key, list] of [...edges.entries()].sort((p, q) => p[0] - q[0])) {
    const a = Math.floor(key / 1000);
    const b = key % 1000;
    const m = list.length / 4;
    const byVertex = new Map<number, number[]>();
    const vk = (x: number, y: number): number => x * 4096 + y;
    for (let e = 0; e < m; e++)
      for (const end of [0, 1]) {
        const k = vk(at(list, e * 4 + end * 2), at(list, e * 4 + end * 2 + 1));
        const v = byVertex.get(k) ?? [];
        v.push(e);
        byVertex.set(k, v);
      }
    const used = new Uint8Array(m);
    const chains: number[][] = [];
    const walk = (e0: number, fromEnd: number): number[] => {
      const pts: number[] = [];
      let e = e0;
      let end = fromEnd;
      pts.push(at(list, e * 4 + end * 2), at(list, e * 4 + end * 2 + 1));
      for (;;) {
        used[e] = 1;
        const other = 1 - end;
        const x = at(list, e * 4 + other * 2);
        const y = at(list, e * 4 + other * 2 + 1);
        pts.push(x, y);
        const next = (byVertex.get(vk(x, y)) ?? []).find((f) => !used[f]);
        if (next === undefined) break;
        end = at(list, next * 4) === x && at(list, next * 4 + 1) === y ? 0 : 1;
        e = next;
      }
      return pts;
    };
    // Open chains from their ends first, then whatever loops are left.
    for (let e = 0; e < m; e++) {
      if (used[e]) continue;
      for (const end of [0, 1]) {
        const k = vk(at(list, e * 4 + end * 2), at(list, e * 4 + end * 2 + 1));
        if ((byVertex.get(k) ?? []).length === 1 && !used[e]) chains.push(walk(e, end));
      }
    }
    for (let e = 0; e < m; e++) if (!used[e]) chains.push(walk(e, 0));
    for (const raw of chains) {
      if (raw.length < 10) continue;
      const pts = resample(smoothLine(smoothLine(raw, 2, 2), 3, 2), 0.5);
      out.push({ a, b, pts, length: lengthOf(pts) });
    }
  }
  return out;
}

// ---------------------------------------------------------------- the rim

/**
 * A wash's outline cut off short of the map's edge, where the plate stops as an unfinished drawing
 * does: inside the last two tiles, at an uneven inset that dries in bays.
 */
export function clipToRim(
  p: readonly number[],
  cols: number,
  rows: number,
  seed: number,
): number[] {
  // Cut at nearly two tiles in, then each point of the cut moved out toward the edge by an uneven
  // amount. Moving out can never cross the outline, which all lies inside the cut.
  const lo = 1.9;
  let poly = [...p];
  const clipHalf = (
    inside: (x: number, y: number) => boolean,
    meet: (ax: number, ay: number, bx: number, by: number) => [number, number],
  ): void => {
    const out: number[] = [];
    const n = poly.length / 2;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ax = at(poly, i * 2);
      const ay = at(poly, i * 2 + 1);
      const bx = at(poly, j * 2);
      const by = at(poly, j * 2 + 1);
      const ai = inside(ax, ay);
      const bi = inside(bx, by);
      if (ai) out.push(ax, ay);
      if (ai !== bi) out.push(...meet(ax, ay, bx, by));
    }
    poly = out;
  };
  const along = (ax: number, ay: number, bx: number, by: number, u: number): [number, number] => [
    ax + (bx - ax) * u,
    ay + (by - ay) * u,
  ];
  clipHalf(
    (x) => x >= lo,
    (ax, ay, bx, by) => along(ax, ay, bx, by, (lo - ax) / (bx - ax)),
  );
  if (poly.length < 6) return [];
  clipHalf(
    (x) => x <= cols - lo,
    (ax, ay, bx, by) => along(ax, ay, bx, by, (cols - lo - ax) / (bx - ax)),
  );
  if (poly.length < 6) return [];
  clipHalf(
    (_, y) => y >= lo,
    (ax, ay, bx, by) => along(ax, ay, bx, by, (lo - ay) / (by - ay)),
  );
  if (poly.length < 6) return [];
  clipHalf(
    (_, y) => y <= rows - lo,
    (ax, ay, bx, by) => along(ax, ay, bx, by, (rows - lo - ay) / (by - ay)),
  );
  if (poly.length < 6) return [];
  // Along the cut, the edge dries in an uneven line from one tile to nearly two in.
  const on = (x: number, y: number): boolean =>
    Math.abs(x - lo) < 1e-6 ||
    Math.abs(x - (cols - lo)) < 1e-6 ||
    Math.abs(y - lo) < 1e-6 ||
    Math.abs(y - (rows - lo)) < 1e-6;
  const out: number[] = [];
  const n = poly.length / 2;
  const inset = (x: number, y: number): [number, number] => {
    const d = Math.min(
      0.85,
      0.55 * (noise1((x + y) / 2.2, seed) + 1) * 0.5 +
        0.3 * hash(Math.round(x * 3), Math.round(y * 3), seed),
    );
    return [
      Math.abs(x - lo) < 1e-6 ? x - d : Math.abs(x - (cols - lo)) < 1e-6 ? x + d : x,
      Math.abs(y - lo) < 1e-6 ? y - d : Math.abs(y - (rows - lo)) < 1e-6 ? y + d : y,
    ];
  };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ax = at(poly, i * 2);
    const ay = at(poly, i * 2 + 1);
    const bx = at(poly, j * 2);
    const by = at(poly, j * 2 + 1);
    if (on(ax, ay) && on(bx, by)) {
      const l = Math.hypot(bx - ax, by - ay);
      const parts = Math.max(1, Math.ceil(l / 0.6));
      for (let k = 0; k < parts; k++)
        out.push(...inset(ax + ((bx - ax) * k) / parts, ay + ((by - ay) * k) / parts));
    } else out.push(...(on(ax, ay) ? inset(ax, ay) : [ax, ay]));
  }
  return out;
}

/**
 * How far in from the map's edge a wood stops at `t` tiles along that edge (`side` 0 to 3: west,
 * east, north, south): bays and points two to four tiles across, pulling back from the frame by
 * half a tile to two and a half tiles more than the rim's two (the look pass on #563). Its knots
 * take turns between a point, 2.4 to 2.8 tiles in, and a bay, 3.7 to 4.6 in, 1.4 to 2.4 tiles
 * apart, so a bay with the points either side of it is three to five tiles across and any three
 * tiles along the edge go in or out by more than half a tile.
 */
export function rimDepth(t: number, side: number, seed: number): number {
  const s = seed * 4 + side;
  // Knots from three tiles before the edge's start.
  let k = 0;
  let at0 = -3 - hash(s, 0, 90) * 2.4;
  for (;;) {
    const gap = 1.4 + hash(s, k, 91);
    if (at0 + gap > t) {
      const depth = (q: number): number =>
        q % 2 === 0 ? 2.4 + 0.4 * hash(s, q, 92) : 3.7 + 0.9 * hash(s, q, 93);
      const w = (1 - Math.cos((Math.PI * (t - at0)) / gap)) / 2;
      return depth(k) + (depth(k + 1) - depth(k)) * w;
    }
    at0 += gap;
    k++;
  }
}

/**
 * A wood's outline cut off at the rim along `rimDepth`, one side of the map at a time, so where the
 * wood reaches the rim its edge follows the rim's bays and points rather than a line along the
 * frame. Where the outline leaves the kept ground and comes back, the cut runs along the rim's
 * curve between the two.
 */
export function pullFromRim(
  p: readonly number[],
  cols: number,
  rows: number,
  seed: number,
  deeper = 0,
): number[] {
  let poly = [...p];
  const D = (t: number, side: number): number => rimDepth(t, side, seed) + deeper;
  // Each side: how far inside the kept ground a point is (under 0 is cut), and the point on the
  // rim's curve at a place along that side.
  const sides: [
    (x: number, y: number) => number,
    (x: number, y: number) => number,
    (t: number) => [number, number],
  ][] = [
    [(x, y) => x - D(y, 0), (_, y) => y, (t) => [D(t, 0), t]],
    [(x, y) => cols - D(y, 1) - x, (_, y) => y, (t) => [cols - D(t, 1), t]],
    [(x, y) => y - D(x, 2), (x) => x, (t) => [t, D(t, 2)]],
    [(x, y) => rows - D(x, 3) - y, (x) => x, (t) => [t, rows - D(t, 3)]],
  ];
  for (const [inside, along, curve] of sides) {
    const n = poly.length / 2;
    const v = (i: number): number => inside(at(poly, i * 2), at(poly, i * 2 + 1));
    let start = -1;
    for (let i = 0; i < n && start < 0; i++) if (v(i) >= 0) start = i;
    if (start < 0) return [];
    const out: number[] = [];
    let left: number | null = null;
    for (let q = 0; q < n; q++) {
      const i = (start + q) % n;
      const j = (i + 1) % n;
      const ax = at(poly, i * 2);
      const ay = at(poly, i * 2 + 1);
      const bx = at(poly, j * 2);
      const by = at(poly, j * 2 + 1);
      const va = v(i);
      const vb = v(j);
      if (va >= 0) out.push(ax, ay);
      if (va >= 0 !== vb >= 0) {
        // Where the side crosses the rim's curve, by halving.
        let lo = 0;
        let hi = 1;
        for (let k = 0; k < 24; k++) {
          const m = (lo + hi) / 2;
          const inM = inside(ax + (bx - ax) * m, ay + (by - ay) * m) >= 0;
          if (inM === va >= 0) lo = m;
          else hi = m;
        }
        const cx = ax + (bx - ax) * lo;
        const cy = ay + (by - ay) * lo;
        if (va >= 0) left = along(cx, cy);
        else if (left !== null) {
          // Back in: along the rim's curve from where it left, a fifth of a tile at a time.
          const t1 = along(cx, cy);
          const steps = Math.floor(Math.abs(t1 - left) / 0.2);
          for (let k = 1; k < steps; k++) out.push(...curve(left + ((t1 - left) * k) / steps));
          left = null;
        }
        out.push(cx, cy);
      }
    }
    poly = out;
    if (poly.length < 6) return [];
  }
  return resampleRing(poly, 0.4);
}

/**
 * How flat an outline lies along the frame near the rim: of every stretch within six tiles of a
 * side of the map that runs more than three tiles along it, the least it goes in or out, in tiles.
 * Infinite if no stretch is that near and that long.
 */
export function rimFlat(
  p: readonly number[],
  cols: number,
  rows: number,
  cut?: { seed: number; deeper: number },
): number {
  // With `cut`, only stretches that take in a point on that curve of the rim's.
  const onCut = (d: number, t: number, s: number): boolean =>
    cut === undefined || Math.abs(d - rimDepth(t, s, cut.seed) - cut.deeper) < 0.02;
  const n = p.length / 2;
  const sides: ((x: number, y: number) => [number, number])[] = [
    (x, y) => [x, y],
    (x, y) => [cols - x, y],
    (x, y) => [y, x],
    (x, y) => [rows - y, x],
  ];
  let least = Number.POSITIVE_INFINITY;
  for (const [s, side] of sides.entries())
    for (let i = 0; i < n; i++) {
      const [d0, t0] = side(at(p, i * 2), at(p, i * 2 + 1));
      if (d0 > 6) continue;
      let lo = d0;
      let hi = d0;
      let touches = onCut(d0, t0, s);
      for (let k = 1; k < n; k++) {
        const q = (i + k) % n;
        const [d, t] = side(at(p, q * 2), at(p, q * 2 + 1));
        if (d > 6) break;
        lo = Math.min(lo, d);
        hi = Math.max(hi, d);
        touches ||= onCut(d, t, s);
        if (Math.abs(t - t0) > 3) {
          if (touches) least = Math.min(least, hi - lo);
          break;
        }
      }
    }
  return least;
}

// ---------------------------------------------------------------- trees and rocks

/**
 * Where the trees stand on a wood (the art brief on #531, and #573): in clumps of three to seven
 * that fit in a circle two and a half tiles across, 0.6 to 1.2 tiles between neighbours, with no
 * row longer than four. The clumps make thickets two trees deep or more, cut across by bays of
 * bare wash, so no line of trees one or two wide crosses the wash or rings a bare patch. A third
 * to a half of the wash is bare, in three or more patches none over half the bare, half of them
 * or more open onto the wood's edge. On the far edge trees stand on a third to a half of its
 * length, in runs of four at most two tiles or more apart, so their tops break it. A third or more
 * of the near edge has no tree within a tile of it. Up to two copses of three to seven stand
 * outside the wash within three tiles of its edge. Neighbours differ in build, and nothing stands
 * on an even pitch. `clear` says where any tree may stand, in the wash or out of it: not on a
 * path, water or the yard. Every tree in the wash has its foot inside the outline.
 * The same outline and seed always give the same trees.
 */
export function placeWood(
  outline: readonly number[],
  seed: number,
  clear: (x: number, y: number) => boolean,
): WoodPlacement {
  const random = rng(seed * 2654435761 + 97);
  const n = outline.length / 2;
  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < n; i++) {
    x0 = Math.min(x0, at(outline, i * 2));
    x1 = Math.max(x1, at(outline, i * 2));
    y0 = Math.min(y0, at(outline, i * 2 + 1));
    y1 = Math.max(y1, at(outline, i * 2 + 1));
  }
  // The wash in cells half a tile across.
  const C = 0.5;
  const gw = Math.ceil((x1 - x0) / C) + 1;
  const gh = Math.ceil((y1 - y0) / C) + 1;
  const cellX = (i: number): number => x0 + (i + 0.5) * C;
  const cellY = (j: number): number => y0 + (j + 0.5) * C;
  const inWood = new Uint8Array(gw * gh);
  const edgeDist = new Float32Array(gw * gh);
  let cells = 0;
  for (let j = 0; j < gh; j++)
    for (let i = 0; i < gw; i++) {
      const x = cellX(i);
      const y = cellY(j);
      if (!insidePoly(outline as number[], x, y)) continue;
      inWood[j * gw + i] = 1;
      edgeDist[j * gw + i] = distToLine(outline, x, y, true);
      cells++;
    }
  // How far each point of the outline faces down the plate, toward the viewer, for the copses.
  const sign = signedArea(outline) > 0 ? 1 : -1;
  const facing: number[] = [];
  for (let i = 0; i < n; i++) {
    const h = (i + n - 2) % n;
    const k = (i + 2) % n;
    const tx = at(outline, k * 2) - at(outline, h * 2);
    const ty = at(outline, k * 2 + 1) - at(outline, h * 2 + 1);
    const l = Math.hypot(tx, ty) || 1;
    // Outward normal: on a clockwise outline (y down) it is to the left of the direction.
    facing.push((sign * -tx) / l);
  }
  // The far and near edge as the rules read them: points of the outline with the wash below them
  // and not above (the far edge, which the trees' tops break) or above and not below (the near
  // edge). And how far round the outline each point is.
  const edge = new Int8Array(n);
  const arc = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const x = at(outline, i * 2);
    const y = at(outline, i * 2 + 1);
    const above = insidePoly(outline as number[], x, y - 0.6);
    const below = insidePoly(outline as number[], x, y + 0.6);
    edge[i] = below && !above ? FAR : above && !below ? NEAR : 0;
    if (i > 0)
      arc[i] =
        (arc[i - 1] as number) + Math.hypot(x - at(outline, i * 2 - 2), y - at(outline, i * 2 - 1));
  }
  const perimeter =
    (arc[n - 1] as number) +
    Math.hypot(at(outline, 0) - at(outline, n * 2 - 2), at(outline, 1) - at(outline, n * 2 - 1));
  // The outline's points in buckets a tile across, to find the far point nearest a tree.
  const bw = Math.ceil(x1 - x0) + 3;
  const bh = Math.ceil(y1 - y0) + 3;
  const buckets: number[][] = Array.from({ length: bw * bh }, () => []);
  const bucketOf = (x: number, y: number): number =>
    (Math.floor(y - y0) + 1) * bw + Math.floor(x - x0) + 1;
  for (let i = 0; i < n; i++)
    if (edge[i] === FAR) buckets[bucketOf(at(outline, i * 2), at(outline, i * 2 + 1))]?.push(i);
  /** The far point within `FAR_BAND` of (x, y) nearest it, or -1. */
  const farPoint = (x: number, y: number): number => {
    const bx = Math.floor(x - x0) + 1;
    const by = Math.floor(y - y0) + 1;
    let best = -1;
    let bd = FAR_BAND;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (bx + dx < 0 || by + dy < 0 || bx + dx >= bw || by + dy >= bh) continue;
        for (const i of buckets[(by + dy) * bw + bx + dx] as number[]) {
          const d = Math.hypot(x - at(outline, i * 2), y - at(outline, i * 2 + 1));
          if (d < bd) {
            bd = d;
            best = i;
          }
        }
      }
    return best;
  };
  /** How far a tree on the far edge stands in from its nearest far point. */
  const farDepth = (t: { x: number; y: number }): number => {
    const f = farPoint(t.x, t.y);
    return f < 0 ? FAR_BAND : Math.hypot(t.x - at(outline, f * 2), t.y - at(outline, f * 2 + 1));
  };
  // For each cell of the wash: how far it is from the far and the near edge, and its nearest
  // near point.
  const farD = new Float32Array(gw * gh).fill(99);
  const nearD = new Float32Array(gw * gh).fill(99);
  const nearOf = new Int32Array(gw * gh).fill(-1);
  const farOf = new Int32Array(gw * gh).fill(-1);
  for (let k = 0; k < gw * gh; k++) {
    if (!inWood[k]) continue;
    const x = cellX(k % gw);
    const y = cellY(Math.floor(k / gw));
    for (let i = 0; i < n; i++) {
      if (edge[i] === 0) continue;
      const d = Math.hypot(x - at(outline, i * 2), y - at(outline, i * 2 + 1));
      if (edge[i] === FAR) {
        if (d < (farD[k] as number)) {
          farD[k] = d;
          farOf[k] = i;
        }
      } else if (d < (nearD[k] as number)) {
        nearD[k] = d;
        nearOf[k] = i;
      }
    }
  }
  /** The cell of the wash half a tile in from an edge point, or -1. */
  const inward = (i: number): number => {
    const x = at(outline, i * 2);
    const y = at(outline, i * 2 + 1) + (edge[i] === FAR ? 0.5 : -0.5);
    const ci = Math.floor((x - x0) / C);
    const cj = Math.floor((y - y0) / C);
    if (ci < 0 || cj < 0 || ci >= gw || cj >= gh) return -1;
    return inWood[cj * gw + ci] ? cj * gw + ci : -1;
  };
  // How far each cell is from one end of the wood, measured through the wash, so the cuts across
  // it follow a wood that bends. The end is the cell farthest back along the wood's long axis.
  let mx = 0;
  let my = 0;
  for (let k = 0; k < gw * gh; k++)
    if (inWood[k]) {
      mx += cellX(k % gw);
      my += cellY(Math.floor(k / gw));
    }
  mx /= Math.max(1, cells);
  my /= Math.max(1, cells);
  let cxx = 0;
  let cyy = 0;
  let cxy = 0;
  for (let k = 0; k < gw * gh; k++)
    if (inWood[k]) {
      const dx = cellX(k % gw) - mx;
      const dy = cellY(Math.floor(k / gw)) - my;
      cxx += dx * dx;
      cyy += dy * dy;
      cxy += dx * dy;
    }
  const axis = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
  const along = (k: number): number =>
    (cellX(k % gw) - mx) * Math.cos(axis) + (cellY(Math.floor(k / gw)) - my) * Math.sin(axis);
  let start = -1;
  for (let k = 0; k < gw * gh; k++)
    if (inWood[k] && (start < 0 || along(k) < along(start))) start = k;
  const g = new Float32Array(gw * gh).fill(Number.POSITIVE_INFINITY);
  if (start >= 0) g[start] = 0;
  const D = C * Math.SQRT2;
  const relax = (k: number, i: number, j: number, w: number): boolean => {
    if (i < 0 || j < 0 || i >= gw || j >= gh) return false;
    const q = j * gw + i;
    if (!inWood[q] || (g[q] as number) + w >= (g[k] as number)) return false;
    g[k] = (g[q] as number) + w;
    return true;
  };
  for (let pass = 0; pass < 64; pass++) {
    let changed = false;
    for (let j = 0; j < gh; j++)
      for (let i = 0; i < gw; i++) {
        const k = j * gw + i;
        if (!inWood[k]) continue;
        if (relax(k, i - 1, j, C)) changed = true;
        if (relax(k, i - 1, j - 1, D)) changed = true;
        if (relax(k, i, j - 1, C)) changed = true;
        if (relax(k, i + 1, j - 1, D)) changed = true;
      }
    for (let j = gh - 1; j >= 0; j--)
      for (let i = gw - 1; i >= 0; i--) {
        const k = j * gw + i;
        if (!inWood[k]) continue;
        if (relax(k, i + 1, j, C)) changed = true;
        if (relax(k, i + 1, j + 1, D)) changed = true;
        if (relax(k, i, j + 1, C)) changed = true;
        if (relax(k, i - 1, j + 1, D)) changed = true;
      }
    if (!changed) break;
  }
  // A piece of wash cut off from the rest on the grid takes its place along the axis.
  let gMax = 0;
  const lowest = start >= 0 ? along(start) : 0;
  for (let k = 0; k < gw * gh; k++) {
    if (!inWood[k]) continue;
    if (!Number.isFinite(g[k] as number)) g[k] = along(k) - lowest;
    gMax = Math.max(gMax, g[k] as number);
  }
  // How wide the wood is at each distance along it, and its usual width.
  const widths = new Float64Array(Math.ceil(gMax / 0.5) + 2);
  for (let k = 0; k < gw * gh; k++)
    if (inWood[k]) {
      const b = Math.floor((g[k] as number) / 0.5);
      widths[b] = (widths[b] as number) + (C * C) / 0.5;
    }
  const widthAt = (s: number): number => widths[Math.floor(s / 0.5)] ?? 0;
  const sorted = [...widths].filter((v) => v > 0).sort((a, b) => a - b);
  const usual = sorted[Math.floor(sorted.length / 2)] ?? 1;
  // Whether (x, y) is on ground where a tree may stand, by its cell: a cell is clear if `clear`
  // holds at its middle and four corners, and a cell that is not is kept free of trees, so
  // `clear` is asked five times a cell and not again for every try at a spot.
  const cellClear = new Int8Array(gw * gh).fill(-1);
  // Corners are shared by four cells, so each is asked once.
  const cornerClear = new Int8Array((gw + 1) * (gh + 1)).fill(-1);
  const corner = (i: number, j: number): boolean => {
    const k = j * (gw + 1) + i;
    if (cornerClear[k] === -1) cornerClear[k] = clear(x0 + i * C, y0 + j * C) ? 1 : 0;
    return cornerClear[k] === 1;
  };
  const clearAt = (x: number, y: number): boolean => {
    const i = Math.floor((x - x0) / C);
    const j = Math.floor((y - y0) / C);
    if (i < 0 || j < 0 || i >= gw || j >= gh) return clear(x, y);
    const k = j * gw + i;
    if (cellClear[k] === -1)
      cellClear[k] =
        clear(x0 + (i + 0.5) * C, y0 + (j + 0.5) * C) &&
        corner(i, j) &&
        corner(i + 1, j) &&
        corner(i, j + 1) &&
        corner(i + 1, j + 1)
          ? 1
          : 0;
    return cellClear[k] === 1;
  };
  // A point in a cell whose middle is more than half a cell's diagonal inside is inside.
  const inside = (x: number, y: number): boolean => {
    const i = Math.floor((x - x0) / C);
    const j = Math.floor((y - y0) / C);
    const deep =
      i >= 0 &&
      j >= 0 &&
      i < gw &&
      j < gh &&
      inWood[j * gw + i] === 1 &&
      (edgeDist[j * gw + i] as number) > 0.36;
    return (deep || insidePoly(outline as number[], x, y)) && clearAt(x, y);
  };
  type Tree = WoodPlacement["trees"][number];

  /**
   * One layout of the wood. The wash is cut across into thickets and bare gaps along its length,
   * with the cuts bent by noise. Some gaps are closed along the far or near edge by a band of
   * thicket two to three tiles deep, so they are bays off one edge; some thickets have a bay cut
   * into them from the near edge; a long gap may hold one loose clump. Clumps fill the thickets.
   * On the far edge, trees stand only in windows a run of four long, two tiles or more apart.
   */
  const layout = (
    variant: number,
    gapScale: number,
    farScale: number,
    bridges: number,
    shrink: ReadonlySet<number>,
  ): Laying => {
    // Each part draws on its own numbers, so moving the gap lengths or the windows' spacing
    // between tries of one variant changes only what they touch.
    const rs = rng(seed * 40503 + variant * 7919 + 11);
    const pick = (a: number, b: number): number => hash(a, variant * 977 + b, seed);
    const rw = rng(seed * 31337 + variant * 613 + 3);
    const r = rng(seed * 92821 + variant * 389 + 7);
    const spans: { a: number; b: number; mass: boolean }[] = [];
    let mass0 = rs() >= 0.65;
    // A gap is as long as gives it about the area of a gap 3.8 tiles long where the wood is its
    // usual width, within 2.6 to 7 tiles, so the bare patches come out of a size.
    for (let s = -rs() * 2; s < gMax + 1; mass0 = !mass0) {
      const u = rs();
      let len = 4 + u * 2.5;
      if (!mass0) {
        const want =
          (0.85 + u * 0.3) * 3.8 * gapScale * usual * (shrink.has(spans.length) ? 0.65 : 1);
        let got = 0;
        len = 0;
        while (len < 7 * gapScale && (got < want || len < 2.6)) {
          got += widthAt(s + len) * 0.25;
          len += 0.25;
        }
      }
      spans.push({ a: s, b: s + len, mass: mass0 });
      s += len;
    }
    const mass = new Uint8Array(gw * gh);
    const gapOf = new Int16Array(gw * gh).fill(-1);
    const wobble = seed * 13 + variant * 101 + 5;
    for (let k = 0; k < gw * gh; k++) {
      if (!inWood[k]) continue;
      const v =
        (g[k] as number) +
        (noise2(cellX(k % gw) * 0.33, cellY(Math.floor(k / gw)) * 0.33, wobble) - 0.5) * 2;
      let q = 0;
      while (q < spans.length - 1 && v >= (spans[q] as { b: number }).b) q++;
      if ((spans[q] as { mass: boolean }).mass) mass[k] = 1;
      else gapOf[k] = q;
    }
    // Gaps closed along the far edge (or now and then the near), so they open off one edge only.
    // A gap long enough may hold one loose clump in its middle.
    for (const [q, sp] of spans.entries()) {
      if (sp.mass) continue;
      const u = pick(q, 1);
      const depth = 2 + pick(q, 2) * 0.8;
      const band = u < bridges ? farD : u < bridges + 0.08 ? nearD : null;
      if (band)
        for (let k = 0; k < gw * gh; k++)
          if (gapOf[k] === q && (band[k] as number) <= depth) mass[k] = 1;
      if (sp.b - sp.a < 4.5 || pick(q, 3) >= 0.5) continue;
      const mid = (sp.a + sp.b) / 2;
      const room: number[] = [];
      for (let k = 0; k < gw * gh; k++)
        if (
          gapOf[k] === q &&
          mass[k] === 0 &&
          Math.abs((g[k] as number) - mid) < 0.6 &&
          (edgeDist[k] as number) >= 1.8
        )
          room.push(k);
      const at0 = room[Math.floor(pick(q, 4) * room.length)];
      if (at0 === undefined) continue;
      const kx = cellX(at0 % gw);
      const ky = cellY(Math.floor(at0 / gw));
      for (let k = 0; k < gw * gh; k++)
        if (inWood[k] && Math.hypot(cellX(k % gw) - kx, cellY(Math.floor(k / gw)) - ky) <= 1.15)
          mass[k] = 1;
    }
    // Bays cut into a thicket from the near edge, kept off its ends.
    const nearBay = new Uint8Array(n);
    let from = 0;
    while (from < n && edge[from] === NEAR) from++;
    for (let t = 0; t < n; ) {
      const i = (from + t) % n;
      const k = inward(i);
      if (edge[i] !== NEAR || k < 0 || !mass[k]) {
        t++;
        continue;
      }
      const run: number[] = [];
      while (t < n) {
        const q = (from + t) % n;
        const kq = inward(q);
        if (edge[q] !== NEAR || kq < 0 || !mass[kq]) break;
        run.push(q);
        t++;
      }
      const pos = (q: number): number =>
        ((arc[q] as number) - (arc[run[0] as number] as number) + perimeter) % perimeter;
      const len = pos(run[run.length - 1] as number);
      const id = run[Math.floor(run.length / 2)] as number;
      if (len < 4 || pick(id, 5) >= 0.75) continue;
      const wide = Math.min(len - 2.4, Math.max(1.5, len * (0.35 + pick(id, 6) * 0.25)));
      const s0 = 1.2 + pick(id, 7) * (len - 2.4 - wide);
      for (const q of run) if (pos(q) >= s0 && pos(q) <= s0 + wide) nearBay[q] = 1;
    }
    const bayDepth = 1.3 + pick(0, 8) * 1.3;
    for (let k = 0; k < gw * gh; k++)
      if (mass[k] && (nearD[k] as number) <= bayDepth && nearBay[nearOf[k] as number]) mass[k] = 0;
    // Windows on the far edge where trees may stand on it, opened where a thicket meets it.
    const window = new Int16Array(n).fill(-1);
    let windows = 0;
    let first = -1;
    let open = -1;
    let next = rw() * 1.5;
    let begin = 0;
    while (begin < n && edge[begin] === FAR) begin++;
    for (let t = 0; t < n; t++) {
      const i = (begin + t) % n;
      const p = ((arc[i] as number) - (arc[begin % n] as number) + perimeter) % perimeter;
      if (p <= open) {
        if (edge[i] === FAR) window[i] = windows - 1;
        continue;
      }
      if (edge[i] !== FAR || p < next) continue;
      const k = inward(i);
      if (k < 0 || !mass[k]) continue;
      const wide = (1.6 + rw() * 1.4) / Math.min(1, farScale);
      if (first >= 0 && p + wide + 2.2 > perimeter + first) break;
      if (first < 0) first = p;
      open = p + wide;
      next = open + 2.2 + rw() * 1.8 * farScale;
      window[i] = windows++;
    }
    // Between the windows a thicket may be bitten back from the far edge, a bay off it.
    const guard = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if ((window[i] as number) < 0) continue;
      for (let q = 0; q < n; q++) {
        const d = Math.abs((arc[q] as number) - (arc[i] as number));
        if (Math.min(d, perimeter - d) <= 0.7) guard[q] = 1;
      }
    }
    const bite = new Float32Array(n);
    for (let t = 0; t < n; ) {
      const i = (begin + t) % n;
      const k = inward(i);
      if (edge[i] !== FAR || guard[i] || k < 0 || !mass[k]) {
        t++;
        continue;
      }
      const run: number[] = [];
      while (t < n) {
        const q = (begin + t) % n;
        const kq = inward(q);
        if (edge[q] !== FAR || guard[q] || kq < 0 || !mass[kq]) break;
        run.push(q);
        t++;
      }
      const id = run[Math.floor(run.length / 2)] as number;
      const len =
        ((arc[run[run.length - 1] as number] as number) -
          (arc[run[0] as number] as number) +
          perimeter) %
        perimeter;
      if (len < 1.2 || pick(id, 9) >= 0.55) continue;
      for (const q of run) bite[q] = 1.6 + pick(id, 10);
    }
    for (let k = 0; k < gw * gh; k++) {
      const f = farOf[k] as number;
      if (mass[k] && f >= 0 && (farD[k] as number) <= (bite[f] as number)) mass[k] = 0;
    }
    const mayStand = (x: number, y: number): boolean => {
      const ci = Math.floor((x - x0) / C);
      const cj = Math.floor((y - y0) / C);
      if (ci < 0 || cj < 0 || ci >= gw || cj >= gh || !mass[cj * gw + ci]) return false;
      const f = farPoint(x, y);
      return (f < 0 || (window[f] as number) >= 0) && inside(x, y);
    };
    // Clumps: centres two tiles or so apart through the thickets, then more wherever a thicket
    // still has a hole in it.
    const trees: Tree[] = [];
    const centre: [number, number][] = [];
    const near = new Map<number, number[]>();
    const keyOf = (x: number, y: number): number => Math.floor(y + 4) * 4096 + Math.floor(x + 4);
    /** Whether a tree stands nearer (x, y) than `min`, or than `other` if it is of another clump. */
    const crowded = (x: number, y: number, min: number, other = min, id = -1): boolean => {
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++)
          for (const q of near.get(keyOf(x, y) + dy * 4096 + dx) ?? []) {
            const t = trees[q] as Tree;
            if (Math.hypot(t.x - x, t.y - y) < (t.clump === id ? min : other)) return true;
          }
      return false;
    };
    const layClump = (cx: number, cy: number): void => {
      const count = 3 + Math.floor(r() * 5);
      // How loose the clump is: its trees stand about this far from each other.
      const loose = CLUMP_GAP[0] + 0.02 + r() ** 0.8 * 0.5;
      const id = centre.length;
      const mine: number[] = [];
      for (let tries = 0; tries < 60 && mine.length < count; tries++) {
        let tx: number;
        let ty: number;
        let d = CLUMP_GAP[0] + r() * 0.35;
        if (mine.length === 0) {
          const a = r() * Math.PI * 2;
          const off = r() * 0.3;
          tx = cx + Math.cos(a) * off;
          ty = cy + Math.sin(a) * off;
        } else {
          // Each tree stands its own distance from the clump-mate it is laid by, 0.62 to 1.15,
          // and nearer no other, so the spacing in a clump varies over the whole range.
          const m = trees[mine[Math.floor(r() * mine.length)] as number] as Tree;
          const a = r() * Math.PI * 2;
          d = Math.min(
            CLUMP_GAP[1] - 0.05,
            Math.max(CLUMP_GAP[0] + 0.02, loose + (r() - 0.5) * 0.24),
          );
          tx = m.x + Math.cos(a) * d;
          ty = m.y + Math.sin(a) * d;
        }
        if (Math.hypot(tx - cx, ty - cy) > 1.1 || !mayStand(tx, ty)) continue;
        // A clump stands a little apart from the next, so the clumps read as knots in a thicket.
        if (crowded(tx, ty, d - 0.02, Math.max(0.75 + r() * 0.3, d - 0.02), id)) continue;
        mine.push(trees.length);
        trees.push({ x: tx, y: ty, build: 0, height: 0, copse: false, clump: id });
        const key = keyOf(tx, ty);
        near.set(key, [...(near.get(key) ?? []), trees.length - 1]);
      }
      if (mine.length < 3) {
        for (const q of mine) {
          const t = trees[q] as Tree;
          const list = near.get(keyOf(t.x, t.y)) ?? [];
          near.set(
            keyOf(t.x, t.y),
            list.filter((v) => v !== q),
          );
        }
        trees.splice(mine[0] ?? trees.length);
        return;
      }
      centre.push([cx, cy]);
    };
    const order: number[] = [];
    for (let k = 0; k < gw * gh; k++) if (mass[k]) order.push(k);
    const rank = new Float32Array(gw * gh);
    for (const k of order) rank[k] = hash(k, variant, seed + 7);
    order.sort((a, b) => (rank[a] as number) - (rank[b] as number));
    const centres: [number, number][] = [];
    for (const k of order) {
      const x = cellX(k % gw);
      const y = cellY(Math.floor(k / gw));
      const apart = 1.9 + (rank[k] as number) * 0.5;
      if (centres.some(([cx, cy]) => Math.hypot(cx - x, cy - y) < apart)) continue;
      centres.push([x, y]);
      layClump(x, y);
    }
    for (const k of order) {
      const x = cellX(k % gw);
      const y = cellY(Math.floor(k / gw));
      if (!crowded(x, y, 0.95)) layClump(x, y);
    }
    // On the far edge, four trees at most to a window: the ones deepest in come out.
    const inWindow = new Map<number, number[]>();
    for (const [q, t] of trees.entries()) {
      const f = farPoint(t.x, t.y);
      if (f < 0) continue;
      const w = window[f] as number;
      inWindow.set(w, [...(inWindow.get(w) ?? []), q]);
    }
    const out = new Set<number>();
    for (const list of inWindow.values()) {
      if (list.length <= 4) continue;
      const depth = new Map(list.map((q) => [q, farDepth(trees[q] as Tree)]));
      const deepest = [...list].sort((a, b) => (depth.get(b) as number) - (depth.get(a) as number));
      for (const q of deepest.slice(0, list.length - 4)) out.add(q);
    }
    const kept = trees.filter((_, q) => !out.has(q));
    /** No row of five: where five stand in a line, one steps off it, staying in its clump. */
    const tidy = (): void => {
      settle(kept);
      breakRows(kept, r, (k, x, y) => {
        const t = kept[k] as Tree;
        const [cx, cy] = centre[t.clump] as [number, number];
        if (Math.hypot(x - cx, y - cy) > 1.25 || !mayStand(x, y)) return false;
        let mate = Number.POSITIVE_INFINITY;
        for (const [q, o] of kept.entries()) {
          if (q === k) continue;
          const d = Math.hypot(o.x - x, o.y - y);
          if (d < CLUMP_GAP[0]) return false;
          if (o.clump === t.clump) mate = Math.min(mate, d);
        }
        return mate <= CLUMP_GAP[1];
      });
      settle(kept);
    };
    tidy();
    /** How the layout stands against the rules. */
    const judge = () => {
      const m = measureBare(kept, inWood, gw, gh, C, x0, y0);
      const total = m.patches.reduce((s, p) => s + p.area, 0);
      const bays = m.patches.filter((p) =>
        p.cells.some((k) => {
          const i = k % gw;
          const j = (k - i) / gw;
          return (
            i === 0 ||
            j === 0 ||
            i === gw - 1 ||
            j === gh - 1 ||
            !inWood[k - 1] ||
            !inWood[k + 1] ||
            !inWood[k - gw] ||
            !inWood[k + gw]
          );
        }),
      ).length;
      const sides = edgeShares(outline, edge, arc, perimeter, kept);
      const share = (m.patches[0]?.area ?? 0) / Math.max(1e-6, total);
      return { m, total, bays, sides, share };
    };
    /**
     * Three to seven trees round (cx, cy) where `may` lets them stand, a clump of their own, kept
     * a little apart from every other tree. Whether it was laid.
     */
    const addClump = (cx: number, cy: number, may: (x: number, y: number) => boolean): boolean => {
      const count = 3 + Math.floor(r() * 5);
      const loose = CLUMP_GAP[0] + 0.02 + r() ** 0.8 * 0.5;
      const id = centre.length;
      const mine: Tree[] = [];
      for (let tries = 0; tries < 80 && mine.length < count; tries++) {
        const m = mine[Math.floor(r() * mine.length)];
        const a = r() * Math.PI * 2;
        const d = m
          ? Math.min(CLUMP_GAP[1] - 0.05, Math.max(CLUMP_GAP[0] + 0.02, loose + (r() - 0.5) * 0.24))
          : r() * 0.3;
        const tx = (m ? m.x : cx) + Math.cos(a) * d;
        const ty = (m ? m.y : cy) + Math.sin(a) * d;
        if (Math.hypot(tx - cx, ty - cy) > 1.1 || !may(tx, ty)) continue;
        if (mine.some((t) => Math.hypot(t.x - tx, t.y - ty) < d - 0.02)) continue;
        if (kept.some((t) => Math.hypot(t.x - tx, t.y - ty) < 0.9)) continue;
        mine.push({ x: tx, y: ty, build: 0, height: 0, copse: false, clump: id });
      }
      if (mine.length < 3) return false;
      kept.push(...mine);
      centre.push([cx, cy]);
      return true;
    };
    // Repairs, a few at most: a loose clump into a patch over its share of the bare (or when the
    // wood is too bare); a short run onto a stretch of the far edge with none near it when too
    // little of that edge has trees; and when too little is bare or the near edge is too full,
    // the clump nearest the near edge (or failing that, at a thicket's edge) comes out.
    for (let round = 0; round < 8; round++) {
      const { m, sides, share } = judge();
      const largest = m.patches[0];
      let acted = false;
      if (largest && (share > 0.46 || m.bare > 0.48)) {
        const may = (x: number, y: number): boolean => {
          const f = farPoint(x, y);
          return (f < 0 || (window[f] as number) >= 0) && inside(x, y);
        };
        acted = addClump(largest.x, largest.y, may);
      }
      if (!acted && sides.far < 0.36) {
        // The far point farthest round the outline from every tree on the far edge.
        const marks: number[] = [];
        for (const t of kept) {
          const f = farPoint(t.x, t.y);
          if (f >= 0) marks.push(arc[f] as number);
        }
        let pickI = -1;
        let room = 3.2;
        for (let i = 0; i < n; i++) {
          if (edge[i] !== FAR || inward(i) < 0) continue;
          let d = perimeter;
          for (const s of marks) {
            const e = Math.abs(s - (arc[i] as number));
            d = Math.min(d, e, perimeter - e);
          }
          if (d > room) {
            room = d;
            pickI = i;
          }
        }
        if (pickI >= 0) {
          const s0 = arc[pickI] as number;
          const may = (x: number, y: number): boolean => {
            const f = farPoint(x, y);
            if (f < 0) return inside(x, y);
            const e = Math.abs((arc[f] as number) - s0);
            return Math.min(e, perimeter - e) <= 0.9 && inside(x, y);
          };
          acted = addClump(at(outline, pickI * 2), at(outline, pickI * 2 + 1) + 0.6, may);
          if (acted) {
            // A window of its own, and four trees at most on it: the deepest come out.
            const run: number[] = [];
            for (let i = 0; i < n; i++) {
              const e = Math.abs((arc[i] as number) - s0);
              if (edge[i] === FAR && Math.min(e, perimeter - e) <= 0.9) window[i] = windows;
            }
            windows++;
            for (const [q, t] of kept.entries()) {
              const f = farPoint(t.x, t.y);
              if (f < 0) continue;
              const e = Math.abs((arc[f] as number) - s0);
              if (Math.min(e, perimeter - e) <= 0.9) run.push(q);
            }
            const depth = new Map(run.map((q) => [q, farDepth(kept[q] as Tree)]));
            run.sort((a, b) => (depth.get(b) as number) - (depth.get(a) as number));
            const drop = new Set(run.slice(0, run.length - 4));
            const left = kept.filter((_, q) => !drop.has(q));
            kept.splice(0, kept.length, ...left);
          }
        }
      }
      if (!acted && (m.bare < 0.355 || sides.nearClear < 0.36)) {
        // Score each clump with no tree on the far edge: trees within a tile of the near edge
        // count most, then trees beside the bare.
        const covered = new Set(m.bareCells);
        const score = new Map<number, number>();
        const onFar = new Set<number>();
        for (const t of kept) {
          if (farPoint(t.x, t.y) >= 0) onFar.add(t.clump);
          let s = score.get(t.clump) ?? 0;
          for (let i = 0; i < n; i++)
            if (
              edge[i] === NEAR &&
              Math.hypot(t.x - at(outline, i * 2), t.y - at(outline, i * 2 + 1)) < 1
            ) {
              s += sides.nearClear < 0.36 ? 10 : 1;
              break;
            }
          const ci = Math.floor((t.x - x0) / C);
          const cj = Math.floor((t.y - y0) / C);
          for (let dj = -3; dj <= 3; dj++)
            for (let di = -3; di <= 3; di++) if (covered.has((cj + dj) * gw + ci + di)) s += 0.01;
          score.set(t.clump, s + hash(t.clump, variant, seed + 51) * 0.001);
        }
        let worst = -1;
        let ws = 0;
        for (const [id, s] of score)
          if (!onFar.has(id) && s > ws) {
            ws = s;
            worst = id;
          }
        if (worst >= 0) {
          const left = kept.filter((t) => t.clump !== worst);
          kept.splice(0, kept.length, ...left);
          acted = true;
        }
      }
      if (!acted) break;
      tidy();
    }
    const { m, total, bays, sides, share } = judge();
    const group = largestGroup(kept, 1.3);
    const parts = [
      Math.max(0, 0.355 - m.bare) * 10 + Math.max(0, m.bare - 0.48) * 10,
      Math.max(0, 3 - m.patches.length) + Math.max(0, share - 0.46) * 5,
      Math.max(0, 0.5 - bays / Math.max(1, m.patches.length)) * 3,
      Math.max(0, 0.36 - sides.nearClear) * 5,
      Math.max(0, 0.36 - sides.far) * 5 + Math.max(0, sides.far - 0.48) * 5,
      Math.max(0, sides.run - 4),
      // Short of a rule, but a thicket that holds most of the wood is a hedge network again.
      Math.max(0, group - 0.6) * 2,
    ];
    const miss = parts.reduce((s, v) => s + v, 0);
    // The gap the largest patch lies in, when it holds more than its share of the bare.
    let big = -1;
    const largest = m.patches[0];
    if (largest && largest.area > 0.46 * total) {
      const votes = new Map<number, number>();
      for (const k of largest.cells) {
        const q = gapOf[k] as number;
        if (q >= 0) votes.set(q, (votes.get(q) ?? 0) + 1);
      }
      let most = 0;
      for (const [q, v] of votes)
        if (v > most) {
          most = v;
          big = q;
        }
    }
    return { trees: kept, miss, bare: m.bare, far: sides.far, big };
  };
  // Each variant is grown again with its gaps and far-edge windows moved toward the rules, until
  // a layout meets them; the nearest of all is kept.
  let best: Laying | null = null;
  for (let variant = 0; variant < 6 && (best?.miss ?? 1) > 0; variant++) {
    let gapScale = 1;
    let farScale = 1;
    let bridges = 0.3;
    const shrink = new Set<number>();
    for (let step = 0; step < 6; step++) {
      const L = layout(variant, gapScale, farScale, bridges, shrink);
      if (!best || L.miss < best.miss) best = L;
      if (L.miss === 0) break;
      if (L.big >= 0) shrink.add(L.big);
      if (L.bare < 0.37) gapScale *= 1.2;
      else if (L.bare > 0.47) gapScale /= 1.15;
      if (L.far < 0.36) {
        farScale *= 0.8;
        bridges = Math.min(0.6, bridges + 0.12);
      } else if (L.far > 0.48) farScale *= 1.2;
    }
  }
  const trees = (best as Laying).trees;
  let clumps = trees.reduce((most, t) => Math.max(most, t.clump + 1), 0);
  // Copses: up to two, outside the near or side edge, where the ground is clear.
  let copses = 0;
  for (let tries = 0; tries < 160 && copses < 2; tries++) {
    const i = Math.floor(random() * n);
    if ((facing[i] as number) < -0.2) continue;
    const ex = at(outline, i * 2);
    const ey = at(outline, i * 2 + 1);
    const cx = ex + (ex - (x0 + x1) / 2) * 0 + (random() - 0.5) * 0.6;
    const cy = ey + 1.6 + random() * 0.8;
    const count = 3 + Math.floor(random() * 5);
    const laid: WoodPlacement["trees"] = [];
    for (let t = 0; t < 30 && laid.length < count; t++) {
      const a = random() * Math.PI * 2;
      const r = laid.length === 0 ? 0 : 0.55 + random() * 0.6;
      const tx = cx + Math.cos(a) * r;
      const ty = cy + Math.sin(a) * r * 0.8;
      const d = distToLine(outline, tx, ty, true);
      if (insidePoly(outline as number[], tx, ty) || d < 0.6 || d > 3 || !clear(tx, ty)) continue;
      if ([...trees, ...laid].some((q) => Math.hypot(q.x - tx, q.y - ty) < 0.65)) continue;
      laid.push({ x: tx, y: ty, build: 0, height: 0, copse: true, clump: clumps });
    }
    if (laid.length >= 3) {
      trees.push(...laid);
      copses++;
      clumps++;
    }
  }
  // Builds: neighbours differ. Heights 20 to 36 px.
  for (const [k, t] of trees.entries()) {
    // Unlike every tree laid before it within a tile and a half, or failing that its nearest.
    const taken = new Set<number>();
    let nearest = -1;
    let nd = Number.POSITIVE_INFINITY;
    for (let q = 0; q < k; q++) {
      const o = trees[q] as (typeof trees)[number];
      const d = Math.hypot(o.x - t.x, o.y - t.y);
      if (d < 1.5) taken.add(o.build);
      if (d < nd) {
        nd = d;
        nearest = o.build;
      }
    }
    const b0 = Math.floor(hash(seed, k, 41) * 8);
    let b = b0;
    for (let i = 0; i < 8 && taken.has(b); i++) b = (b0 + i * 3 + 3) % 8;
    if (taken.has(b) && b === nearest) b = (b + 1) % 8;
    t.build = b;
    t.height = 20 + Math.round(hash(seed, k, 43) * 16);
  }
  const m = measureBare(trees, inWood, gw, gh, C, x0, y0);
  return { trees, bare: m.bare, patches: m.patches.map((p) => p.area) };
}

/**
 * What of a wood is bare: wash cells with no tree within a tile, which is half a crown and the gap
 * beside it. The patches are pieces of bare a tile and a half across or more, largest first, each
 * with a cell near its middle.
 */
function measureBare(
  trees: readonly { x: number; y: number; copse: boolean }[],
  inWood: Uint8Array,
  gw: number,
  gh: number,
  C: number,
  x0: number,
  y0: number,
): {
  bare: number;
  patches: BarePatch[];
  /** Every bare cell, by its index in the grid. */
  bareCells: number[];
} {
  const covered = new Uint8Array(gw * gh);
  const r = BARE_FROM;
  for (const t of trees) {
    if (t.copse) continue;
    for (let j = Math.floor((t.y - r - y0) / C); j <= Math.ceil((t.y + r - y0) / C); j++)
      for (let i = Math.floor((t.x - r - x0) / C); i <= Math.ceil((t.x + r - x0) / C); i++) {
        if (i < 0 || j < 0 || i >= gw || j >= gh) continue;
        if (Math.hypot(x0 + (i + 0.5) * C - t.x, y0 + (j + 0.5) * C - t.y) <= r)
          covered[j * gw + i] = 1;
      }
  }
  let cells = 0;
  const bareCells: number[] = [];
  for (let k = 0; k < gw * gh; k++)
    if (inWood[k]) {
      cells++;
      if (!covered[k]) bareCells.push(k);
    }
  return {
    bare: cells > 0 ? bareCells.length / cells : 0,
    patches: barePatches(inWood, covered, gw, gh, C, x0, y0),
    bareCells,
  };
}

/** A piece of bare: its area in tiles, the cell deepest inside it, and all its cells. */
interface BarePatch {
  area: number;
  x: number;
  y: number;
  cells: number[];
}

function barePatches(
  inWood: Uint8Array,
  covered: Uint8Array,
  gw: number,
  gh: number,
  C: number,
  x0: number,
  y0: number,
): BarePatch[] {
  const seen = new Uint8Array(gw * gh);
  const out: BarePatch[] = [];
  for (let k = 0; k < gw * gh; k++) {
    if (!inWood[k] || covered[k] || seen[k]) continue;
    let size = 0;
    const stack = [k];
    const members: number[] = [];
    seen[k] = 1;
    while (stack.length > 0) {
      const q = stack.pop() as number;
      size++;
      members.push(q);
      const i = q % gw;
      const j = (q - i) / gw;
      for (const [di, dj] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const ni = i + di;
        const nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue;
        const nk = nj * gw + ni;
        if (seen[nk] || !inWood[nk] || covered[nk]) continue;
        seen[nk] = 1;
        stack.push(nk);
      }
    }
    const area = size * C * C;
    if (area < 2.25) continue;
    // The cell deepest inside the patch, farthest from any cell that is not bare: where a clump
    // would split it, and where there is room for one.
    const mine = new Set(members);
    const depth = new Map<number, number>();
    let front: number[] = [];
    const steps = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const;
    for (const q of members) {
      const i = q % gw;
      const j = (q - i) / gw;
      if (
        steps.some(([di, dj]) => !mine.has((j + dj) * gw + i + di) || i + di < 0 || i + di >= gw)
      ) {
        depth.set(q, 0);
        front.push(q);
      }
    }
    let best = members[0] as number;
    for (let level = 1; front.length > 0; level++) {
      const next: number[] = [];
      for (const q of front) {
        const i = q % gw;
        const j = (q - i) / gw;
        for (const [di, dj] of steps) {
          const nk = (j + dj) * gw + i + di;
          if (!mine.has(nk) || depth.has(nk)) continue;
          depth.set(nk, level);
          next.push(nk);
          best = nk;
        }
      }
      front = next;
    }
    out.push({
      area,
      x: x0 + ((best % gw) + 0.5) * C,
      y: y0 + (Math.floor(best / gw) + 0.5) * C,
      cells: members,
    });
  }
  return out.sort((a, b) => b.area - a.area);
}

function signedArea(p: readonly number[]): number {
  let s = 0;
  const n = p.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++)
    s += at(p, j * 2) * at(p, i * 2 + 1) - at(p, i * 2) * at(p, j * 2 + 1);
  return s / 2;
}

/**
 * How far from a tree's foot the wash still counts as covered by it, in tiles: just past the edge
 * of a crown one to one and a half tiles wide.
 */
export const BARE_FROM = 0.85;

/** An edge point's side: the far edge, whose wash lies below it, or the near, whose lies above. */
const FAR = -1;
const NEAR = 1;
/** A tree within this many tiles of a far point stands on the far edge. */
const FAR_BAND = 0.9;
/** The nearest of its clump to each tree of a clump is this far, in tiles. */
const CLUMP_GAP = [0.6, 1.2] as const;

/** One layout of a wood's trees, and how far it is from the rules. */
interface Laying {
  trees: WoodPlacement["trees"];
  miss: number;
  bare: number;
  far: number;
  /** The gap the largest patch lies in, when that patch is over its share, or -1. */
  big: number;
}

/**
 * Holds every clump to its spacing: a tree further than a clump's gap from all the rest of its
 * clump comes out, and so does a clump left with fewer than three. In place.
 */
function settle(trees: WoodPlacement["trees"]): void {
  for (let guard = 0; guard < 50; guard++) {
    const members = new Map<number, number[]>();
    for (const [q, t] of trees.entries())
      members.set(t.clump, [...(members.get(t.clump) ?? []), q]);
    const out = new Set<number>();
    for (const list of members.values()) {
      if (list.length < 3) {
        for (const q of list) out.add(q);
        continue;
      }
      for (const q of list) {
        const t = trees[q] as (typeof trees)[number];
        let mate = Number.POSITIVE_INFINITY;
        for (const o of list)
          if (o !== q)
            mate = Math.min(
              mate,
              Math.hypot((trees[o] as typeof t).x - t.x, (trees[o] as typeof t).y - t.y),
            );
        if (mate > CLUMP_GAP[1]) {
          out.add(q);
          break;
        }
      }
    }
    if (out.size === 0) return;
    const kept = trees.filter((_, q) => !out.has(q));
    trees.splice(0, trees.length, ...kept);
  }
}

/** The share of the trees in the largest group of them joined at `link` tiles or nearer. */
function largestGroup(trees: readonly { x: number; y: number }[], link: number): number {
  const seen = new Uint8Array(trees.length);
  let most = 0;
  for (let s = 0; s < trees.length; s++) {
    if (seen[s]) continue;
    seen[s] = 1;
    const stack = [s];
    let size = 0;
    while (stack.length > 0) {
      const a = trees[stack.pop() as number] as { x: number; y: number };
      size++;
      for (let b = 0; b < trees.length; b++) {
        const t = trees[b] as { x: number; y: number };
        if (!seen[b] && Math.abs(t.x - a.x) <= link && Math.hypot(t.x - a.x, t.y - a.y) <= link) {
          seen[b] = 1;
          stack.push(b);
        }
      }
    }
    most = Math.max(most, size);
  }
  return trees.length > 0 ? most / trees.length : 0;
}

/**
 * The edges a layout leaves: the share of near points with no tree within a tile; the share of
 * the far edge with trees on it, each tree on it (within `FAR_BAND` of a far point) taken as a
 * crown a tile wide centred on its nearest far point; and the longest run there, trees on the far
 * edge less than two tiles apart round the outline.
 */
function edgeShares(
  outline: readonly number[],
  edge: Int8Array,
  arc: Float64Array,
  perimeter: number,
  trees: readonly { x: number; y: number; copse: boolean }[],
): { nearClear: number; far: number; run: number } {
  const n = outline.length / 2;
  let near = 0;
  let nearClear = 0;
  const marks: number[] = [];
  for (const t of trees) {
    if (t.copse) continue;
    let best = -1;
    let bd = FAR_BAND;
    for (let i = 0; i < n; i++) {
      if (edge[i] !== FAR) continue;
      const d = Math.hypot(t.x - at(outline, i * 2), t.y - at(outline, i * 2 + 1));
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    if (best >= 0) marks.push(arc[best] as number);
  }
  let far = 0;
  let farCovered = 0;
  for (let i = 0; i < n; i++) {
    if (edge[i] === NEAR) {
      near++;
      const x = at(outline, i * 2);
      const y = at(outline, i * 2 + 1);
      if (!trees.some((t) => !t.copse && Math.hypot(t.x - x, t.y - y) < 1)) nearClear++;
    } else if (edge[i] === FAR) {
      far++;
      const s = arc[i] as number;
      if (
        marks.some((m) => {
          const d = Math.abs(m - s);
          return Math.min(d, perimeter - d) <= 0.5;
        })
      )
        farCovered++;
    }
  }
  marks.sort((a, b) => a - b);
  let run = 0;
  let longest = 0;
  for (let q = 0; q < marks.length; q++) {
    run = q > 0 && (marks[q] as number) - (marks[q - 1] as number) < 2 ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  return {
    nearClear: near > 0 ? nearClear / near : 1,
    far: far > 0 ? farCovered / far : 0.4,
    run: longest,
  };
}

/**
 * Trees standing in a line a tree apart, as their indices: the first run of `min` or more found,
 * or the longest if none is that long.
 */
function rowOf(trees: readonly { x: number; y: number }[], min: number): number[] {
  let best: number[] = trees.length > 0 ? [0] : [];
  const count = trees.length;
  if (count === 0) return best;
  // Each tree's neighbours in index order, as a search of all would meet them, but only those
  // within 1.75 tiles across and down: a line's next tree is never further than 1.72 away. They
  // are found through buckets 1.75 wide, filled in index order.
  const S = 1.75;
  let mx = Number.POSITIVE_INFINITY;
  let my = Number.POSITIVE_INFINITY;
  let Mx = Number.NEGATIVE_INFINITY;
  let My = Number.NEGATIVE_INFINITY;
  for (const t of trees) {
    mx = Math.min(mx, t.x);
    my = Math.min(my, t.y);
    Mx = Math.max(Mx, t.x);
    My = Math.max(My, t.y);
  }
  const bw = Math.floor((Mx - mx) / S) + 1;
  const bh = Math.floor((My - my) / S) + 1;
  const cell = new Int32Array(count);
  const start = new Int32Array(bw * bh + 1);
  for (let k = 0; k < count; k++) {
    const t = trees[k] as { x: number; y: number };
    const c = Math.floor((t.y - my) / S) * bw + Math.floor((t.x - mx) / S);
    cell[k] = c;
    start[c + 1] = (start[c + 1] as number) + 1;
  }
  for (let c = 0; c < bw * bh; c++) start[c + 1] = (start[c + 1] as number) + (start[c] as number);
  const fill = start.slice(0, bw * bh);
  const inCell = new Int32Array(count);
  for (let k = 0; k < count; k++) {
    const c = cell[k] as number;
    inCell[fill[c] as number] = k;
    fill[c] = (fill[c] as number) + 1;
  }
  const from = new Int32Array(count + 1);
  const near: number[] = [];
  for (let k = 0; k < count; k++) {
    const t = trees[k] as { x: number; y: number };
    const c = cell[k] as number;
    const ci = c % bw;
    const cj = (c - ci) / bw;
    const mine: number[] = [];
    for (let j = Math.max(0, cj - 1); j <= Math.min(bh - 1, cj + 1); j++)
      for (let i = Math.max(0, ci - 1); i <= Math.min(bw - 1, ci + 1); i++)
        for (let p = start[j * bw + i] as number; p < (start[j * bw + i + 1] as number); p++) {
          const q = inCell[p] as number;
          const o = trees[q] as { x: number; y: number };
          if (Math.abs(o.x - t.x) <= S && Math.abs(o.y - t.y) <= S) mine.push(q);
        }
    mine.sort((p, q) => p - q);
    near.push(...mine);
    from[k + 1] = near.length;
  }
  for (let a = 0; a < count; a++)
    for (let ia = from[a] as number; ia < (from[a + 1] as number); ia++) {
      const b = near[ia] as number;
      if (a === b) continue;
      const A = trees[a] as { x: number; y: number };
      const B = trees[b] as { x: number; y: number };
      const d = Math.hypot(B.x - A.x, B.y - A.y);
      if (d < 0.4 || d > 1.7) continue;
      const ux = (B.x - A.x) / d;
      const uy = (B.y - A.y) / d;
      // Walk on along the line from B, a tree at a time.
      const run = [a, b];
      let last = B;
      let lastIndex = b;
      for (;;) {
        let next = -1;
        for (let ik = from[lastIndex] as number; ik < (from[lastIndex + 1] as number); ik++) {
          const k = near[ik] as number;
          const q = trees[k] as { x: number; y: number };
          const vx = q.x - last.x;
          const vy = q.y - last.y;
          const along = vx * ux + vy * uy;
          if (along <= 0.4 || along >= 1.7) continue;
          if (Math.abs(vx * uy - vy * ux) < 0.22 && !run.includes(k)) {
            next = k;
            break;
          }
        }
        if (next < 0 || run.length > 12) break;
        run.push(next);
        last = trees[next] as { x: number; y: number };
        lastIndex = next;
      }
      if (run.length > best.length) best = run;
      if (best.length >= min) return best;
    }
  return best;
}

/** The longest run of trees standing in a line a tree apart: five or more is a row. */
export function longestRow(trees: readonly { x: number; y: number }[]): number {
  return rowOf(trees, Number.POSITIVE_INFINITY).length;
}

/** Where five or more stand in a line, one near the middle steps off it, where `may` lets it. */
function breakRows(
  trees: { x: number; y: number }[],
  random: () => number,
  may: (index: number, x: number, y: number) => boolean,
): void {
  for (let guard = 0; guard < 400; guard++) {
    const row = rowOf(trees, 5);
    if (row.length < 5) return;
    const a = trees[row[0] as number] as { x: number; y: number };
    const b = trees[row[row.length - 1] as number] as { x: number; y: number };
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / l;
    const ny = (b.x - a.x) / l;
    const step = (0.3 + random() * 0.15) * (random() < 0.5 ? 1 : -1);
    // The middle tree steps off to one side or the other, where it may stand; failing that the
    // ones beside it try, and failing all of those the middle one is taken out.
    const mid = Math.floor(row.length / 2);
    let moved = false;
    for (const k of [mid, mid - 1, mid + 1]) {
      const q = row[k] as number;
      const t = trees[q] as { x: number; y: number };
      for (const s of [step, -step])
        if (!moved && may(q, t.x + nx * s, t.y + ny * s)) {
          t.x += nx * s;
          t.y += ny * s;
          moved = true;
        }
      if (moved) break;
    }
    if (!moved) trees.splice(row[mid] as number, 1);
  }
}

/**
 * Three to six high points along a ridge's crest, where its rocks will stand: spread unevenly
 * and kept off its ends. They lie on the crest, so the crest is drawn through them.
 */
export function ridgeHighs(crest: readonly number[], seed: number): number[] {
  const length = lengthOf(crest);
  const count = Math.max(3, Math.min(6, Math.round(length / 11 + (hash(seed, 1) - 0.5) * 1.6)));
  const out: number[] = [];
  const spots: number[] = [];
  for (let k = 0; k < count; k++) {
    const u = 0.1 + (0.8 * (k + 0.5 + (hash(seed, k, 2) - 0.5) * 0.7)) / count;
    spots.push(u * length);
  }
  let s = 0;
  let k = 0;
  for (let i = 2; i < crest.length && k < spots.length; i += 2) {
    const l = Math.hypot(at(crest, i) - at(crest, i - 2), at(crest, i + 1) - at(crest, i - 1));
    while (k < spots.length && (spots[k] as number) <= s + l) {
      const u = l > 0 ? ((spots[k] as number) - s) / l : 0;
      out.push(
        at(crest, i - 2) + (at(crest, i) - at(crest, i - 2)) * u,
        at(crest, i - 1) + (at(crest, i + 1) - at(crest, i - 1)) * u,
      );
      k++;
    }
    s += l;
  }
  return out;
}

// ---------------------------------------------------------------- the whole country

/**
 * What is laid so far, for testing where the next thing may go. `room` holds, for each cell half a
 * tile across, how far it is from the nearest thing laid less the room that thing keeps round it:
 * the strip round the yard, a tile round the water, a place's clear ground and half a tile more,
 * and two tiles round a mass. Under 0 is taken.
 */
interface Laid {
  spec: CountrySpec;
  yard: Yard;
  river: River;
  pockets: CountryPocket[];
  woods: Wood[];
  ridges: Ridge[];
  room: Float32Array;
}

/** Cells a tile, for `Laid.room`. */
const ROOM_CELLS = 2;

function roomGrid(
  spec: CountrySpec,
  yard: Yard,
  river: River,
  pockets: readonly CountryPocket[],
): Float32Array {
  const w = spec.cols * ROOM_CELLS;
  const h = spec.rows * ROOM_CELLS;
  const room = new Float32Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = (i + 0.5) / ROOM_CELLS;
      const y = (j + 0.5) / ROOM_CELLS;
      let r = yardDist(yard, x, y) - STRIP;
      const rd = riverDist(river, x, y);
      r = Math.min(r, rd.d - rd.w / 2 - 1);
      // A ford is a passage: room on both banks for the path that crosses it.
      for (const f of river.fords) r = Math.min(r, Math.hypot(f.x - x, f.y - y) - 6);
      for (const p of pockets) r = Math.min(r, Math.hypot(p.x - x, p.y - y) - CLEAR - 0.5);
      room[j * w + i] = r;
    }
  return room;
}

/** Marks a new mass in the room grid: `dist` gives how far a point is from it, 0 on or inside it. */
function takeRoom(L: Laid, box: readonly number[], dist: (x: number, y: number) => number): void {
  const w = L.spec.cols * ROOM_CELLS;
  const h = L.spec.rows * ROOM_CELLS;
  const i0 = Math.max(0, Math.floor((at(box, 0) - 6) * ROOM_CELLS));
  const j0 = Math.max(0, Math.floor((at(box, 1) - 6) * ROOM_CELLS));
  const i1 = Math.min(w - 1, Math.ceil((at(box, 2) + 6) * ROOM_CELLS));
  const j1 = Math.min(h - 1, Math.ceil((at(box, 3) + 6) * ROOM_CELLS));
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const k = j * w + i;
      const d = dist((i + 0.5) / ROOM_CELLS, (j + 0.5) / ROOM_CELLS) - 2;
      if (d < (L.room[k] as number)) L.room[k] = d;
    }
}

function boxOf(p: readonly number[]): [number, number, number, number] {
  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < p.length; i += 2) {
    x0 = Math.min(x0, at(p, i));
    x1 = Math.max(x1, at(p, i));
    y0 = Math.min(y0, at(p, i + 1));
    y1 = Math.max(y1, at(p, i + 1));
  }
  return [x0, y0, x1, y1];
}

/** Whether a closed outline crosses itself. */
export function selfCrosses(p: readonly number[]): boolean {
  const n = p.length / 2;
  const cross = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number =>
    (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  for (let i = 0; i < n; i++) {
    const i2 = (i + 1) % n;
    const ax = at(p, i * 2);
    const ay = at(p, i * 2 + 1);
    const bx = at(p, i2 * 2);
    const by = at(p, i2 * 2 + 1);
    for (let j = i + 2; j < n; j++) {
      const j2 = (j + 1) % n;
      if (j2 === i) continue;
      const cx = at(p, j * 2);
      const cy = at(p, j * 2 + 1);
      const dx = at(p, j2 * 2);
      const dy = at(p, j2 * 2 + 1);
      if (Math.max(ax, bx) < Math.min(cx, dx) || Math.max(cx, dx) < Math.min(ax, bx)) continue;
      if (Math.max(ay, by) < Math.min(cy, dy) || Math.max(cy, dy) < Math.min(ay, by)) continue;
      const d1 = cross(ax, ay, bx, by, cx, cy);
      const d2 = cross(ax, ay, bx, by, dx, dy);
      const d3 = cross(cx, cy, dx, dy, ax, ay);
      const d4 = cross(cx, cy, dx, dy, bx, by);
      if (d1 * d2 < 0 && d3 * d4 < 0) return true;
    }
  }
  return false;
}

function riverDist(river: River, x: number, y: number): { d: number; w: number; s: number } {
  let best = Number.POSITIVE_INFINITY;
  let bi = 0;
  const c = river.centre;
  for (let i = 0; i < c.length; i += 2) {
    const d = Math.hypot(x - at(c, i), y - at(c, i + 1));
    if (d < best) {
      best = d;
      bi = i / 2;
    }
  }
  return { d: best, w: at(river.width, bi), s: at(river.s, bi) };
}

/** Whether the river is under this point, and whether a ford is. */
export function waterAt(river: River, x: number, y: number, pad = 0): boolean {
  const r = riverDist(river, x, y);
  return r.d < r.w / 2 + pad;
}

function woodAt(woods: readonly Wood[], x: number, y: number, pad = 0): boolean {
  for (const w of woods) {
    if (insidePoly(w.outline, x, y)) return true;
    if (pad > 0 && distToLine(w.outline, x, y, true) < pad) return true;
  }
  return false;
}

const RIDGE_NORMALS = new WeakMap<Ridge, number[]>();

function ridgeAt(ridges: readonly Ridge[], x: number, y: number, pad = 0): boolean {
  for (const r of ridges) {
    let nrm = RIDGE_NORMALS.get(r);
    if (!nrm) {
      nrm = normals(r.crest);
      RIDGE_NORMALS.set(r, nrm);
    }
    for (let i = 0; i < r.crest.length; i += 2) {
      // The crest and the fall a tile and a half below it.
      const fx = at(r.crest, i) + at(nrm, i) * r.fall * 0.75;
      const fy = at(r.crest, i + 1) + at(nrm, i + 1) * r.fall * 0.75;
      if (Math.hypot(x - fx, y - fy) < 0.95 + pad) return true;
    }
  }
  return false;
}

/** Where nothing more may be laid: the yard and its strip, the water, places' ground and masses. */
function blockedFor(L: Laid, x: number, y: number, margin: number): boolean {
  const w = L.spec.cols * ROOM_CELLS;
  const i = Math.floor(x * ROOM_CELLS);
  const j = Math.floor(y * ROOM_CELLS);
  // Off the map is open: a mass may run on into the rim and is cut there.
  if (i < 0 || j < 0 || i >= w || j >= L.spec.rows * ROOM_CELLS) return false;
  return (L.room[j * w + i] as number) < margin;
}

/** The longest stretch of a border on which a mass may lie, as [s0, s1] along it. */
function clearRun(L: Laid, pts: readonly number[], margin: number): [number, number] {
  let best: [number, number] = [0, 0];
  let start = -1;
  let s = 0;
  for (let i = 0; i < pts.length; i += 2) {
    if (i > 0) s += Math.hypot(at(pts, i) - at(pts, i - 2), at(pts, i + 1) - at(pts, i - 1));
    const ok = !blockedFor(L, at(pts, i), at(pts, i + 1), margin);
    if (ok && start < 0) start = s;
    if ((!ok || i + 2 >= pts.length) && start >= 0) {
      if (s - start > best[1] - best[0]) best = [start, s];
      start = -1;
    }
  }
  return best;
}

/**
 * A wood along a stretch of border: the ground within its depth of the spine, as discs set a little
 * to one side and the other along it, less whatever is in the way, traced round as one outline and
 * given bays and points two to four tiles across. Built on a grid so that a spine that bends can
 * never fold the outline over itself.
 */
function woodOf(
  L: Laid,
  spine: number[],
  depth: number,
  seed: number,
  borders: number[],
): Wood | null {
  const { cols, rows } = L.spec;
  const pts = resample(spine, 0.5);
  const m = pts.length / 2;
  if (m < 8) return null;
  const nrm = normals(pts);
  const len = lengthOf(pts);
  const C = 0.25;
  const [bx0, by0, bx1, by1] = boxOf(pts);
  const pad = depth / 2 + 2;
  const gx0 = Math.max(-1, bx0 - pad);
  const gy0 = Math.max(-1, by0 - pad);
  const gw = Math.ceil((Math.min(cols + 1, bx1 + pad) - gx0) / C);
  const gh = Math.ceil((Math.min(rows + 1, by1 + pad) - gy0) / C);
  if (gw < 4 || gh < 4) return null;
  const fill = new Uint8Array(gw * gh);
  for (let k = 0; k < m; k++) {
    const u = k / (m - 1);
    const s = u * len;
    // Blunt at the ends, deeper and shallower along its length, and not even about the spine.
    const prof = (1 - Math.abs(2 * u - 1) ** 2.4) ** 0.5;
    const r = (depth / 2) * prof * (0.86 + 0.24 * noise1(s / 9, seed + 1));
    const shift = r * 0.35 * noise1(s / 11, seed + 2);
    const cx = at(pts, k * 2) + at(nrm, k * 2) * shift;
    const cy = at(pts, k * 2 + 1) + at(nrm, k * 2 + 1) * shift;
    const i0 = Math.max(0, Math.floor((cx - r - gx0) / C));
    const i1 = Math.min(gw - 1, Math.ceil((cx + r - gx0) / C));
    const j0 = Math.max(0, Math.floor((cy - r - gy0) / C));
    const j1 = Math.min(gh - 1, Math.ceil((cy + r - gy0) / C));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const x = gx0 + (i + 0.5) * C;
        const y = gy0 + (j + 0.5) * C;
        if (Math.hypot(x - cx, y - cy) <= r) fill[j * gw + i] = 1;
      }
  }
  for (let j = 0; j < gh; j++)
    for (let i = 0; i < gw; i++)
      if (fill[j * gw + i] && blockedFor(L, gx0 + (i + 0.5) * C, gy0 + (j + 0.5) * C, 0.6))
        fill[j * gw + i] = 0;
  const ring = outerRing(fill, gw, gh, gx0, gy0, C);
  if (!ring) return null;
  // The traced edge is a staircase of quarter tiles: round it off, then bays and points.
  const smoothRing = (p: number[], r: number): number[] => {
    const n = p.length / 2;
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      let sx = 0;
      let sy = 0;
      for (let k = -r; k <= r; k++) {
        const q = (i + k + n) % n;
        sx += at(p, q * 2);
        sy += at(p, q * 2 + 1);
      }
      out.push(sx / (2 * r + 1), sy / (2 * r + 1));
    }
    return out;
  };
  const even = resampleRing(smoothRing(smoothRing(ring, 4), 3), 0.4);
  const en = even.length / 2;
  const sgn = signedArea(even) > 0 ? 1 : -1;
  let outline: number[] = even;
  for (const amp of [1.15, 0.8, 0.5, 0.25]) {
    const tried: number[] = [];
    let perim = 0;
    for (let i = 0; i < en; i++) {
      const h = (i + en - 1) % en;
      const j = (i + 1) % en;
      const tx = at(even, j * 2) - at(even, h * 2);
      const ty = at(even, j * 2 + 1) - at(even, h * 2 + 1);
      const l = Math.hypot(tx, ty) || 1;
      if (i > 0)
        perim += Math.hypot(
          at(even, i * 2) - at(even, i * 2 - 2),
          at(even, i * 2 + 1) - at(even, i * 2 - 1),
        );
      // A bay or a point every two to four tiles round the edge, the points sharper than the bays.
      const v = noise1(perim / 2.1, seed + 5) * 0.72 + noise1(perim / 0.95, seed + 6) * 0.28;
      const push = (v > 0 ? v ** 0.7 : -((-v) ** 1.1)) * amp - 0.1 * amp;
      // Outward: to the left of the direction on a clockwise outline (y down).
      tried.push(
        at(even, i * 2) + ((sgn * ty) / l) * push,
        at(even, i * 2 + 1) + ((sgn * -tx) / l) * push,
      );
    }
    if (!selfCrosses(tried)) {
      outline = tried;
      break;
    }
  }
  // The country is laid out with the wood cut straight at the rim, as the layout was made; the
  // cut along the rim's bays and points is kept for when it is all laid (`rimmed`).
  const clipped = clipToRim(outline, cols, rows, seed + 9);
  if (clipped.length < 8 || selfCrosses(clipped)) return null;
  const deepest = depthOf(clipped, pts, nrm, depth);
  if (deepest < 6) return null;
  const wood: Wood = {
    outline: clipped,
    spine: pts,
    length: len,
    depth: deepest,
    borders,
    seed,
    rim: -1,
    rimIn: 0,
    place: { trees: [], bare: 0, patches: [] },
  };
  RIMMED.set(wood, rimmed(outline, cols, rows, seed));
  return wood;
}

/** How deep a wood came out: the most of it across its spine at any point along it. */
function depthOf(
  outline: readonly number[],
  pts: readonly number[],
  nrm: readonly number[],
  depth: number,
): number {
  let deepest = 0;
  for (let k = 0; k < pts.length / 2; k += 2) {
    let across = 0;
    for (const sg of [1, -1])
      for (let h = 0.25; h < depth + 2; h += 0.25) {
        const x = at(pts, k * 2) + at(nrm, k * 2) * sg * h;
        const y = at(pts, k * 2 + 1) + at(nrm, k * 2 + 1) * sg * h;
        if (insidePoly(outline as number[], x, y)) across = Math.max(across, 0) + 0.25;
        else if (h > 1) break;
      }
    deepest = Math.max(deepest, across);
  }
  return deepest;
}

/** Each wood's outline cut along the rim's bays and points, put in place once the country is laid. */
const RIMMED = new WeakMap<Wood, { outline: number[]; rim: number; rimIn: number } | null>();

/**
 * A wood's outline cut at the rim along the first of a few curves that leaves no stretch near the
 * frame lying flat along it: first none that takes in the cut, then none at all. The last few are
 * a tile deeper, for a wood whose own edge runs along the frame just inside the curve's bays. All
 * lie inside the straight cut, so nothing laid round the wood comes to be in it.
 */
function rimmed(
  outline: readonly number[],
  cols: number,
  rows: number,
  seed: number,
): { outline: number[]; rim: number; rimIn: number } | null {
  let best: { outline: number[]; rim: number; rimIn: number } | null = null;
  let flattest = Number.NEGATIVE_INFINITY;
  for (let k = 0; k < 12 && flattest < 0.6 * 11; k++) {
    const deeper = k < 8 ? 0 : 1;
    const rim = seed + 9 + k * 101;
    const tried = pullFromRim(outline, cols, rows, rim, deeper);
    if (tried.length < 8 || selfCrosses(tried)) continue;
    const atCut = rimFlat(tried, cols, rows, { seed: rim, deeper });
    const flat = Math.min(atCut, 0.6) * 10 + Math.min(rimFlat(tried, cols, rows), 0.6);
    if (flat > flattest) {
      flattest = flat;
      best = { outline: tried, rim, rimIn: deeper };
    }
  }
  return best;
}

/** A wood no deeper than fifteen tiles once its edge has its bays and points: built shallower if not. */
function woodWithin(
  L: Laid,
  spine: number[],
  depth: number,
  seed: number,
  borders: number[],
): Wood | null {
  let want = depth;
  for (let tries = 0; tries < 4; tries++) {
    const w = woodOf(L, spine, want, seed, borders);
    if (!w || w.depth <= 15) return w;
    want -= w.depth - 15 + 0.4;
  }
  return null;
}

/**
 * The outer edge of the largest piece of a filled grid, as a ring of cell corners in tiles. Where
 * two cells meet only at a corner the trace keeps them apart, so the ring never touches itself.
 */
function outerRing(
  fill: Uint8Array,
  gw: number,
  gh: number,
  gx0: number,
  gy0: number,
  C: number,
): number[] | null {
  // The largest four-connected piece.
  const piece = new Int32Array(gw * gh).fill(-1);
  let best = -1;
  let bestSize = 0;
  for (let k = 0; k < gw * gh; k++) {
    if (!fill[k] || piece[k] !== -1) continue;
    const stack = [k];
    piece[k] = k;
    let size = 0;
    while (stack.length > 0) {
      const q = stack.pop() as number;
      size++;
      const i = q % gw;
      const j = (q - i) / gw;
      for (const [di, dj] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const ni = i + di;
        const nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue;
        const nk = nj * gw + ni;
        if (!fill[nk] || piece[nk] !== -1) continue;
        piece[nk] = k;
        stack.push(nk);
      }
    }
    if (size > bestSize) {
      bestSize = size;
      best = k;
    }
  }
  if (best < 0 || bestSize < 40) return null;
  const on = (i: number, j: number): boolean =>
    i >= 0 && j >= 0 && i < gw && j < gh && piece[j * gw + i] === best;
  // Start on the piece's top edge: the first cell in reading order, its top left corner, heading east
  // with the piece on the right (y down), and turn right before straight before left.
  const first = piece.indexOf(best);
  const si = first % gw;
  const sj = (first - si) / gw;
  let x = si;
  let y = sj;
  let dx = 1;
  let dy = 0;
  const out: number[] = [];
  for (let steps = 0; steps < gw * gh * 4; steps++) {
    out.push(gx0 + x * C, gy0 + y * C);
    x += dx;
    y += dy;
    if (x === si && y === sj) break;
    // The cells ahead on the right and on the left of the next step.
    const cellOf = (ddx: number, ddy: number, right: boolean): [number, number] => {
      // For a step from (x, y) along (ddx, ddy), the cell on its right (y down) and on its left.
      if (ddx === 1) return right ? [x, y] : [x, y - 1];
      if (ddx === -1) return right ? [x - 1, y - 1] : [x - 1, y];
      if (ddy === 1) return right ? [x - 1, y] : [x, y];
      return right ? [x, y - 1] : [x - 1, y - 1];
    };
    const turns: [number, number][] = [
      [-dy, dx],
      [dx, dy],
      [dy, -dx],
    ];
    let moved = false;
    for (const [ndx, ndy] of turns) {
      const [ri, rj] = cellOf(ndx, ndy, true);
      const [li, lj] = cellOf(ndx, ndy, false);
      if (on(ri, rj) && !on(li, lj)) {
        dx = ndx;
        dy = ndy;
        moved = true;
        break;
      }
    }
    if (!moved) return null;
  }
  return out.length >= 12 ? out : null;
}

function resampleRing(ring: readonly number[], step: number): number[] {
  return resample([...ring, at(ring, 0), at(ring, 1)], step).slice(0, -2);
}

function ridgeOf(pts: number[], seed: number, borders: number[]): Ridge {
  const crest = resample(smoothLine(pts, 3, 3), 0.5);
  const nrm = normals(crest);
  // The fall is on the side facing down the plate, or east where the crest runs north and south.
  let sum = 0;
  for (let i = 0; i < nrm.length; i += 2) sum += at(nrm, i + 1) + 0.3 * at(nrm, i);
  const fall: 1 | -1 = sum >= 0 ? 1 : -1;
  return { crest, fall, length: lengthOf(crest), borders, seed, highs: ridgeHighs(crest, seed) };
}

/** The ground a mass, the river or a ridge covers, in tiles: a ridge counts as its length by 1.5. */
export function massShares(c: Pick<Country, "cols" | "rows" | "woods" | "ridges" | "river">): {
  woods: number;
  water: number;
  ridges: number;
  all: number;
} {
  const ground = c.cols * c.rows;
  const woods = c.woods.reduce((s, w) => s + polyArea(w.outline), 0);
  let water = 0;
  const r = c.river;
  for (let i = 0; i + 1 < r.s.length; i++) {
    const y = at(r.centre, i * 2 + 1);
    const x = at(r.centre, i * 2);
    if (y < 0 || y > c.rows || x < 0 || x > c.cols) continue;
    water += at(r.width, i) * 0.5;
  }
  const ridges = c.ridges.reduce((s, q) => s + q.length * 1.5, 0);
  return {
    woods: woods / ground,
    water: water / ground,
    ridges: ridges / ground,
    all: (woods + water + ridges) / ground,
  };
}

/** The sides a pocket is bounded on: each mass on its borders, the river, and the map's edge. */
export function pocketSides(c: Country, n: number): number {
  let sides = 0;
  for (const m of [...c.woods, ...c.ridges])
    if (m.borders.some((i) => (c.borders[i] as Border).a === n || (c.borders[i] as Border).b === n))
      sides++;
  let river = false;
  // Each of the map's four edges it runs along for six tiles or more is a side.
  const edges = [0, 0, 0, 0];
  const { cols, rows, district } = c;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      if (district[j * cols + i] !== n) continue;
      if (j === 0) edges[0] = (edges[0] as number) + 1;
      if (i === cols - 1) edges[1] = (edges[1] as number) + 1;
      if (j === rows - 1) edges[2] = (edges[2] as number) + 1;
      if (i === 0) edges[3] = (edges[3] as number) + 1;
      if (!river && waterAt(c.river, i + 0.5, j + 0.5, 0.8)) river = true;
    }
  return sides + (river ? 1 : 0) + edges.filter((e) => e >= 6).length;
}

/** A run of border a mass may lie along: one border, or two or three that carry on from each other. */
interface Route {
  key: number;
  borders: number[];
  pts: number[];
  length: number;
}

/**
 * Every border alone, and every chain of two or three where one border's end meets another's and
 * the line goes on nearly straight through the meeting: the long runs a ridge or a wood of forty
 * tiles needs, still lying on borders and nowhere else.
 */
function routesOf(borders: readonly Border[]): Route[] {
  interface End {
    i: number;
    end: 0 | 1;
    x: number;
    y: number;
    dx: number;
    dy: number;
  }
  const ends: End[] = [];
  for (const [i, b] of borders.entries()) {
    const n = b.pts.length / 2;
    const k = Math.min(n - 1, 8);
    for (const end of [0, 1] as const) {
      const a = end === 0 ? 0 : n - 1;
      const q = end === 0 ? k : n - 1 - k;
      const dx = at(b.pts, q * 2) - at(b.pts, a * 2);
      const dy = at(b.pts, q * 2 + 1) - at(b.pts, a * 2 + 1);
      const l = Math.hypot(dx, dy) || 1;
      ends.push({ i, end, x: at(b.pts, a * 2), y: at(b.pts, a * 2 + 1), dx: dx / l, dy: dy / l });
    }
  }
  const joins = new Map<number, End[]>();
  for (const a of ends)
    for (const b of ends) {
      if (a.i === b.i || Math.hypot(a.x - b.x, a.y - b.y) > 1.8) continue;
      if (a.dx * b.dx + a.dy * b.dy > -0.55) continue;
      const key = a.i * 2 + a.end;
      joins.set(key, [...(joins.get(key) ?? []), b]);
    }
  /** A border's points from one end to the other. */
  const oriented = (i: number, from: 0 | 1): number[] => {
    const p = (borders[i] as Border).pts;
    if (from === 0) return [...p];
    const out: number[] = [];
    for (let k = p.length - 2; k >= 0; k -= 2) out.push(at(p, k), at(p, k + 1));
    return out;
  };
  const out: Route[] = [];
  const seen = new Set<string>();
  const add = (chain: [number, 0 | 1][]): void => {
    const name = chain
      .map(([i]) => i)
      .sort((a, b) => a - b)
      .join(",");
    if (seen.has(name)) return;
    seen.add(name);
    let pts: number[] = [];
    for (const [i, from] of chain) pts = pts.concat(oriented(i, from));
    // Round off the meetings, so a run of two borders bends there and does not turn a corner.
    if (chain.length > 1) pts = smoothLine(resample(pts, 0.5), 7, 4);
    const p = resample(pts, 0.5);
    out.push({ key: out.length, borders: chain.map(([i]) => i), pts: p, length: lengthOf(p) });
  };
  for (let i = 0; i < borders.length; i++)
    for (const from of [0, 1] as const) {
      add([[i, from]]);
      for (const b of joins.get(i * 2 + (1 - from)) ?? []) {
        if (b.i === i) continue;
        const two: [number, 0 | 1][] = [
          [i, from],
          [b.i, b.end],
        ];
        add(two);
        for (const c of joins.get(b.i * 2 + (1 - b.end)) ?? []) {
          if (c.i === i || c.i === b.i) continue;
          add([...two, [c.i, c.end]]);
        }
      }
    }
  return out;
}

export function growCountry(spec: CountrySpec): Country {
  const { cols, rows, T, seed } = spec;
  const random = rng(seed * 7907 + 13);
  const ox = 20 + (1880 - cols * T) / 2;
  const oy = 20 + (1040 - rows * T) / 2;
  const city = { x: cols / 2, y: rows / 2 };
  const scale = CITY_SCALE;
  const yard = yardOf(city, scale);
  const keepOff: number[] = [];
  const k = spec.keepOff ?? [];
  for (let i = 0; i + 3 < k.length; i += 4)
    keepOff.push(
      (at(k, i) - ox) / T,
      (at(k, i + 1) - oy) / T,
      (at(k, i + 2) - ox) / T,
      (at(k, i + 3) - oy) / T,
    );
  const { river, xAt } = riverOf(spec, random);
  const { district, pockets } = districtsOf(
    spec,
    random,
    yard,
    (x, y) => riverDist(river, x, y).d - riverDist(river, x, y).w / 2,
    xAt,
    keepOff,
  );
  const borders = bordersOf(cols, rows, district);
  const L: Laid = {
    spec,
    yard,
    river,
    pockets,
    woods: [],
    ridges: [],
    room: roomGrid(spec, yard, river, pockets),
  };
  const shareNow = (): number =>
    massShares({ cols, rows, woods: L.woods, ridges: L.ridges, river }).all;
  const routes = routesOf(borders);
  const used = new Set<number>();
  const free = (r: Route): boolean => r.borders.every((i) => !used.has(i));
  const tryMass = (
    r: Route,
    kind: "wood" | "ridge",
    min: number,
    max: number,
    close = 1,
  ): boolean => {
    // `close` under 1 lets a mass come nearer to what is laid, for the second pass.
    const [s0, s1] = clearRun(L, r.pts, (kind === "wood" ? 1.2 : 0.8) * close);
    const room = s1 - s0;
    if (room < min) return false;
    // Leave a passage of four tiles or more where the stretch is long enough for one.
    const len = Math.min(max, room - (room > min + 5 ? 4 + hash(seed, r.key, 4) * 3 : 0));
    const lead = hash(seed, r.key, 5) < 0.5 ? 0 : room - len;
    const spine = cut(r.pts, s0 + lead, s0 + lead + len);
    if (kind === "ridge") {
      const ridge = ridgeOf(spine, seed * 13 + r.key, r.borders);
      L.ridges.push(ridge);
      takeRoom(L, boxOf(ridge.crest), (x, y) => distToLine(ridge.crest, x, y));
    } else {
      const depth = Math.min(15, 12 + hash(seed, r.key, 6) * 3);
      const w = woodWithin(L, spine, depth, seed * 17 + r.key, r.borders);
      if (!w || w.length < min - 1) return false;
      L.woods.push(w);
      takeRoom(L, boxOf(w.outline), (x, y) =>
        insidePoly(w.outline, x, y) ? 0 : distToLine(w.outline, x, y, true),
      );
    }
    for (const i of r.borders) used.add(i);
    return true;
  };
  // Two long masses first, on the longest runs of border: a ridge of 40 tiles or more and a wood of
  // nearly as much. Then woods and ridges on what is left until masses take a fifth of the ground.
  const weight = (r: Route): number => r.length * (0.85 + 0.3 * hash(seed, r.key, 7));
  const byLength = [...routes].sort((p, q) => weight(q) - weight(p));
  // A ridge of forty tiles or more if a run has room for one, or else the longest that fits.
  let ridged = false;
  for (const [min, close] of [
    [42, 1],
    [36, 0.6],
    [30, 0.4],
  ] as const) {
    for (const r of byLength)
      if (free(r) && tryMass(r, "ridge", min, 60, close)) {
        ridged = true;
        break;
      }
    if (ridged) break;
  }
  for (const close of [1, 0.5]) {
    let laid = false;
    for (const r of byLength)
      if (free(r) && tryMass(r, "wood", 41, 45, close)) {
        laid = true;
        break;
      }
    if (laid) break;
  }
  // Woods until masses take a fifth of the ground, as a ridge covers little of it; a second pass
  // lets them come closer to each other and to places' ground. Then a second ridge where a run
  // is left for one, and woods again.
  const woods = (upTo: number): void => {
    for (const close of [1, 0.4])
      for (const r of byLength) {
        if (shareNow() >= upTo) return;
        if (free(r)) tryMass(r, "wood", 20, 45, close);
      }
  };
  woods(0.205);
  for (const r of byLength)
    if (free(r) && r.length >= 32 && tryMass(r, "ridge", 30, 60, 0.6)) break;
  woods(0.215);
  /** The room grid laid again from what stands, after a mass is taken away. */
  const relay = (): void => {
    L.room = roomGrid(spec, yard, river, pockets);
    for (const w of L.woods)
      takeRoom(L, boxOf(w.outline), (x, y) =>
        insidePoly(w.outline, x, y) ? 0 : distToLine(w.outline, x, y, true),
      );
    for (const q of L.ridges) takeRoom(L, boxOf(q.crest), (x, y) => distToLine(q.crest, x, y));
  };
  // Still short of a fifth: the shallowest woods are grown deeper, each as deep as it has room for.
  if (shareNow() < 0.205) {
    for (const w of [...L.woods].sort((a, b) => a.depth - b.depth)) {
      if (shareNow() >= 0.205) break;
      const i = L.woods.indexOf(w);
      L.woods.splice(i, 1);
      relay();
      const deeper = woodWithin(L, w.spine, 15, w.seed, w.borders);
      L.woods.splice(i, 0, deeper && polyArea(deeper.outline) > polyArea(w.outline) ? deeper : w);
    }
    relay();
  }
  // Every pocket bounded on two sides or more: an open border of its takes a mass if it can, as
  // long as masses still take no more than a quarter of the ground.
  const country = (): Country => ({
    spec,
    cols,
    rows,
    T,
    ox,
    oy,
    city,
    cityScale: scale,
    rampFoot: [city.x + rampFoot(1)[0] * scale, city.y + rampFoot(1)[1] * scale],
    yard,
    district,
    pockets,
    borders,
    river,
    woods: L.woods,
    ridges: L.ridges,
    passages: [],
    paths: [],
    clumps: [],
  });
  for (const p of pockets) {
    if (pocketSides(country(), p.n) >= 2) continue;
    let done = false;
    for (const close of [0.3, 0])
      for (const r of byLength) {
        if (done) break;
        const touches = r.borders.some(
          (i) => (borders[i] as Border).a === p.n || (borders[i] as Border).b === p.n,
        );
        if (!touches || !free(r)) continue;
        const woodsBefore = L.woods.length;
        const ridgesBefore = L.ridges.length;
        if (!(tryMass(r, "wood", 20, 45, close) || tryMass(r, "ridge", 30, 60, close))) continue;
        if (shareNow() <= 0.25) {
          done = true;
          continue;
        }
        // Over a quarter: take it away again.
        L.woods.length = woodsBefore;
        L.ridges.length = ridgesBefore;
        for (const i of r.borders) used.delete(i);
        relay();
      }
  }
  const c = country();
  c.passages = passagesOf(c);
  c.paths = pathsOf(c, random);
  // Laid out, each wood is cut along the rim's bays and points, inside its straight cut.
  for (const w of c.woods) {
    const r = RIMMED.get(w);
    if (!r) continue;
    w.outline = r.outline;
    w.rim = r.rim;
    w.rimIn = r.rimIn;
    w.depth = depthOf(w.outline, w.spine, normals(w.spine), 15);
  }
  const near = {
    woods: c.woods.map((w) => boxOf(w.outline)),
    paths: c.paths.map((p) => boxOf(p.pts)),
  };
  for (const w of c.woods)
    w.place = placeWood(w.outline, w.seed, (x, y) => clearForTrees(c, near, x, y, w));
  c.clumps = clumpsOf(c, random);
  return c;
}

/**
 * Where a tree may stand: off paths, water, the yard, places' ground and every other mass. `near`
 * holds each wood's and path's bounding box, so the ones far from the point are passed over.
 */
function clearForTrees(
  c: Country,
  near: { woods: number[][]; paths: number[][] },
  x: number,
  y: number,
  own: Wood,
): boolean {
  if (x < RIM || y < RIM || x > c.cols - RIM || y > c.rows - RIM) return false;
  if (yardDist(c.yard, x, y) < STRIP) return false;
  for (const p of c.pockets) if (Math.hypot(p.x - x, p.y - y) < CLEAR) return false;
  const by = (box: readonly number[], pad: number): boolean =>
    x > at(box, 0) - pad && y > at(box, 1) - pad && x < at(box, 2) + pad && y < at(box, 3) + pad;
  for (const [i, p] of c.paths.entries())
    if (by(near.paths[i] as number[], 1.5) && distToLine(p.pts, x, y) < PATH_HALF + 0.6)
      return false;
  for (const [i, w] of c.woods.entries())
    if (w !== own && by(near.woods[i] as number[], 1.1) && woodAt([w], x, y, 1)) return false;
  if (waterAt(c.river, x, y, 0.6)) return false;
  if (ridgeAt(c.ridges, x, y, 0.5)) return false;
  return true;
}

export function onPath(paths: readonly Path[], x: number, y: number, pad = 0): boolean {
  for (const p of paths) if (distToLine(p.pts, x, y) < PATH_HALF + pad) return true;
  return false;
}

/** The passages: the open stretches of each border a mass does not cover, and the fords. */
function passagesOf(c: Country): Passage[] {
  const out: Passage[] = [];
  for (const b of c.borders) {
    let s = 0;
    let start = -1;
    for (let k = 0; k < b.pts.length; k += 2) {
      const x = at(b.pts, k);
      const y = at(b.pts, k + 1);
      if (k > 0) s += 0.5;
      const covered =
        woodAt(c.woods, x, y, 0.8) ||
        ridgeAt(c.ridges, x, y, 0.3) ||
        x < RIM ||
        y < RIM ||
        x > c.cols - RIM ||
        y > c.rows - RIM;
      const end = k + 2 >= b.pts.length;
      if (!covered && start < 0) start = s;
      if ((covered || end) && start >= 0) {
        if (s - start >= 3) {
          const mid = cut(b.pts, start, s);
          const m = Math.floor(mid.length / 4) * 2;
          out.push({ x: at(mid, m), y: at(mid, m + 1), ford: false });
        }
        start = -1;
      }
    }
  }
  for (const f of c.river.fords) out.push({ x: f.x, y: f.y, ford: true });
  return out;
}

// ---------------------------------------------------------------- paths

/**
 * Worn paths (docs/art.md, section 8, and the art brief on #531): routed on the tiles from the
 * ramp's foot, round the city's feet, through passages and over the river only at a ford, each
 * ending in a pocket's clear ground. Five at most leave the yard; the others fork off a path
 * eight tiles or more out. Each bends, so no run of ten tiles is straight.
 */
function pathsOf(c: Country, random: () => number): Path[] {
  const { cols, rows, city, yard } = c;
  const seed = c.spec.seed;
  const N = cols * rows;
  const blocked = new Uint8Array(N);
  const cost = new Float32Array(N);
  const feet = plantedFeet(city, c.cityScale);
  const hx = 7.8 * c.cityScale;
  const hy = 3.2 * BACK * c.cityScale;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const x = i + 0.5;
      const y = j + 0.5;
      const k = j * cols + i;
      let b =
        x < RIM + 1 ||
        y < RIM + 1 ||
        x > cols - RIM - 1 ||
        y > rows - RIM - 1 ||
        waterAt(c.river, x, y, 0.7) ||
        woodAt(c.woods, x, y, 1.1) ||
        ridgeAt(c.ridges, x, y, 0.9);
      if (Math.abs(x - city.x) < hx && Math.abs(y - city.y) < hy) b = true;
      for (const [fx, fy] of feet) if (Math.hypot(x - fx, y - fy) < 1.3) b = true;
      blocked[k] = b ? 1 : 0;
      let near = 0;
      if (woodAt(c.woods, x, y, 2.6) || ridgeAt(c.ridges, x, y, 2.4)) near = 2.5;
      cost[k] = 1 + 1.6 * noise2(x / 5, y / 5, seed + 61) + near;
    }
  // A ford is crossed bank to bank in one step.
  const fordLinks = new Map<number, number>();
  /** The water's edge on the side of the ford a bank cell is on, where a path meets it. */
  const waterEdge = new Map<number, [number, number]>();
  const fordOfCell = new Map<number, Ford>();
  const cellOf = (x: number, y: number): number => Math.floor(y) * cols + Math.floor(x);
  for (const f of c.river.fords) {
    const a = cellOf(at(f.banks, 0), at(f.banks, 1));
    const b = cellOf(at(f.banks, 2), at(f.banks, 3));
    blocked[a] = 0;
    blocked[b] = 0;
    fordLinks.set(a, b);
    fordLinks.set(b, a);
    fordOfCell.set(a, f);
    fordOfCell.set(b, f);
    // Half a path's width back from the water, so its round end comes just to the bank.
    const meet = 1.5 + PATH_HALF;
    waterEdge.set(a, [f.x - f.ax * meet, f.y - f.ay * meet]);
    waterEdge.set(b, [f.x + f.ax * meet, f.y + f.ay * meet]);
  }
  const yardCell = new Uint8Array(N);
  for (let k = 0; k < N; k++)
    // With room for the path's bends, so a fork that skirts the yard never strays into it.
    yardCell[k] = yardDist(yard, (k % cols) + 0.5, Math.floor(k / cols) + 0.5) <= 1.6 ? 1 : 0;
  /** The cheapest way from any of `from` to `to`; a fork keeps out of the yard. */
  const route = (from: number[], to: number, fork = false): number[] | null => {
    const dist = new Float32Array(N).fill(Number.POSITIVE_INFINITY);
    const prev = new Int32Array(N).fill(-1);
    const heap: [number, number][] = [];
    const push = (k: number, d: number): void => {
      heap.push([d, k]);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if ((heap[p] as [number, number])[0] <= d) break;
        heap[i] = heap[p] as [number, number];
        i = p;
      }
      heap[i] = [d, k];
    };
    const pop = (): [number, number] => {
      const top = heap[0] as [number, number];
      const last = heap.pop() as [number, number];
      if (heap.length > 0) {
        let i = 0;
        for (;;) {
          const l = i * 2 + 1;
          const r = l + 1;
          let m = i;
          const val = (q: number): number => (q === i ? last[0] : (heap[q] as [number, number])[0]);
          if (l < heap.length && val(l) < val(m)) m = l;
          if (r < heap.length && val(r) < val(m)) m = r;
          if (m === i) break;
          heap[i] = heap[m] as [number, number];
          i = m;
        }
        heap[i] = last;
      }
      return top;
    };
    const tx = to % cols;
    const ty = Math.floor(to / cols);
    for (const k of from) {
      dist[k] = 0;
      push(k, Math.hypot((k % cols) - tx, Math.floor(k / cols) - ty));
    }
    while (heap.length > 0) {
      const [, k] = pop();
      if (k === to) break;
      const i = k % cols;
      const j = (k - i) / cols;
      const dk = dist[k] as number;
      const step = (nk: number, d: number): void => {
        if (d < (dist[nk] as number)) {
          dist[nk] = d;
          prev[nk] = k;
          push(nk, d + Math.hypot((nk % cols) - tx, Math.floor(nk / cols) - ty));
        }
      };
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const ni = i + di;
          const nj = j + dj;
          if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
          const nk = nj * cols + ni;
          if (blocked[nk] || (fork && yardCell[nk])) continue;
          if (di && dj && (blocked[j * cols + ni] || blocked[nj * cols + i])) continue;
          step(nk, dk + Math.hypot(di, dj) * (((cost[k] as number) + (cost[nk] as number)) / 2));
        }
      const link = fordLinks.get(k);
      if (link !== undefined) step(link, dk + 4);
    }
    if (!Number.isFinite(dist[to] as number)) return null;
    const cellsBack: number[] = [];
    for (let k = to; k >= 0; k = prev[k] as number) cellsBack.push(k);
    return cellsBack.reverse();
  };
  // Which pockets get a path: up to five round the city, each its own way out of the yard, then
  // as many again farther out, forked off those.
  const byAngle = c.pockets
    .map((p) => ({
      p,
      a: Math.atan2(p.y - city.y, p.x - city.x),
      d: Math.hypot(p.x - city.x, p.y - city.y),
    }))
    .sort((a, b) => a.a - b.a);
  const trunkCount = Math.min(5, byAngle.length);
  const trunks: CountryPocket[] = [];
  const sector = (Math.PI * 2) / trunkCount;
  const start = random() * sector;
  for (let k = 0; k < trunkCount; k++) {
    const mid = -Math.PI + start + sector * k;
    let best: CountryPocket | null = null;
    let bd = Number.POSITIVE_INFINITY;
    for (const q of byAngle) {
      if (trunks.includes(q.p)) continue;
      let da = Math.abs(q.a - mid);
      da = Math.min(da, Math.PI * 2 - da);
      if (da > sector * 0.75) continue;
      const score = q.d + da * 20;
      if (score < bd) {
        bd = score;
        best = q.p;
      }
    }
    if (best) trunks.push(best);
  }
  const endOf = (p: CountryPocket, fromX: number, fromY: number): number => {
    // The path stops inside the clear ground, short of where the place will stand.
    const d = Math.hypot(fromX - p.x, fromY - p.y) || 1;
    return cellOf(p.x + ((fromX - p.x) / d) * 2.4, p.y + ((fromY - p.y) / d) * 2.4);
  };
  const cells: { cells: number[]; to: number; fork: boolean }[] = [];
  const onNet = new Set<number>();
  const foot = cellOf(c.rampFoot[0], c.rampFoot[1]);
  blocked[foot] = 0;
  let exits = 0;
  for (const p of trunks) {
    // From the ramp's foot, or off a path already laid inside the yard.
    const from = [
      foot,
      ...[...onNet].filter(
        (q) => yardDist(yard, (q % cols) + 0.5, Math.floor(q / cols) + 0.5) <= 0,
      ),
    ];
    const route1 = route(from, endOf(p, city.x, city.y));
    if (!route1) continue;
    // Five ways out of the yard at most: a trunk that would make a sixth, by crossing the yard's
    // edge out and back, is left for a fork to reach.
    let out = 0;
    for (let q = 1; q < route1.length; q++) {
      const at0 = route1[q - 1] as number;
      const at1 = route1[q] as number;
      const in0 = yardDist(yard, (at0 % cols) + 0.5, Math.floor(at0 / cols) + 0.5) <= 0;
      const in1 = yardDist(yard, (at1 % cols) + 0.5, Math.floor(at1 / cols) + 0.5) <= 0;
      if (in0 && !in1) out++;
    }
    if (exits + out > 5) continue;
    exits += out;
    cells.push({ cells: route1, to: p.n, fork: false });
    for (const q of route1) onNet.add(q);
  }
  // A path over each ford, to the nearest pocket across the river: off a path eight tiles or more
  // out to the near bank, then from the far bank on.
  const outFrom = (): number[] =>
    [...onNet].filter(
      (q) => yardDist(yard, (q % cols) + 0.5, Math.floor(q / cols) + 0.5) >= FORK_OUT + 0.5,
    );
  for (const f of c.river.fords) {
    const near = cellOf(at(f.banks, 2), at(f.banks, 3));
    const far = cellOf(at(f.banks, 0), at(f.banks, 1));
    const across = c.pockets
      .filter((p) => p.x < f.x - 1)
      .sort(
        (a, b) =>
          Math.hypot(a.x - at(f.banks, 0), a.y - at(f.banks, 1)) -
          Math.hypot(b.x - at(f.banks, 0), b.y - at(f.banks, 1)),
      );
    // A pocket with no path yet first, then any that can be reached from the far bank.
    const targets = [
      ...across.filter((p) => !cells.some((q) => q.to === p.n)),
      ...across.filter((p) => cells.some((q) => q.to === p.n)),
    ];
    let target: CountryPocket | null = null;
    let leg2: number[] | null = null;
    for (const p of targets) {
      leg2 = route([far], endOf(p, f.x, f.y), true);
      if (leg2) {
        target = p;
        break;
      }
    }
    if (!target || !leg2) continue;
    const from = outFrom();
    let leg1 = from.length > 0 ? route(from, near, true) : null;
    let fork = true;
    if (!leg1 && exits < 5) {
      leg1 = route([foot], near);
      fork = false;
      if (leg1) exits++;
    }
    if (!leg1) continue;
    cells.push({ cells: [...leg1, ...leg2], to: target.n, fork });
    for (const q of [...leg1, ...leg2]) onNet.add(q);
  }
  // Forks to the pockets left, farthest from any path first, while there are pockets a fork can reach.
  const left = c.pockets.filter((p) => !cells.some((q) => q.to === p.n));
  const forksWanted = Math.min(left.length, Math.round(c.pockets.length * 0.3));
  let forks = 0;
  for (const p of left.sort(
    (a, b) => Math.hypot(b.x - city.x, b.y - city.y) - Math.hypot(a.x - city.x, a.y - city.y),
  )) {
    if (forks >= forksWanted) break;
    const from = [...onNet].filter(
      (q) => yardDist(yard, (q % cols) + 0.5, Math.floor(q / cols) + 0.5) >= FORK_OUT + 0.5,
    );
    if (from.length === 0) break;
    // The fork leaves from the nearest stretch of path, as far out as it is.
    let nearest = Number.POSITIVE_INFINITY;
    for (const q of from)
      nearest = Math.min(
        nearest,
        Math.hypot((q % cols) + 0.5 - p.x, Math.floor(q / cols) + 0.5 - p.y),
      );
    if (nearest > 30) continue;
    const r = route(from, endOf(p, city.x, city.y), true);
    if (!r) continue;
    cells.push({ cells: r, to: p.n, fork: true });
    for (const q of r) onNet.add(q);
    forks++;
  }
  // Cells to bending lines; a crossing at a ford splits the path at the water.
  const out: Path[] = [];
  for (const [n, pc] of cells.entries()) {
    const pieces: number[][] = [[]];
    /** The ford each piece starts from and the one it runs to, if any. */
    const fordsAt: [Ford | null, Ford | null][] = [[null, null]];
    for (let q = 0; q < pc.cells.length; q++) {
      const k = pc.cells[q] as number;
      const prevK = q > 0 ? (pc.cells[q - 1] as number) : -1;
      if (prevK >= 0 && fordLinks.get(prevK) === k) {
        // The piece before runs on to the water's edge, and the next starts at the far one.
        const f = fordOfCell.get(prevK) as Ford;
        (pieces[pieces.length - 1] as number[]).push(...(waterEdge.get(prevK) as [number, number]));
        (fordsAt[fordsAt.length - 1] as [Ford | null, Ford | null])[1] = f;
        pieces.push([...(waterEdge.get(k) as [number, number])]);
        fordsAt.push([f, null]);
      }
      (pieces[pieces.length - 1] as number[]).push((k % cols) + 0.5, Math.floor(k / cols) + 0.5);
    }
    for (const [pi, piece] of pieces.entries()) {
      if (piece.length < 4) continue;
      const smooth = resample(smoothLine(smoothLine(piece, 2, 3), 1, 2), 0.5);
      let pts = bend(smooth, seed * 101 + n * 7 + pi);
      const [fromFord, toFord] = fordsAt[pi] as [Ford | null, Ford | null];
      if (toFord) pts = ontoBank(pts, toFord);
      if (fromFord) pts = ontoBank(reversedPts(pts), fromFord, true);
      const start: PathEnd = fromFord ? "ford" : pc.cells[0] === foot ? "ramp" : "path";
      out.push({
        pts,
        to: pc.to,
        fork: pc.fork || pi > 0,
        ends: [start, toFord ? "ford" : "pocket"],
        stones: [],
      });
    }
  }
  // A fork starts on the middle of the path it leaves, once every path is laid.
  for (const p of out)
    if (p.ends[0] === "path")
      p.pts = fromPath(
        p.pts,
        out.filter((q) => q !== p),
      );
  // A path that goes on from where another ends in its pocket: that end is a junction, not worn
  // out, and the path ends where the other leaves it, with no stub past it.
  // Where several leave near the end, it ends at the one farthest along it, so none is left off it.
  for (const p of out) {
    const n = p.pts.length;
    const ex = at(p.pts, n - 2);
    const ey = at(p.pts, n - 1);
    if (p.ends[1] !== "pocket") continue;
    let cutAt = -1;
    let to: [number, number] = [ex, ey];
    for (const q of out) {
      if (q === p || q.ends[0] !== "path") continue;
      const qx = at(q.pts, 0);
      const qy = at(q.pts, 1);
      if (Math.hypot(qx - ex, qy - ey) >= 1.5) continue;
      // Where on this path it leaves from: the nearest of its last four tiles' points.
      let k = n / 2 - 1;
      let kd = Number.POSITIVE_INFINITY;
      for (let i = Math.max(1, n / 2 - 8); i < n / 2; i++) {
        const d = Math.hypot(at(p.pts, i * 2) - qx, at(p.pts, i * 2 + 1) - qy);
        if (d < kd) {
          kd = d;
          k = i;
        }
      }
      if (k > cutAt) {
        cutAt = k;
        to = [qx, qy];
      }
    }
    if (cutAt < 0) continue;
    p.ends[1] = "path";
    p.pts = [...p.pts.slice(0, cutAt * 2), to[0], to[1]];
  }
  pathStones(c, out);
  return out;
}

/**
 * A path's last stretch brought onto a ford's bank line along the line of its stones, so the band
 * runs onto the bank at full width and stops where the stones start: the path is cut back two
 * tiles from the bank and joined to it by a curve that arrives square to the water. `back` gives
 * the path back the way round it came, for a piece that starts at the ford.
 */
function ontoBank(p: readonly number[], f: Ford, back = false): number[] {
  const n = p.length / 2;
  const ex = at(p, n * 2 - 2);
  const ey = at(p, n * 2 - 1);
  // Which bank it is on: the side of the river its end lies.
  const side = (ex - f.x) * f.ax + (ey - f.y) * f.ay > 0 ? 1 : -1;
  const bx = f.x + side * f.ax * 1.5;
  const by = f.y + side * f.ay * 1.5;
  const cx = f.x + side * f.ax * 2.7;
  const cy = f.y + side * f.ay * 2.7;
  let cutAt = n - 1;
  while (cutAt > 1 && Math.hypot(at(p, cutAt * 2) - bx, at(p, cutAt * 2 + 1) - by) < 2.2) cutAt--;
  const out = p.slice(0, cutAt * 2 + 2) as number[];
  const sx = at(p, cutAt * 2);
  const sy = at(p, cutAt * 2 + 1);
  // A quadratic curve from where it was cut, through the axis two tiles out, onto the bank line.
  const length = Math.hypot(cx - sx, cy - sy) + Math.hypot(bx - cx, by - cy);
  const steps = Math.max(3, Math.ceil(length / 0.5));
  for (let k = 1; k <= steps; k++) {
    const u = k / steps;
    out.push(
      (1 - u) ** 2 * sx + 2 * (1 - u) * u * cx + u * u * bx,
      (1 - u) ** 2 * sy + 2 * (1 - u) * u * cy + u * u * by,
    );
  }
  const even = resample(out, 0.5);
  // The last point exactly on the bank line.
  even[even.length - 2] = bx;
  even[even.length - 1] = by;
  return back ? reversedPts(even) : even;
}

/** A fork's first point moved onto the middle of the path it leaves, so its end lies in that band. */
function fromPath(p: readonly number[], laid: readonly Path[]): number[] {
  const x = at(p, 0);
  const y = at(p, 1);
  // A bent path wanders up to two tiles off the cells it was routed on.
  let best: [number, number] | null = null;
  let bd = 2.5;
  for (const q of laid)
    for (let i = 0; i < q.pts.length; i += 2) {
      const d = Math.hypot(at(q.pts, i) - x, at(q.pts, i + 1) - y);
      if (d < bd) {
        bd = d;
        best = [at(q.pts, i), at(q.pts, i + 1)];
      }
    }
  if (!best || bd < 0.05) return [...p];
  return [best[0], best[1], ...p];
}

/**
 * Stones on the paths (the look pass on #563): four to eight groups on the whole landing, of two
 * or three stones each, 0.28 to 0.42 of a tile across (4 to 6 px on the medium, in the look pass's
 * 3 to 6; at 3 px the pen closes them up), at the edge of the band. Groups keep three tiles off a
 * path's ends and five from each other.
 */
function pathStones(c: Country, paths: Path[]): void {
  const seed = c.spec.seed;
  const want = 4 + Math.floor(hash(seed, 70) * 5);
  // Every place a group could go: each path's points from three tiles in, as (path, index).
  const spots: [number, number][] = [];
  for (const [k, p] of paths.entries()) {
    const n = p.pts.length / 2;
    for (let i = 6; i < n - 6; i++) spots.push([k, i]);
  }
  const placed: [number, number][] = [];
  for (let tries = 0; tries < 400 && placed.length < want && spots.length > 0; tries++) {
    const [k, i] = spots[Math.floor(hash(seed, tries, 71) * spots.length)] as [number, number];
    const p = paths[k] as Path;
    const x = at(p.pts, i * 2);
    const y = at(p.pts, i * 2 + 1);
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 5)) continue;
    // Not where another path's band crosses, or by a ford.
    if (paths.some((q, m) => m !== k && distToLine(q.pts, x, y) < PATH_HALF * 2 + 0.5)) continue;
    if (c.river.fords.some((f) => Math.hypot(f.x - x, f.y - y) < 4)) continue;
    placed.push([x, y]);
    const side = hash(seed, tries, 72) < 0.5 ? 1 : -1;
    const count = 2 + Math.floor(hash(seed, tries, 73) * 2);
    const group: Stone[] = [];
    let along = lengthOf(p.pts.slice(0, i * 2 + 2));
    for (let j = 0; j < count; j++) {
      const r = seed * 977 + tries * 31 + j;
      const size = 0.28 + 0.135 * hash(r, 74);
      // Straddling the band's edge, a little in or out, each a little apart from the last.
      const across = side * (PATH_HALF - 0.05 + (hash(r, 75) - 0.5) * 0.3);
      const piece = cut(p.pts, Math.max(0, along - 0.3), along + 0.3);
      const k = piece.length - 2;
      const mx = (at(piece, 0) + at(piece, k)) / 2;
      const my = (at(piece, 1) + at(piece, k + 1)) / 2;
      const l = Math.hypot(at(piece, k) - at(piece, 0), at(piece, k + 1) - at(piece, 1)) || 1;
      const tx = (at(piece, k) - at(piece, 0)) / l;
      const ty = (at(piece, k + 1) - at(piece, 1)) / l;
      const sx = mx + ty * across;
      const sy = my - tx * across;
      const pts = stoneShape(size, hash(r, 76) * Math.PI, r);
      group.push({
        x: sx,
        y: sy,
        size,
        pts: pts.map((v, q) => v + (q % 2 === 0 ? sx : sy)),
        overshoot: hash(r, 77) < 0.5,
        seed: r,
      });
      along += size / 2 + 0.12 + 0.2 * hash(r, 78) + (0.28 + 0.135 * hash(r + 1, 74)) / 2;
    }
    p.stones.push(group);
  }
}

/**
 * A slow sideways wander along a path, so that no run of ten tiles is straight. It fades out at
 * both ends, so a path still meets the ramp, the path it forks from, a ford and its pocket.
 */
function bend(p: readonly number[], seed: number): number[] {
  const n = p.length / 2;
  const nrm = normals(p);
  const len = (n - 1) * 0.5;
  const out: number[] = [];
  const p1 = hash(seed, 1) * Math.PI * 2;
  const p2 = hash(seed, 2) * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const s = i * 0.5;
    const fade = Math.min(1, s / 3, (len - s) / 3);
    // Two bends of lengths that never line up, so the path is never straight for long and does
    // not wave on a beat either.
    const off =
      fade *
      (0.5 * Math.sin((2 * Math.PI * s) / 6.7 + p1) +
        0.35 * Math.sin((2 * Math.PI * s) / 10.3 + p2) +
        0.15 * noise1(s / 2, seed));
    out.push(at(p, i * 2) + at(nrm, i * 2) * off, at(p, i * 2 + 1) + at(nrm, i * 2 + 1) * off);
  }
  return out;
}

/** The longest stretch of a line that keeps within `tol` of the straight line between its ends. */
export function longestStraight(p: readonly number[], tol = 0.25): number {
  const n = p.length / 2;
  let best = 0;
  let a = 0;
  for (let b = 1; b < n; b++) {
    // Shrink from the start until a..b is straight within tol.
    for (;;) {
      const ax = at(p, a * 2);
      const ay = at(p, a * 2 + 1);
      const bx = at(p, b * 2);
      const by = at(p, b * 2 + 1);
      let ok = true;
      for (let k = a + 1; k < b && ok; k++)
        if (segDist(at(p, k * 2), at(p, k * 2 + 1), ax, ay, bx, by) > tol) ok = false;
      if (ok) break;
      a++;
    }
    let l = 0;
    for (let k = a + 1; k <= b; k++)
      l += Math.hypot(at(p, k * 2) - at(p, k * 2 - 2), at(p, k * 2 + 1) - at(p, k * 2 - 1));
    best = Math.max(best, l);
  }
  return best;
}

// ---------------------------------------------------------------- ground marks

/** Clumps of ground marks within four tiles of a mass's edge or the water, with bare ground between. */
function clumpsOf(c: Country, random: () => number): Clump[] {
  const { cols, rows } = c;
  const out: Clump[] = [];
  const ok = (x: number, y: number): boolean => {
    if (x < RIM + 0.6 || y < RIM + 0.6 || x > cols - RIM - 0.6 || y > rows - RIM - 0.6)
      return false;
    if (yardDist(c.yard, x, y) < STRIP) return false;
    if (waterAt(c.river, x, y, 0.35)) return false;
    if (woodAt(c.woods, x, y, 0.35)) return false;
    if (ridgeAt(c.ridges, x, y, 0.1)) return false;
    if (onPath(c.paths, x, y, 0.45)) return false;
    for (const p of c.pockets) if (Math.hypot(p.x - x, p.y - y) < CLEAR) return false;
    for (const f of c.river.fords) if (Math.hypot(f.x - x, f.y - y) < 3.5) return false;
    for (const q of out) if (Math.hypot(q.x - x, q.y - y) < 2.2) return false;
    return true;
  };
  const along = (
    line: readonly number[],
    closed: boolean,
    out0: (i: number) => [number, number],
    gapLo: number,
    gapHi: number,
    seed: number,
  ): void => {
    const pts = closed ? resampleRing(line, 0.5) : resample(line, 0.5);
    const n = pts.length / 2;
    let i = Math.floor(random() * (gapHi / 0.5));
    while (i < n) {
      const [nx, ny] = out0(i);
      const d = 0.6 + random() ** 1.6 * 3.2;
      const x = at(pts, i * 2) + nx * d;
      const y = at(pts, i * 2 + 1) + ny * d;
      if (ok(x, y)) {
        const count = 2 + Math.floor(random() * 4);
        const marks: Clump["marks"] = [];
        for (let m = 0; m < count; m++)
          marks.push({
            x: x + (random() - 0.5) * 1.2,
            y: y + (random() - 0.5) * 0.7,
            kind: random() < 0.75 ? 0 : 1,
            seed: seed * 97 + i * 7 + m,
          });
        out.push({ x, y, marks });
      }
      i += Math.round((gapLo + random() * (gapHi - gapLo)) / 0.5);
    }
  };
  for (const w of c.woods) {
    const ring = resampleRing(w.outline, 0.5);
    const sg = signedArea(ring) > 0 ? 1 : -1;
    const nn = ring.length / 2;
    along(
      ring,
      false,
      (i) => {
        const h = (i + nn - 1) % nn;
        const j = (i + 1) % nn;
        const tx = at(ring, j * 2) - at(ring, h * 2);
        const ty = at(ring, j * 2 + 1) - at(ring, h * 2 + 1);
        const l = Math.hypot(tx, ty) || 1;
        return [(sg * ty) / l, (sg * -tx) / l];
      },
      3,
      8,
      w.seed,
    );
  }
  for (const r of c.ridges) {
    const nrm = normals(r.crest);
    for (const side of [1, -1] as const)
      along(
        r.crest,
        false,
        (i) => [at(nrm, i * 2) * side, at(nrm, i * 2 + 1) * side],
        4,
        9,
        r.seed + (side > 0 ? 1 : 2),
      );
  }
  for (const [bank, sgn] of [
    [c.river.west, -1],
    [c.river.east, 1],
  ] as const) {
    const nrm = normals(bank);
    along(
      bank,
      false,
      (i) => [at(nrm, i * 2) * sgn, at(nrm, i * 2 + 1) * sgn],
      3,
      8,
      c.spec.seed + (sgn > 0 ? 71 : 72),
    );
  }
  return out;
}

// ---------------------------------------------------------------- what the pull request reports

/** The numbers the art brief asks for, from the country as laid. */
export function countryReport(c: Country): Record<string, unknown> {
  const shares = massShares(c);
  const woods = c.woods.map((w) => ({
    length: Math.round(w.length * 10) / 10,
    depth: Math.round(w.depth * 10) / 10,
    trees: w.place.trees.length,
    copse: w.place.trees.filter((t) => t.copse).length,
    bare: Math.round(w.place.bare * 1000) / 1000,
    patches: w.place.patches.map((a) => Math.round(a * 10) / 10),
    outline: w.outline.map(
      (v, i) => Math.round((i % 2 === 0 ? c.ox + v * c.T : c.oy + v * c.T) * 10) / 10,
    ),
  }));
  const ridges = c.ridges.map((r) => ({
    length: Math.round(r.length * 10) / 10,
    highs: r.highs.length / 2,
  }));
  const riverLength = (() => {
    let l = 0;
    const p = c.river.centre;
    for (let i = 2; i < p.length; i += 2) {
      const y = at(p, i + 1);
      if (y < 0 || y > c.rows) continue;
      l += 0.5;
    }
    return l;
  })();
  const lengths = [...c.woods.map((w) => w.length), ...c.ridges.map((r) => r.length), riverLength];
  return {
    shares: {
      woods: Math.round(shares.woods * 1000) / 1000,
      water: Math.round(shares.water * 1000) / 1000,
      ridges: Math.round(shares.ridges * 1000) / 1000,
      all: Math.round(shares.all * 1000) / 1000,
    },
    river: { length: riverLength, fords: c.river.fords.length },
    woods,
    ridges,
    over40: lengths.filter((l) => l >= 40).length,
    pockets: c.pockets.map((p) => ({ n: p.n, sides: pocketSides(c, p.n) })),
    paths: {
      count: c.paths.length,
      leaveYard: leavingYard(c),
    },
  };
}

/** How many paths cross the yard's edge on their way out. */
export function leavingYard(c: Country): number {
  let count = 0;
  for (const p of c.paths) {
    let inside = false;
    let outside = false;
    for (let i = 0; i < p.pts.length; i += 2) {
      if (yardDist(c.yard, at(p.pts, i), at(p.pts, i + 1)) <= 0) inside = true;
      else outside = true;
    }
    if (inside && outside) count++;
  }
  return count;
}
