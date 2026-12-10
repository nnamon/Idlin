// The landing's camera on the fixed bearing (the art brief on #753): it holds
// the city on its legs and every citizen out, with ground beyond the outermost,
// fitting both axes of the frame. While the city is landed it only widens,
// until the sighting: from then the open ground and a band of the black round
// it are kept in frame too, and as the black closes in the camera may come in
// with it.
//
// The camera has a goal it holds while every point it keeps is at least EDGE
// pixels inside the goal's frame, so a crowd milling in the middle leaves the
// frame still. When a point comes nearer the edge than that, the goal is
// refitted with REFIT pixels of room, so the next refit is some way off. Each
// change of goal starts a move: a fifth-degree curve in the camera's place and
// the log of its scale that starts at the camera's place, speed and
// acceleration and ends on the goal at rest, so it builds up as gently as it
// settles (art.md section 12). Its length grows with its size, so that its
// fastest moment changes the scale by at most SCALE_TICK a tick, pans at most
// PAN_TICK pixels a tick, and, coming in with the black, moves no side of the
// frame's depth more than SIDE_TICK tiles a tick. Frames between two ticks are
// drawn on the same curve. A tick that would put a kept point nearer than
// GUARD pixels to the edge is pulled toward the goal until it doesn't, and a
// new move starts from there.

import { DEPTH, SHEAR, type View } from "./project.ts";

export const MARGIN = 120;
/** The closest the landing is drawn, and the widest, in pixels a tile. */
export const MOST_TILE = 32;
export const LEAST_TILE = 10;
/** A citizen's height on the landing, and the room its plate wants beside it. */
export const FIGURE_PX = 40;
const FIGURE_WIDE = 24;
/** Pixels from the frame's edge inside which the goal holds: the dead zone's edge. */
export const EDGE = 150;
/** Pixels of room a refit gives each side, so it is not needed again soon after. */
export const REFIT = 240;
/** The room in pixels a refit must win for whoever is nearest the edge to be worth a move. */
export const GAIN = 8;
/** The least room a kept point has from the frame's edge on any tick, in pixels. */
export const GUARD = 24;
/** While the black closes, the goal comes in once the keep fits this much closer. */
export const CLOSER = 1.03;
/** A move's fastest change of scale in a tick: 0.5% a frame at 60 frames a second. */
export const SCALE_TICK = 6 * Math.log(1.005);
/** A move's fastest pan in a tick, in pixels: 4 a frame at 60 frames a second. */
export const PAN_TICK = 24;
/** Coming in, a move's fastest pace on each side of the frame's depth, in tiles a tick. */
export const SIDE_TICK = 0.05;
/** The shortest move, in ticks. */
export const LEAST_MOVE = 15;
/** A smooth move from rest to rest peaks at this many times its mean speed. */
const PEAK = 1.875;

/** A point to keep in frame: a tile position (x east, y south) at height z tiles. */
export type Keep = readonly [x: number, y: number, z: number];

/** Where the camera looks: pixels a tile, and the tile position at the frame's middle. */
export interface Aim {
  readonly tile: number;
  readonly x: number;
  readonly y: number;
}

/** The log of the scale, x and y: the three things a move eases. */
type Three = readonly [number, number, number];

/** A move: from a place, speed and acceleration to the goal at rest, over `ticks`. */
export interface Move {
  readonly from: Three;
  readonly speed: Three;
  readonly accel: Three;
  readonly to: Three;
  readonly ticks: number;
}

/** The camera on one tick: where it looks, its speed and acceleration, and its goal. */
export interface Cam {
  readonly aim: Aim;
  /** Change a tick in the log of the scale, in x and in y (tiles), and the change of that. */
  readonly speed: Three;
  readonly accel: Three;
  readonly goal: Aim;
  /** The move under way, and how far into it this tick is; null when the camera is still. */
  readonly move: Move | null;
  readonly at: number;
  /** The guard pulled this tick off the move, so the frames before it are drawn on a cubic. */
  readonly pulled: boolean;
}

