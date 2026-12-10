// Where a citizen on the landing is drawn among fights (#900, #913). Figures are
// drawn 40 px tall at every zoom, and a fight is seen at 10 to 32 px a tile, so
// a hound beside a citizen covers four or five tiles of ground while the sim
// has it on one, and a striker drawn on its own tile stands inside it. Each
// tick every citizen on the ground, standing, fighting, walking or down, whose
// figure (a lying box for the downed) lies over a monster's body or another
// citizen is moved off its place: to the nearest spot where its figure is clear
// of the bodies round it, of the citizens placed before it, and of those who
// aren't placed (workers, helpers and takers). Nearest means nearest to where
// it is drawn now, so one who falls lies where it fell unless that is on a
// body. The
// spots tried lie along sixteen ways out from its place, up to FAR px, which is
// far enough to reach the rim of the densest heap. A citizen standing or
// fighting holds the spot it is drawn on while that stays clear, whether or not
// it is still fighting, so spots keep from blow to blow and nobody slides back
// when a fight ends. It takes a clear spot within LOCAL px first, so it never
// sets off across a heap while there is room nearer. A striker also keeps
// within TOUCH px of what it strikes, so its blow reaches: a held spot out of
// reach is given up for one nearer, up to LOCAL px a tick closer, and where no
// clear spot is in reach it wades in among the bodies, with at most WADE of its
// figure over those nearer than it. Citizens stand two thirds of a drawn
// figure apart, and no figure's feet rest on a monster's back. A walker holds
// nothing: it goes back to its path once that is clear, and while it is
// covered keeps to the side of a body it stepped to. Those holding spots are placed
// first, then the rest, each group in id order. With nothing clear within FAR,
// a citizen takes the spot that overlaps least, for the least move. Pure, so
// the tests can check it.

import { FIGURE_PX } from "./camera.ts";
import type { Box } from "./plates.ts";

/** The farthest a citizen is moved off its place, in px: out to the rim of a dense heap. */
export const FAR = 160;
/**
 * The nearest a spot is to a citizen's place, in px, and the ways out tried. With nothing clear,
 * spots are scored every two steps along each way.
 */
const STEP = 2;
const WAYS = 16;
/** The gap a clear spot leaves to the box it is next to, in px. */
const EDGE = 0.5;
/** With nothing clear, what a px of move costs, in px² of a figure overlapping a body. */
const MOVE_COST = 4;
/**
 * What a px² of a figure over another citizen costs against a px² over a body: a citizen over a
 * body still reads, and a head behind a neighbour's doesn't.
 */
const CITIZEN = 3;
/** A citizen's figure as a box about its feet: its body without the arms, its full height. */
export const FIGURE: Box = [-8, -37, 8, 0];
/**
 * A citizen as drawn at its widest, shield to weapon, in px: about its height, which is
 * FIGURE_PX at every zoom.
 */
export const DRAWN_WIDE = FIGURE_PX;
/**
 * The px kept clear each side of another citizen's figure, so that two side by side stand two
 * thirds of a drawn figure apart, centre to centre (27 px), and cover at most a third of each
 * other as drawn.
 */
const APART = Math.ceil((2 * DRAWN_WIDE) / 3) - (FIGURE[2] - FIGURE[0]);
/**
 * The px kept clear above a body's back as drawn: a figure whose feet rest on a monster's back
 * reads as standing on it, so one behind a body stands this far up from its back.
 */
const BACK = 10;
/**
 * With no clear spot in reach of what it strikes, the most of a striker's figure that may lie
 * over bodies, as a share of it, so that it wades in among small ones such as mites rather
 * than swinging at the ground; and the step its spots are tried at, in px.
 */
const WADE = 1 / 4;
/** What a px of a walker's move from where it is drawn costs against a px off its path. */
const KEEP_SIDE = 1 / 2;
const WADE_STEP = 4;
/**
 * How far from where it is drawn a citizen already standing off looks for a clear spot first,
 * in px, so that it doesn't set off across a heap while there is one nearer.
 */
const LOCAL = 32;
/**
 * The most a striker's figure stands off the body it strikes while it holds its spot, in px, so
 * its blow still reaches; and what a px of that gap costs against a px of move.
 */
const TOUCH = 12;
const TARGET_COST = 2;
/** How near a box's edge has to be to a citizen's place to touch its figure FAR off it, in px. */
const NEAR = FAR + 40;
/** A standing figure's middle above its feet. */
const MID_Y = (FIGURE[1] + FIGURE[3]) / 2;

