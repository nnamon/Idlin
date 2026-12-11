// The transit frame (docs/art.md, section 12): the walking city whole, on all
// its feet, with the land moving under it. The camera is held while the city
// walks, and opens downward for a raid to take in the rig alongside.

import { CITIES, type CitySize, TICKS_PER_SECOND } from "@idlin/sim";
import type { Aim } from "./camera.ts";
import { DECK_Z, legsOf, PAD, stacksOf, TALL_TOP, towerOf } from "./city.ts";
import { DEPTH, SHEAR } from "./project.ts";
import { LIFT, reachOf, WALK_RISE } from "./walk.ts";

type Box = readonly [number, number, number, number];

/** The rule round the picture, this far in from the frame's edge (art.md, section 11). */
const RULE = 20;
/**
 * Room kept for the four corner plates, as boxes on the frame: the clock top left, the landing
 * ahead and its lines top right, the log bottom left and the counts bottom right, each a little
 * larger than the plate as lettered, so the frame does not change with their words. They sit on
 * the corners of a frame `w` by `h` (#977).
 */
export const slips = (w = 1920, h = 1080): readonly Box[] => [
  [0, 0, 360, 66],
  [w - 430, 0, w, 104],
  [0, h - 66, 780, h],
  [w - 172, h - 138, w, h],
];
/** How far below the picture's middle the middle of the deck sits, in pixels. */
const BELOW = 24;
/**
 * The furthest row south of the hull's north edge that the rig alongside stands on (rig.ts),
 * which the frame opened for a raid holds just inside its bottom rule.
 */
export const RIG_SOUTH = 20;

/** A point to hold in frame: tiles from the hull's north-west corner, and tiles up. */
export type Point3 = readonly [number, number, number];

/**
 * What the transit frame holds: every pad's outer edge at both ends of its stride with a tile
 * of ground past it, the flag on the tower and the stacks' tops, with the hull riding as it
 * walks.
 */
export function transitKeeps(size: CitySize): Point3[] {
  const reach = reachOf(size) + 0.15;
  const rise = WALK_RISE + 0.02;
  const out: Point3[] = [];
  for (const l of legsOf(size)) {
    const [fx, fy] = l.foot;
    const out1 = PAD + 1;
    const ny = l.near ? fy + out1 : fy - out1;
    out.push([fx - reach - out1, ny, 0], [fx + reach + out1, ny, 0]);
    out.push([fx - reach - out1, fy, 0], [fx + reach + out1, fy, 0]);
    out.push([fx, fy, LIFT + 0.4]);
  }
  const tw = towerOf(size);
  out.push([tw.x, tw.y, TALL_TOP + rise + 0.3]);
  for (const st of stacksOf(size)) out.push([st.x, st.y, st.top + rise + 0.2]);
  return out;
}

/** The middle of the deck, which the frame is set on: tiles from the hull's corner, and up. */
export function deckMiddle(size: CitySize): Point3 {
  const [CW, CH] = CITIES[size].hull;
  return [CW / 2, CH / 2, DECK_Z + WALK_RISE];
}

/** Where a point falls on screen with the frame set on (cx, cy, cz) at `tile` px a tile. */
function screenOf(p: Point3, c: Point3, tile: number, w: number, h: number): [number, number] {
  const u = p[0] - SHEAR * p[1] - (c[0] - SHEAR * c[1]);
  const v = DEPTH * p[1] - p[2] - (DEPTH * c[1] - c[2]);
  return [w / 2 + u * tile, h / 2 + BELOW + v * tile];
}

const inside = (x: number, y: number, b: Box): boolean =>
  x > b[0] && x < b[2] && y > b[1] && y < b[3];

/** Whether every point is inside the rule and clear of the corner plates. */
function fits(points: readonly Point3[], c: Point3, tile: number, w: number, h: number): boolean {
  const corners = slips(w, h);
  for (const p of points) {
    const [x, y] = screenOf(p, c, tile, w, h);
    if (x < RULE || x > w - RULE || y < RULE || y > h - RULE) return false;
    if (corners.some((b) => inside(x, y, b))) return false;
  }
  return true;
}

/** Each transit aim worked out, by city size and frame size, so the search runs once for each. */
const AIMS = new Map<string, Aim>();