/** The camera that fits `keep` in a frame `w` by `h`, no closer than `most`. */
export function fit(
  keep: readonly Keep[],
  w: number,
  h: number,
  most = MOST_TILE,
  margin = MARGIN,
): Aim {
  let u0 = Number.POSITIVE_INFINITY;
  let u1 = Number.NEGATIVE_INFINITY;
  let v0 = Number.POSITIVE_INFINITY;
  let v1 = Number.NEGATIVE_INFINITY;
  for (const [x, y, z] of keep) {
    const u = x - SHEAR * y;
    const v = DEPTH * y - z;
    u0 = Math.min(u0, u);
    u1 = Math.max(u1, u);
    v0 = Math.min(v0, v);
    v1 = Math.max(v1, v);
  }
  if (!Number.isFinite(u0)) return { tile: most, x: 0, y: 0 };
  const room = (span: number, px: number, fixed: number): number =>
    span <= 1e-6 ? most : (px - 2 * margin - fixed) / span;
  const tile = Math.max(
    LEAST_TILE,
    Math.min(most, room(u1 - u0, w, FIGURE_WIDE), room(v1 - v0, h, FIGURE_PX)),
  );
  // The middle of the box, nudged up by half a figure so the heads have the same room as the feet.
  const um = (u0 + u1) / 2;
  const vm = (v0 + v1) / 2 - FIGURE_PX / 2 / tile;
  const y = vm / DEPTH;
  return { tile, x: um + SHEAR * y, y };
}

/** The least room any kept point has from the frame's edge at `aim`, heads included, in pixels. */
export function roomAt(aim: Aim, keep: readonly Keep[], w: number, h: number): number {
  let least = Number.POSITIVE_INFINITY;
  for (const [x, y, z] of keep) {
    const sx = w / 2 + (x - SHEAR * y - (aim.x - SHEAR * aim.y)) * aim.tile;
    const sy = h / 2 + (DEPTH * y - z - DEPTH * aim.y) * aim.tile;
    least = Math.min(least, sx, w - sx, sy - FIGURE_PX, h - sy);
  }
  return least;
}

/** The goal for this tick: held inside the dead zone, refitted when the keep needs it. */
function goalFor(goal: Aim, keep: readonly Keep[], w: number, h: number, closing: boolean): Aim {
  // The black only comes in, so closing with it needs no lead: the margin, and a dead zone of
  // half of it.
  const near = roomAt(goal, keep, w, h) < (closing ? MARGIN / 2 : EDGE);
  const roomy = fit(keep, w, h, MOST_TILE, closing ? MARGIN : REFIT);
  if (closing && roomy.tile > goal.tile * CLOSER) return roomy;
  if (!near) return goal;
  // Never closer than the goal was while landed; a wider frame round the same middle keeps
  // everyone the refit made room for.
  const next = closing || roomy.tile <= goal.tile ? roomy : { ...roomy, tile: goal.tile };
  // At the widest scale the keep may not fit with its margin at all, so the goal stays near
  // the edge whatever it does: refit only for a real gain in room, and never for under a pixel.
  if (roomAt(next, keep, w, h) < roomAt(goal, keep, w, h) + GAIN) return goal;
  const px = Math.max(
    Math.abs(next.x - SHEAR * next.y - (goal.x - SHEAR * goal.y)) * goal.tile,
    Math.abs(DEPTH * (next.y - goal.y)) * goal.tile,
    (Math.abs(Math.log(next.tile / goal.tile)) * w) / 2,
  );
  return px < 1 ? goal : next;
}

const three = (a: Aim): Three => [Math.log(a.tile), a.x, a.y];
const aimOf = (p: Three): Aim => ({ tile: Math.exp(p[0]), x: p[1], y: p[2] });
const ZERO: Three = [0, 0, 0];

/** How many ticks a move from `a` to `b` takes, to keep its fastest moment within the paces. */
export function lengthOf(a: Aim, b: Aim, h: number, closing: boolean): number {
  const scale = Math.abs(Math.log(b.tile / a.tile)) / SCALE_TICK;
  // The ground under the middle of the frame, in pixels at the closer of the two scales.
  const near = Math.max(a.tile, b.tile);
  const pan =
    (Math.hypot(b.x - SHEAR * b.y - (a.x - SHEAR * a.y), DEPTH * (b.y - a.y)) * near) / PAN_TICK;
  let side = 0;
  if (closing && b.tile > a.tile) {
    // The top and bottom of the frame, in tiles of its depth: the frame is h / tile tiles deep,
    // as art.md section 12 counts it (40 px a tile holds a foot 16 deep with 5 either side).
    const half = (t: number): number => h / 2 / t;
    const top = Math.abs(DEPTH * b.y - half(b.tile) - (DEPTH * a.y - half(a.tile)));
    const bottom = Math.abs(DEPTH * b.y + half(b.tile) - (DEPTH * a.y + half(a.tile)));
    side = Math.max(top, bottom) / SIDE_TICK;
  }
  return Math.max(LEAST_MOVE, Math.ceil(PEAK * Math.max(scale, pan, side)));
}

