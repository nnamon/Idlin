// A citizen covered by monsters on the 3D landing (#979). Where a monster's body covers a
// citizen from the camera, the covered part shows through it as a flat silhouette in the
// citizen's dyes (landing.ts, citizen.ts). This file holds what decides whether it shows: each
// figure's outline on screen, the share of a citizen's outline under monsters nearer the camera,
// and a switch per citizen that comes on at a fifth covered and goes off well under it, so it
// doesn't blink as a monster steps past.

import { DEPTH, SHEAR } from "../landing/project.ts";
import { along } from "./camera.ts";

/**
 * The stencil bits the landing's passes share. MON: a monster is the nearest opaque thing here.
 * BLOWN: a blow was drawn here, in front of what it passes. DONE: a silhouette has been laid here.
 * SEEN: a citizen passed the depth test here, so the covered pass leaves it (citizen.ts).
 */
export const STENCIL = { MON: 1, BLOWN: 2, DONE: 4, SEEN: 8 } as const;

/** How much of a silhouette's dye is laid over the monster in front of it. */
export const THROUGH_ALPHA = 0.6;

/** Rows an outline is cut into, over the figure's height on screen. */
export const ROWS = 16;

/**
 * A figure as the cabinet projection shows it, standing at the origin: for each row down the
 * screen, the leftmost and rightmost point of the figure in it. Units are the geometry's (a
 * citizen's height is one); `top` is the first row's upper edge and rows are `step` apart, both
 * screen-down from the feet. An empty row has `lo` over `hi`.
 */
export interface Outline {
  readonly top: number;
  readonly step: number;
  readonly lo: Float32Array;
  readonly hi: Float32Array;
}

/** A point of three's axes (X east, Y up, Z south) on screen, in its units: right and down. */
const sx = (x: number, z: number): number => x - SHEAR * z;
const sy = (y: number, z: number): number => DEPTH * z - y;

/**
 * The outline of a geometry's triangles (`position` as x, y, z triples, `index` over them or
 * none). Each edge is walked in steps of half a row, so a long thin part (a spear's shaft) fills
 * every row it crosses.
 */
export function outlineOf(position: ArrayLike<number>, index?: ArrayLike<number> | null): Outline {
  const n = position.length / 3;
  let y0 = Number.POSITIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < n; i++) {
    const v = sy(position[i * 3 + 1] as number, position[i * 3 + 2] as number);
    y0 = Math.min(y0, v);
    y1 = Math.max(y1, v);
  }
  const lo = new Float32Array(ROWS).fill(Number.POSITIVE_INFINITY);
  const hi = new Float32Array(ROWS).fill(Number.NEGATIVE_INFINITY);
  if (!(y1 > y0)) return { top: 0, step: 1, lo, hi };
  const step = (y1 - y0) / ROWS;
  const put = (x: number, y: number): void => {
    const r = Math.min(ROWS - 1, Math.max(0, Math.floor((y - y0) / step)));
    if (x < (lo[r] as number)) lo[r] = x;
    if (x > (hi[r] as number)) hi[r] = x;
  };
  const edge = (a: number, b: number): void => {
    const ax = sx(position[a * 3] as number, position[a * 3 + 2] as number);
    const ay = sy(position[a * 3 + 1] as number, position[a * 3 + 2] as number);
    const bx = sx(position[b * 3] as number, position[b * 3 + 2] as number);
    const by = sy(position[b * 3 + 1] as number, position[b * 3 + 2] as number);
    const k = Math.max(1, Math.ceil(Math.abs(by - ay) / (step / 2)));
    for (let j = 0; j <= k; j++) put(ax + ((bx - ax) * j) / k, ay + ((by - ay) * j) / k);
  };
  const tris = index ? index.length / 3 : n / 3;
  for (let t = 0; t < tris; t++) {
    const a = index ? (index[t * 3] as number) : t * 3;
    const b = index ? (index[t * 3 + 1] as number) : t * 3 + 1;
    const c = index ? (index[t * 3 + 2] as number) : t * 3 + 2;
    edge(a, b);
    edge(b, c);
    edge(c, a);
  }
  return { top: y0, step, lo, hi };
}

/** A figure laid this frame: its feet in tiles east, south and up, and its size in tiles. */
export interface Laid {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Tiles to one unit of its outline. */
  readonly k: number;
  readonly outline: Outline;
}

/** How near the camera a figure's feet are: further along the projection is nearer. */
const nearness = (f: Laid): number => along(f.x, f.z, f.y);

/** Samples across each row of a citizen's outline. */
const ACROSS = 8;

/**
 * The share of a citizen's outline, by area on screen, under the outlines of the monsters whose
 * feet are nearer the camera than its own. Monsters behind it are drawn behind it and don't count.
 */
export function coveredShare(c: Laid, monsters: readonly Laid[]): number {
  const near = nearness(c);
  const cb = boxOf(c);
  const front = monsters.filter((m) => {
    if (!(nearness(m) > near)) return false;
    const b = boxOf(m);
    return b[0] < cb[2] && b[2] > cb[0] && b[1] < cb[3] && b[3] > cb[1];
  });
  if (front.length === 0) return 0;
  // Everyone's outline on the same screen, in tiles: right and down from the frame's origin.
  const ox = sx(c.x, c.y);
  const oy = sy(c.z, c.y);
  let all = 0;
  let under = 0;
  const o = c.outline;
  for (let r = 0; r < ROWS; r++) {
    const l = o.lo[r] as number;
    const h = o.hi[r] as number;
    if (!(h >= l)) continue;
    const w = (h - l) * c.k;
    const y = oy + (o.top + (r + 0.5) * o.step) * c.k;
    for (let i = 0; i < ACROSS; i++) {
      const x = ox + (l + ((i + 0.5) / ACROSS) * (h - l)) * c.k;
      all += w;
      if (front.some((m) => inside(m, x, y))) under += w;
    }
  }
  return all > 0 ? under / all : 0;
}

