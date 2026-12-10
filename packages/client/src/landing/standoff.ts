// Where a citizen in a fight on the landing is drawn (#900). Figures are drawn
// 40 px tall at every zoom, and a fight is seen at 10 to 32 px a tile, so a
// hound beside a citizen covers four or five tiles of ground while the sim has
// it on one, and a striker drawn on its own tile stands inside it. Each tick a
// citizen standing or fighting on the ground whose figure lies over a
// monster's body is moved off its place, to the spot within MOST px of it
// where its figure is clear of the bodies round it and of the citizens placed
// before it, as near as it can be to where it is drawn now. The spots tried lie
// along twelve ways out from its place, 30 degrees apart. Where it stands now
// holds while it stays clear, so spots keep from blow to blow; citizens already
// standing off are placed first, and those round one target or one heap fan
// out to spots of their own. With no clear spot in reach, it takes the spot
// that overlaps least, for the least move. A citizen whose place is clear is
// drawn there. Pure, so the tests can check it.

import type { Box } from "./plates.ts";

/** The farthest a citizen is moved off its place, in px. */
export const MOST = 64;
/** The step along each way tried, in px, and the ways. */
const STEP = 2;
const WAYS = 12;
/** What a px of move costs, in px² of a figure overlapping a body. */
const MOVE_COST = 4;
/**
 * How far from where it is drawn a citizen already standing off looks for a better spot, in px,
 * so that it never sets off across a heap for a spot on its far side.
 */
const LOCAL = 32;
/** A citizen's figure as a box about its feet: narrower than its plate, its full height. */
export const FIGURE: Box = [-8, -37, 8, 0];
/** How near a body has to be to a citizen's place to be tried against it, in px. */
const NEAR = MOST + 140;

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
}

const area = (a: Box, b: Box): number => {
  const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
  const h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  return w > 0 && h > 0 ? w * h : 0;
};

/** The share of a box that `bodies` cover, counting a part two bodies cover once (by sampling). */
export function covered(b: Box, bodies: readonly Box[]): number {
  const n = 8;
  let hit = 0;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const x = b[0] + ((i + 0.5) * (b[2] - b[0])) / n;
      const y = b[1] + ((j + 0.5) * (b[3] - b[1])) / n;
      if (bodies.some((o) => x > o[0] && x < o[2] && y > o[1] && y < o[3])) hit++;
    }
  return hit / (n * n);
}

const at = (x: number, y: number): Box => [
  x + FIGURE[0],
  y + FIGURE[1],
  x + FIGURE[2],
  y + FIGURE[3],
];

const moved = (h: Fighter["held"]): h is readonly [number, number] =>
  !!h && (h[0] !== 0 || h[1] !== 0);

/**
 * Stand-offs for `fighters` as px offsets from their feet, by id, clear of `bodies` (each
 * monster's box on screen) and of one another where there is room. A citizen with nothing
 * in its way gets (0, 0).
 */
export function standOff(
  fighters: readonly Fighter[],
  bodies: readonly Box[],
): Map<number, [number, number]> {
  const out = new Map<number, [number, number]>();
  const placed: Box[] = [];
  const order = [...fighters].sort(
    (a, b) => Number(!moved(a.held)) - Number(!moved(b.held)) || a.id - b.id,
  );
  const close = (f: Fighter) => (b: Box) =>
    b[0] < f.x + NEAR && b[2] > f.x - NEAR && b[1] < f.y + NEAR && b[3] > f.y - NEAR;
  for (const f of order) {
    const near = bodies.filter(close(f));
    const others = placed.filter(close(f));
    const cover = (b: Box): number => {
      let s = 0;
      for (const n of near) s += area(b, n);
      for (const o of others) s += area(b, o);
      return s;
    };
    let best: [number, number] = [0, 0];
    if (cover(at(f.x, f.y)) > 0) {
      const [hx, hy] = moved(f.held) ? f.held : [0, 0];
      let bestScore = Number.POSITIVE_INFINITY;
      const local = moved(f.held);
      const tryAt = (dx: number, dy: number): void => {
        const move = Math.hypot(dx - hx, dy - hy);
        if (local && move > LOCAL) return;
        const score = cover(at(f.x + dx, f.y + dy)) + MOVE_COST * move;
        if (score < bestScore) {
          best = [dx, dy];
          bestScore = score;
        }
      };
      if (moved(f.held) && Math.hypot(hx, hy) <= MOST) tryAt(hx, hy);
      const start = startAngle(f, near);
      for (let k = 0; k < WAYS; k++) {
        const angle = start + (k * 2 * Math.PI) / WAYS;
        const ux = Math.cos(angle);
        const uy = Math.sin(angle);
        for (let t = STEP; t <= MOST; t += STEP) tryAt(ux * t, uy * t);
      }
    }
    out.set(f.id, best);
    placed.push(at(f.x + best[0], f.y + best[1]));
  }
  return out;
}

/** The first way tried: away from what it faces, else away from the nearest body, else up. */
function startAngle(f: Fighter, near: readonly Box[]): number {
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
  for (const b of near) {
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