/** The place, speed and acceleration `t` ticks into a move (clamped to its end). */
export function along(m: Move, t: number): [Three, Three, Three] {
  const T = m.ticks;
  const s = Math.max(0, Math.min(1, t / T));
  const p: number[] = [];
  const v: number[] = [];
  const a: number[] = [];
  for (let i = 0; i < 3; i++) {
    const D = (m.to[i] as number) - (m.from[i] as number);
    const V = (m.speed[i] as number) * T;
    const A = (m.accel[i] as number) * T * T;
    const c3 = 10 * D - 6 * V - 1.5 * A;
    const c4 = -15 * D + 8 * V + 1.5 * A;
    const c5 = 6 * D - 3 * V - 0.5 * A;
    p.push((m.from[i] as number) + s * (V + s * (A / 2 + s * (c3 + s * (c4 + s * c5)))));
    v.push((V + s * (A + s * (3 * c3 + s * (4 * c4 + s * 5 * c5)))) / T);
    a.push((A + s * (6 * c3 + s * (12 * c4 + s * 20 * c5))) / (T * T));
  }
  return [p as unknown as Three, v as unknown as Three, a as unknown as Three];
}

/**
 * The camera a tick on from `from`, keeping `keep` in a frame `w` by `h`. Without a camera
 * before, it starts on the fit. `closing` is the black closing in, when it may come in.
 */
export function step(
  from: Cam | null,
  keep: readonly Keep[],
  w: number,
  h: number,
  closing = false,
): Cam {
  if (!from) {
    const aim = fit(keep, w, h);
    return { aim, speed: ZERO, accel: ZERO, goal: aim, move: null, at: 0, pulled: false };
  }
  const goal = goalFor(from.goal, keep, w, h, closing);
  let move = from.move && from.at < from.move.ticks ? from.move : null;
  let at = from.at + 1;
  if (goal !== from.goal || (!move && from.aim !== goal)) {
    // A new move from where the camera is, at its speed, ending on the goal.
    move = {
      from: three(from.aim),
      speed: from.speed,
      accel: from.accel,
      to: three(goal),
      ticks: lengthOf(from.aim, goal, h, closing),
    };
    at = 1;
  }
  if (!move) return { ...from, move: null, at: 0, pulled: false };
  const [p, v, a] = along(move, at);
  const aim = at >= move.ticks ? goal : aimOf(p);
  // Someone running out faster than the move: the least pull toward the goal that keeps them
  // in, and a new move from there at the speed the old one had.
  if (roomAt(aim, keep, w, h) < GUARD && roomAt(goal, keep, w, h) >= GUARD) {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 20; i++) {
      const t = (lo + hi) / 2;
      if (roomAt(toward(aim, goal, t), keep, w, h) >= GUARD) hi = t;
      else lo = t;
    }
    const pulled = toward(aim, goal, hi);
    const again: Move = {
      from: three(pulled),
      speed: v,
      accel: a,
      to: three(goal),
      ticks: lengthOf(pulled, goal, h, closing),
    };
    return { aim: pulled, speed: v, accel: a, goal, move: again, at: 0, pulled: true };
  }
  if (at >= move.ticks)
    return { aim: goal, speed: ZERO, accel: ZERO, goal, move, at, pulled: false };
  return { aim, speed: v, accel: a, goal, move, at, pulled: false };
}

function toward(a: Aim, b: Aim, t: number): Aim {
  return {
    tile: Math.exp(Math.log(a.tile) + (Math.log(b.tile) - Math.log(a.tile)) * t),
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  };
}

/** The value `f` (0 to 1) of the way along a cubic from `p0` at speed `v0` to `p1` at `v1`. */
export function hermite(p0: number, v0: number, p1: number, v1: number, f: number): number {
  const f2 = f * f;
  const f3 = f2 * f;
  return (
    (2 * f3 - 3 * f2 + 1) * p0 + (f3 - 2 * f2 + f) * v0 + (-2 * f3 + 3 * f2) * p1 + (f3 - f2) * v1
  );
}

/** The aim `f` (0 to 1) of the way from the camera on one tick to the next. */
export function between(a: Cam, b: Cam, f: number): Aim {
  // On a move, the frames before the tick are on the move's own curve, which starts at the
  // camera on the tick before.
  if (b.move && !b.pulled && b.at >= 1) return aimOf(along(b.move, b.at - 1 + f)[0]);
  if (!b.pulled) return b.aim;
  const p = three(a.aim);
  const q = three(b.aim);
  return aimOf(
    [0, 1, 2].map((i) =>
      hermite(p[i] as number, a.speed[i] as number, q[i] as number, b.speed[i] as number, f),
    ) as unknown as Three,
  );
}

/** The view for an aim in a frame `w` by `h`. */
export function viewOf(aim: Aim, w: number, h: number): View {
  const { tile, x, y } = aim;
  return { tile, ox: w / 2 - (x - SHEAR * y) * tile, oy: h / 2 - DEPTH * y * tile };
}