/** A laid figure's box on screen, in tiles from the frame's origin. */
function boxOf(f: Laid): [number, number, number, number] {
  const o = f.outline;
  let l = Number.POSITIVE_INFINITY;
  let h = Number.NEGATIVE_INFINITY;
  for (let r = 0; r < ROWS; r++) {
    l = Math.min(l, o.lo[r] as number);
    h = Math.max(h, o.hi[r] as number);
  }
  const x = sx(f.x, f.y);
  const y = sy(f.z, f.y);
  return [x + l * f.k, y + o.top * f.k, x + h * f.k, y + (o.top + ROWS * o.step) * f.k];
}

/** Whether a screen point, in tiles from the frame's origin, is inside a laid figure's outline. */
function inside(m: Laid, x: number, y: number): boolean {
  const o = m.outline;
  const r = Math.floor(((y - sy(m.z, m.y)) / m.k - o.top) / o.step);
  if (r < 0 || r >= ROWS) return false;
  const u = (x - sx(m.x, m.y)) / m.k;
  return u >= (o.lo[r] as number) && u <= (o.hi[r] as number);
}

/**
 * A laid figure's outline as a closed ring on screen, in the view's pixels: down its left side
 * and back up its right, past its empty rows.
 */
export function ringOf(
  f: Laid,
  view: { readonly tile: number; readonly ox: number; readonly oy: number },
): Float32Array {
  const o = f.outline;
  const left: number[] = [];
  const right: number[] = [];
  const px = view.ox + sx(f.x, f.y) * view.tile;
  const py = view.oy + sy(f.z, f.y) * view.tile;
  const k = f.k * view.tile;
  for (let r = 0; r < ROWS; r++) {
    const l = o.lo[r] as number;
    const h = o.hi[r] as number;
    if (!(h >= l)) continue;
    for (const e of [0, 1]) {
      const y = py + (o.top + (r + e) * o.step) * k;
      left.push(px + l * k, y);
      right.push(px + h * k, y);
    }
  }
  const out = new Float32Array(left.length + right.length);
  out.set(left);
  for (let i = right.length - 2, j = left.length; i >= 0; i -= 2, j += 2) {
    out[j] = right[i] as number;
    out[j + 1] = right[i + 1] as number;
  }
  return out;
}

/** Whether a ring's bounds meet a box (x0, y0, x1, y1), both on screen. */
export function ringMeets(ring: Float32Array, box: readonly number[]): boolean {
  if (ring.length < 6) return false;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < ring.length; i += 2) {
    const x = ring[i] as number;
    const y = ring[i + 1] as number;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  return (
    x0 < (box[2] as number) &&
    x1 > (box[0] as number) &&
    y0 < (box[3] as number) &&
    y1 > (box[1] as number)
  );
}

/** The share a citizen comes to show through at, and the share it stops under. */
export const SHOW_AT = 0.2;
export const HIDE_UNDER = 0.12;

/**
 * Ticks the other state must hold before a citizen switches. A blow's push, or a body turning,
 * can move the share across both marks for a frame or two; the capture saw a citizen come on
 * for one frame without it.
 */
export const HOLD = 2;

/**
 * Which citizens show through, frame by frame. A citizen comes on at SHOW_AT covered and goes off
 * under HIDE_UNDER, so a share wobbling between the two as a monster steps or a blow swings
 * leaves it as it was, and it switches only once the other state has held for HOLD ticks. It
 * switches in one frame and never fades.
 */
export class Through {
  private on = new Set<number>();
  /** Since when, in ticks, a citizen has wanted the state it isn't in. */
  private wants = new Map<number, number>();
  private seen = new Set<number>();
  /** The citizens laid in the frame before. */
  private known = new Set<number>();
  /** Times any citizen has come on or gone off, for the capture's flicker count. */
  flips = 0;

  begin(): void {
    this.seen = new Set();
  }

  /**
   * Whether citizen `id`, `share` of it covered, shows through at `t` ticks. A citizen not laid
   * in the frame before (a page just opened, or one just down the ramp) starts as its share says.
   */
  show(id: number, share: number, t: number): boolean {
    this.seen.add(id);
    if (!this.known.has(id)) {
      this.wants.delete(id);
      if (share >= SHOW_AT) this.on.add(id);
      return share >= SHOW_AT;
    }
    const was = this.on.has(id);
    const want = was ? share >= HIDE_UNDER : share >= SHOW_AT;
    if (want === was) {
      this.wants.delete(id);
      return was;
    }
    // Time running back (a page run on from a snapshot) starts the wait again.
    const since = Math.min(this.wants.get(id) ?? t, t);
    if (t - since < HOLD) {
      this.wants.set(id, since);
      return was;
    }
    this.wants.delete(id);
    this.flips++;
    if (want) this.on.add(id);
    else this.on.delete(id);
    return want;
  }

  /** Ends a frame: a citizen not laid in it is forgotten, and comes on afresh when it is back. */
  end(): void {
    for (const id of this.on) if (!this.seen.has(id)) this.on.delete(id);
    for (const id of this.wants.keys()) if (!this.seen.has(id)) this.wants.delete(id);
    this.known = this.seen;
  }

  /** The citizens showing through now. */
  showing(): number[] {
    return [...this.on].sort((a, b) => a - b);
  }
}