/**
 * The transit frame for city `size` in a frame `w` by `h`: the closest camera, to a tenth of a
 * pixel a tile, that holds every one of `transitKeeps` inside the rule and clear of the corner
 * plates, with the middle of the deck a little below the middle of the picture.
 */
export function transitAim(size: CitySize, w = 1920, h = 1080): Aim {
  const key = `${size}/${w}/${h}`;
  let aim = AIMS.get(key);
  if (!aim) {
    aim = searchAim(size, w, h);
    AIMS.set(key, aim);
  }
  return { ...aim };
}

function searchAim(size: CitySize, w: number, h: number): Aim {
  const keeps = transitKeeps(size);
  const c = deckMiddle(size);
  let lo = 10;
  let hi = 120;
  while (hi - lo > 0.1) {
    const mid = (lo + hi) / 2;
    if (fits(keeps, c, mid, w, h)) lo = mid;
    else hi = mid;
  }
  return aimAt(c, lo, w, h);
}

/** The aim with point `c` at the frame's middle, BELOW pixels low, at `tile` px a tile. */
function aimAt(c: Point3, tile: number, w: number, h: number): Aim {
  void w;
  void h;
  // viewOf puts aim (x, y) on the ground at the frame's middle; the deck's middle is cz up and
  // BELOW px down from there.
  const v = DEPTH * c[1] - c[2] - BELOW / tile;
  const y = v / DEPTH;
  return { tile, x: c[0] - SHEAR * c[1] + SHEAR * y, y };
}

/** The lantern's top, which the frame keeps in place as it opens for a raid. */
export function lanternOf(size: CitySize): Point3 {
  const tw = towerOf(size);
  return [tw.x, tw.y, TALL_TOP + WALK_RISE];
}

/**
 * The frame opened for a raid: the lantern where it is in the transit frame, and the scale
 * brought down until the rig alongside, whose nearest ground is `south` rows south of the
 * hull's north edge, stands just inside the bottom rule, clear of the lower plates.
 */
export function raidAim(size: CitySize, south: number, w = 1920, h = 1080): Aim {
  const base = transitAim(size, w, h);
  const lantern = lanternOf(size);
  const [lx, ly] = screenAt(base, lantern, w, h);
  const room = h - RULE - 70 - ly;
  const span = DEPTH * south - (DEPTH * lantern[1] - lantern[2]);
  const tile = Math.min(base.tile, room / span);
  return aimThrough(lantern, lx, ly, tile, w, h);
}

/** Where a point falls on screen at an aim. */
export function screenAt(a: Aim, p: Point3, w = 1920, h = 1080): [number, number] {
  const ox = w / 2 - (a.x - SHEAR * a.y) * a.tile;
  const oy = h / 2 - DEPTH * a.y * a.tile;
  return [ox + (p[0] - SHEAR * p[1]) * a.tile, oy + (DEPTH * p[1] - p[2]) * a.tile];
}

/** The aim at `tile` px a tile that puts point `p` at screen (sx, sy). */
function aimThrough(p: Point3, sx: number, sy: number, tile: number, w: number, h: number): Aim {
  const oy = sy - (DEPTH * p[1] - p[2]) * tile;
  const ox = sx - (p[0] - SHEAR * p[1]) * tile;
  const y = (h / 2 - oy) / (DEPTH * tile);
  const x = (w / 2 - ox) / tile + SHEAR * y;
  return { tile, x, y };
}

/**
 * The aim `k` of the way (0 to 1) from the transit frame to the raid's, the scale eased in its
 * log and the lantern held where it is, so the frame opens round it.
 */
export function openAim(size: CitySize, south: number, k: number, w = 1920, h = 1080): Aim {
  const base = transitAim(size, w, h);
  if (k <= 0) return base;
  const wide = raidAim(size, south, w, h);
  const lantern = lanternOf(size);
  const [lx, ly] = screenAt(base, lantern, w, h);
  const tile = base.tile * (wide.tile / base.tile) ** Math.min(1, k);
  return aimThrough(lantern, lx, ly, tile, w, h);
}

/** Seconds the frame takes to open as the rig comes up, and to close after it has cast off. */
export const OPEN_SECONDS = 7;
export const CLOSE_SECONDS = 4;