/** A citizen to place. */
export interface Fighter {
  readonly id: number;
  /** Its feet on screen, where it is drawn without a stand-off. */
  readonly x: number;
  readonly y: number;
  /** Where it is drawn now, as px from (x, y), or null if it isn't standing off. */
  readonly held: readonly [number, number] | null;
  /** A point it faces, such as what it strikes, which the ways start from. */
  readonly from: readonly [number, number] | null;
  /** The body of what it strikes on screen, which it stands within TOUCH px of where it can. */
  readonly target?: Box | null;
  /**
   * Whether it is walking. A walker holds no spot: it goes back to its path once that is clear,
   * and only steps aside, from where it is drawn now, while its path is covered.
   */
  readonly walking?: boolean;
  /** The box it is drawn in about its feet, if not FIGURE: a lying one for the downed. */
  readonly box?: Box;
}

/** The area two boxes share, in px². */
export const overlap = (a: Box, b: Box): number => {
  const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
  const h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  return w > 0 && h > 0 ? w * h : 0;
};

/** The share of a box that `bodies` cover, counting a part two bodies cover once (by sampling). */
export function covered(b: Box, bodies: readonly Box[]): number {
  const near = bodies.filter((o) => o[0] < b[2] && o[2] > b[0] && o[1] < b[3] && o[3] > b[1]);
  if (near.length === 0) return 0;
  const n = 8;
  let hit = 0;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const x = b[0] + ((i + 0.5) * (b[2] - b[0])) / n;
      const y = b[1] + ((j + 0.5) * (b[3] - b[1])) / n;
      if (near.some((o) => x > o[0] && x < o[2] && y > o[1] && y < o[3])) hit++;
    }
  return hit / (n * n);
}

/** A citizen's figure box with its feet at (x, y). */
export const figureAt = (x: number, y: number): Box => [
  x + FIGURE[0],
  y + FIGURE[1],
  x + FIGURE[2],
  y + FIGURE[3],
];

/**
 * The room a body takes that no citizen's figure stands in: its box, and above it to BACK px
 * over its back. A body's box is its drawing taken in by a tenth from the top (monsterBox in
 * live.ts), so its back is drawn a ninth of the box's height above the box.
 */
export const roomOf = (b: Box): Box => [b[0], b[1] - (b[3] - b[1]) / 9 - BACK, b[2], b[3]];

/** A citizen as drawn at its widest, with its feet at (x, y). */
export const drawnAt = (x: number, y: number): Box => [
  x - DRAWN_WIDE / 2,
  y + FIGURE[1],
  x + DRAWN_WIDE / 2,
  y + FIGURE[3],
];

const moved = (h: Fighter["held"]): h is readonly [number, number] =>
  !!h && (h[0] !== 0 || h[1] !== 0);
/** Whether a citizen holds the spot it is drawn on while that stays clear. */
const holds = (f: Fighter): boolean => moved(f.held) && !f.walking;

/** A box and how much a px² of a figure over it costs. */
interface Weighted {
  readonly box: Box;
  readonly w: number;
}

/**
 * Stand-offs for `fighters` as px offsets from their feet, by id, clear of `bodies` (each
 * monster's box on screen), of `fixed` (citizens on the ground who aren't being placed, as the
 * boxes they are drawn in) and of one another where there is room. A citizen with nothing in its
 * way gets (0, 0).
 */
export function standOff(
  fighters: readonly Fighter[],
  bodies: readonly Box[],
  fixed: readonly Box[] = [],
): Map<number, [number, number]> {
  const out = new Map<number, [number, number]>();
  const placed: Box[] = [];
  const order = [...fighters].sort((a, b) => Number(!holds(a)) - Number(!holds(b)) || a.id - b.id);
  for (const f of order) {
    const close = (b: Box): boolean =>
      b[0] < f.x + NEAR && b[2] > f.x - NEAR && b[1] < f.y + NEAR && b[3] > f.y - NEAR;
    const near: Weighted[] = [];
    for (const b of bodies) if (close(b)) near.push({ box: roomOf(b), w: 1 });
    const wide = (b: Box): Box => [b[0] - APART, b[1], b[2] + APART, b[3]];
    for (const b of fixed) if (close(b)) near.push({ box: wide(b), w: CITIZEN });
    for (const b of placed) if (close(b)) near.push({ box: wide(b), w: CITIZEN });
    const best = place(f, near);
    out.set(f.id, best);
    const b = f.box ?? FIGURE;
    const [x, y] = [f.x + best[0], f.y + best[1]];
    placed.push([x + b[0], y + b[1], x + b[2], y + b[3]]);
  }
  return out;
}

/** One citizen's spot among the boxes near it. */
function place(f: Fighter, near: readonly Weighted[]): [number, number] {
  const fig = f.box ?? FIGURE;
  const cover = (dx: number, dy: number, among: readonly Weighted[] = near): number => {
    const x0 = f.x + dx + fig[0];
    const y0 = f.y + dy + fig[1];
    const x1 = f.x + dx + fig[2];
    const y1 = f.y + dy + fig[3];
    let s = 0;
    for (const { box: b, w } of among) {
      const ow = Math.min(x1, b[2]) - Math.max(x0, b[0]);
      const oh = Math.min(y1, b[3]) - Math.max(y0, b[1]);
      if (ow > 0 && oh > 0) s += w * ow * oh;
    }
    return s;
  };
  const holding = holds(f);
  // A walker's spot is measured from its path, so it never works its way off it across a heap,
  // and from where it is drawn now, so it keeps to the side of a body it stepped to rather than
  // crossing over as the body moves; anyone else's from where it is drawn now. A held offset is
  // kept to FAR: after a fast zoom-in it can come out longer in px.
  const toFar = (d: readonly [number, number]): [number, number] => {
    const n = Math.hypot(d[0], d[1]);
    return n > FAR ? [(d[0] * FAR) / n, (d[1] * FAR) / n] : [d[0], d[1]];
  };
  const [hx, hy] = moved(f.held) && !f.walking ? toFar(f.held) : [0, 0];
  const [wx, wy] = moved(f.held) && f.walking ? toFar(f.held) : [0, 0];
  // How far a striker's figure would stand from the body it strikes, in px.
  const t = f.target;
  const gap = (dx: number, dy: number): number => {
    if (!t) return 0;
    const gx = Math.max(0, t[0] - (f.x + dx + FIGURE[2]), f.x + dx + FIGURE[0] - t[2]);
    const gy = Math.max(0, t[1] - (f.y + dy + FIGURE[3]), f.y + dy + FIGURE[1] - t[3]);
    return Math.hypot(gx, gy);
  };
  if (holding && cover(hx, hy) === 0 && gap(hx, hy) <= TOUCH) return [hx, hy];
  if (!holding && cover(0, 0) === 0) return [0, 0];
  const moveTo = (dx: number, dy: number): number =>
    Math.hypot(dx - hx, dy - hy) + (f.walking ? KEEP_SIDE * Math.hypot(dx - wx, dy - wy) : 0);
  const cost = (dx: number, dy: number): number => moveTo(dx, dy) + TARGET_COST * gap(dx, dy);

  // Each way's boxes, as the stretch of the way over which each touches the figure. A box is
  // only tried on the ways that pass within reach of it.
  const start = startAngle(f, near);
  const turn = (2 * Math.PI) / WAYS;
  const bins: Weighted[][] = Array.from({ length: WAYS }, () => []);
  const midX = (fig[0] + fig[2]) / 2;
  const midY = (fig[1] + fig[3]) / 2;
  const round = Math.hypot((fig[2] - fig[0]) / 2, (fig[3] - fig[1]) / 2);
  for (const n of near) {
    const [x0, y0, x1, y1] = n.box;
    const cx = (x0 + x1) / 2 - (f.x + midX);
    const cy = (y0 + y1) / 2 - (f.y + midY);
    const r = Math.hypot((x1 - x0) / 2, (y1 - y0) / 2) + round;
    const d = Math.hypot(cx, cy);
    if (d <= r) {
      for (const bin of bins) bin.push(n);
      continue;
    }
    const at = (Math.atan2(cy, cx) - start) / turn;
    const half = Math.asin(r / d) / turn;
    for (let k = Math.ceil(at - half); k <= Math.floor(at + half); k++)
      (bins[((k % WAYS) + WAYS) % WAYS] as Weighted[]).push(n);
  }
  const ways = bins.map((bin, k) => {
    const ux = Math.cos(start + k * turn);
    const uy = Math.sin(start + k * turn);
    const spans: Span[] = [];
    for (const n of bin) {
      const span = spanOf(n, f, ux, uy);
      if (span) spans.push(span);
    }
    spans.sort((a, b) => a.lo - b.lo);
    return { ux, uy, spans };
  });

  // The clear spots: on each way, in each clear stretch, its two ends and the point nearest the
  // held spot, each costed by its move and, for a striker, its gap to what it strikes. One
  // standing off moves within LOCAL of where it is while it can: to the cheapest spot there in
  // reach of what it strikes, else to the cheapest spot there, which closes on what it strikes
  // a step at a time. A clear spot of its own that costs less is kept, and nothing further off is
  // tried while it is clear, so it never crosses a heap to a new target. Once its own spot is
  // covered with nothing clear near, or for anyone else, the cheapest clear spot is taken.
  const heldClear = holding && cover(hx, hy) === 0;
  let clear: [number, number] | null = null;
  let clearCost = Number.POSITIVE_INFINITY;
  let reach: [number, number] | null = null;
  let reachCost = Number.POSITIVE_INFINITY;
  let local: [number, number] | null = null;
  let localCost = Number.POSITIVE_INFINITY;
  const consider = (d: [number, number]): void => {
    const c = cost(d[0], d[1]);
    if (c < clearCost) [clear, clearCost] = [d, c];
    if (!holding || moveTo(d[0], d[1]) > LOCAL) return;
    if (c < localCost) [local, localCost] = [d, c];
    if (c < reachCost && gap(d[0], d[1]) <= TOUCH) [reach, reachCost] = [d, c];
  };
  const offer = (ux: number, uy: number, g0: number, g1: number): void => {
    if (g1 < g0) return;
    const p = hx * ux + hy * uy;
    const q = wx * ux + wy * uy;
    for (const at of [g0, g1, p, q]) {
      const t = Math.max(g0, Math.min(g1, at));
      consider([ux * t, uy * t]);
    }
  };
  // The ways run out from the feet, so they seldom pass along the line from a held spot to what
  // it strikes: steps along that line are tried as well.
  if (holding && t) {
    const vx = (t[0] + t[2]) / 2 - (f.x + hx);
    const vy = (t[1] + t[3]) / 2 - (f.y + hy + MID_Y);
    const v = Math.hypot(vx, vy);
    if (v > 0) {
      for (const k of [LOCAL, (3 * LOCAL) / 4, LOCAL / 2, LOCAL / 4]) {
        const d: [number, number] = [hx + (vx * k) / v, hy + (vy * k) / v];
        if (cover(d[0], d[1]) === 0) consider(d);
      }
    }
  }
  for (const { ux, uy, spans } of ways) {
    let from = STEP;
    for (const s of spans) {
      if (from > FAR) break;
      if (s.lo > from) offer(ux, uy, from, Math.min(FAR, s.lo - EDGE));
      from = Math.max(from, s.hi + EDGE);
    }
    if (from <= FAR) offer(ux, uy, from, FAR);
  }
  if (reach) return reach;
  // Nothing clear near by in reach of what it strikes: the cheapest spot in reach where it is
  // over no citizen, and at most WADE of its figure lies over bodies nearer than it (their feet
  // lower on screen than its own), taken over a clear spot out of reach so that its blow lands.
  // Monsters are drawn under citizens, so one over a nearer body reads out of depth, while one
  // over bodies behind it reads as standing among them: those only add to the cost. A spot that
  // covers more than WADE of what it strikes is skipped before anything else is measured.
  if (t) {
    const most = WADE * (FIGURE[2] - FIGURE[0]) * (FIGURE[3] - FIGURE[1]);
    const ofBodies = near.filter((n) => n.w === 1);
    const ofCitizens = near.filter((n) => n.w !== 1);
    let wade: [number, number] | null = null;
    let wadeScore = Number.POSITIVE_INFINITY;
    const x0 = t[0] - FIGURE[2] - TOUCH - f.x;
    const x1 = t[2] - FIGURE[0] + TOUCH - f.x;
    const y0 = t[1] - FIGURE[3] - TOUCH - f.y;
    const y1 = t[3] - FIGURE[1] + TOUCH - f.y;
    for (let dx = x0; dx <= x1; dx += WADE_STEP)
      for (let dy = y0; dy <= y1; dy += WADE_STEP) {
        const fig = figureAt(f.x + dx, f.y + dy);
        if (overlap(fig, t) > most) continue;
        if (gap(dx, dy) > TOUCH || Math.hypot(dx, dy) > FAR) continue;
        let front = 0;
        let all = 0;
        for (const { box } of ofBodies) {
          const o = overlap(fig, box);
          all += o;
          if (box[3] > fig[3]) front += o;
        }
        if (front > most || cover(dx, dy, ofCitizens) > 0) continue;
        const score = all + MOVE_COST * cost(dx, dy);
        if (score < wadeScore) [wade, wadeScore] = [[dx, dy], score];
      }
    if (wade) return wade;
  }
  if (heldClear) return local && localCost < cost(hx, hy) ? local : [hx, hy];
  if (local) return local;
  if (clear) return clear;

  // Nothing clear within FAR: the spot that overlaps least, for the least move.
  let best: [number, number] = [hx, hy];
  let bestScore = Number.POSITIVE_INFINITY;
  const tryAt = (dx: number, dy: number, c: number): void => {
    const score = c + MOVE_COST * cost(dx, dy);
    if (score < bestScore) [best, bestScore] = [[dx, dy], score];
  };
  tryAt(hx, hy, cover(hx, hy));
  tryAt(0, 0, cover(0, 0));
  for (const { ux, uy, spans } of ways) {
    const on: Span[] = [];
    let next = 0;
    for (let t = STEP; t <= FAR; t += 2 * STEP) {
      // The move only grows from here on, so once it alone costs more than the best spot,
      // nothing further along can beat it.
      if (MOVE_COST * (t - Math.hypot(hx, hy)) >= bestScore) break;
      while (next < spans.length && (spans[next] as Span).lo < t) on.push(spans[next++] as Span);
      for (let i = on.length - 1; i >= 0; i--) if ((on[i] as Span).hi <= t) on.splice(i, 1);
      tryAt(ux * t, uy * t, cover(ux * t, uy * t, on));
    }
  }
  return best;
}