/** Smoothstep from 0 to 1 over [a, b]. */
export const smooth = (a: number, b: number, x: number): number => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/**
 * How far open the frame is for a raid, 0 to 1, at `t` seconds: opening over OPEN_SECONDS from
 * `from` seconds, eased at both ends, and closing over CLOSE_SECONDS from `ended` seconds.
 */
export function openBy(t: number, from: number, ended: number | null): number {
  const open = smooth(from, from + OPEN_SECONDS, t);
  return ended === null ? open : open * (1 - smooth(ended, ended + CLOSE_SECONDS, t));
}

/** A tick in seconds. */
export const TICK = 1 / TICKS_PER_SECOND;

/** The citizen heights section 5 gives transit by the camera: pixels a tile, then pixels tall. */
const SIZES: readonly (readonly [number, number])[] = [
  [17, 40],
  [23, 46],
  [31, 58],
  [47, 76],
  [66, 96],
  [100, 120],
];

/**
 * A citizen's height in transit at `tile` pixels a tile with `aboard` citizens aboard (art.md,
 * section 5): on the straight line between the table's columns, 40 px under the first and 120
 * past the last; with over 40 aboard, 0.85 of a tile, at least 40 px and at most 76.
 */
export function transitPx(tile: number, aboard: number): number {
  if (aboard > 40) return Math.round(Math.max(40, Math.min(76, 0.85 * tile)));
  const first = SIZES[0] as readonly [number, number];
  const last = SIZES[SIZES.length - 1] as readonly [number, number];
  if (tile <= first[0]) return first[1];
  if (tile >= last[0]) return last[1];
  for (let i = 1; i < SIZES.length; i++) {
    const [t1, p1] = SIZES[i] as readonly [number, number];
    const [t0, p0] = SIZES[i - 1] as readonly [number, number];
    if (tile <= t1) return Math.round(p0 + ((p1 - p0) * (tile - t0)) / (t1 - t0));
  }
  return last[1];
}

/**
 * Seconds the camera takes from the transit frame to the landing's after the plant, by city size
 * (art.md, section 12: the same pace for both), and back to the deck after lift-off.
 */
export const PLANT_SECONDS: Readonly<Record<CitySize, number>> = { 1: 8, 2: 9 };
export const LIFT_SECONDS = 4;

/**
 * Under `?3d`, the night the city lifts off in stays over the land in transit for NIGHT_SECONDS
 * and then lifts over DAWN_SECONDS. The next plant is at least 180 seconds after lift-off (the
 * next cycle's 0:00 is at lift-off or later, and the legs plant 1,800 ticks after it), so the
 * land is in day well before it.
 */
export const NIGHT_SECONDS = 10;
export const DAWN_SECONDS = 60;

/** How much of the night is left `ticks` after lift-off (fractions allowed), 1 to 0. */
export function nightAfter(ticks: number): number {
  const u = (ticks - NIGHT_SECONDS * TICKS_PER_SECOND) / (DAWN_SECONDS * TICKS_PER_SECOND);
  const k = Math.max(0, Math.min(1, u));
  return 1 - k * k * (3 - 2 * k);
}

/** An ease from 0 to 1 with no speed and no acceleration at either end (smootherstep). */
export const easeMove = (k: number): number => {
  const u = Math.max(0, Math.min(1, k));
  return u * u * u * (u * (u * 6 - 15) + 10);
};

/** The aim `k` of the way from `a` to `b`: the scale in its log, the middle on the straight. */
export function blendAim(a: Aim, b: Aim, k: number): Aim {
  if (k <= 0) return a;
  if (k >= 1) return b;
  return {
    tile: Math.exp(Math.log(a.tile) + (Math.log(b.tile) - Math.log(a.tile)) * k),
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k,
  };
}

/**
 * A citizen's height `k` of the way from `from` to `to` px across a camera move, in the scale's
 * log as the camera has it, in steps of 2 px so a new size is baked every few frames rather than
 * on every one.
 */
export function movePx(from: number, to: number, k: number): number {
  const u = Math.max(0, Math.min(1, k));
  const px = Math.exp(Math.log(from) + (Math.log(to) - Math.log(from)) * u);
  return 2 * Math.round(px / 2);
}