/** A box, and the stretch (lo, hi) of a way out along which a figure walked out on it touches it. */
interface Span extends Weighted {
  readonly lo: number;
  readonly hi: number;
}

/**
 * The stretch of the way (ux, uy) out from f's feet over which its figure, moved t px along it,
 * overlaps `n`'s box, or null if it never does within FAR.
 */
function spanOf(n: Weighted, f: Fighter, ux: number, uy: number): Span | null {
  let lo = Number.NEGATIVE_INFINITY;
  let hi = Number.POSITIVE_INFINITY;
  // On each axis the figure at t covers [u t + a, u t + b] about the feet, and the box [p, q].
  const axis = (u: number, a: number, b: number, p: number, q: number): boolean => {
    if (Math.abs(u) < 1e-9) return a < q && b > p;
    const t0 = (p - b) / u;
    const t1 = (q - a) / u;
    lo = Math.max(lo, Math.min(t0, t1));
    hi = Math.min(hi, Math.max(t0, t1));
    return true;
  };
  const [x0, y0, x1, y1] = n.box;
  const fig = f.box ?? FIGURE;
  if (!axis(ux, fig[0], fig[2], x0 - f.x, x1 - f.x)) return null;
  if (!axis(uy, fig[1], fig[3], y0 - f.y, y1 - f.y)) return null;
  return hi > lo && hi > 0 && lo < FAR ? { box: n.box, w: n.w, lo, hi } : null;
}

/** The first way tried: away from what it faces, else away from the nearest body, else up. */
function startAngle(f: Fighter, near: readonly Weighted[]): number {
  const away = (px: number, py: number): number | null => {
    const dx = f.x - px;
    const dy = f.y - py;
    return Math.hypot(dx, dy) > 1 ? Math.atan2(dy, dx) : null;
  };
  if (f.from) {
    const a = away(f.from[0], f.from[1]);
    if (a !== null) return a;
  }
  let nearest: Box | null = null;
  let far = Number.POSITIVE_INFINITY;
  for (const { box: b } of near) {
    const d = Math.hypot((b[0] + b[2]) / 2 - f.x, b[3] - f.y);
    if (d < far) {
      far = d;
      nearest = b;
    }
  }
  if (nearest) {
    const a = away((nearest[0] + nearest[2]) / 2, nearest[3]);
    if (a !== null) return a;
  }
  return -Math.PI / 2;
}
