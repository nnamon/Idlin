// Citizens standing close on the 3D landing, drawn apart (#969). The 2D landing seats figures in
// a tile and offsets each by its id, which keeps its 40 px sprites apart, but two citizens in
// neighbouring seats can still stand a few pixels apart, and the lit figure, wider than the
// sprite, draws them as one body with two helms. `spreadOf` is pure, so the tests can check it;
// `Spread` carries it from frame to frame so a pair crossing each other slides rather than snaps.

import { DEPTH, SHEAR } from "../landing/project.ts";

/** A citizen on the ground: its id and where the 2D frame stands it, in tiles. */
export interface Footing {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

/**
 * How far apart two figures' middles are kept across the screen, as a share of a figure's
 * height: the lit figure is about 0.3 of its height across the shoulders, so this leaves most of
 * a figure's width between them, past an arm or a shield held out. At 0.45 a pair still touched.
 */
export const APART = 0.55;
/** How far up or down the screen two figures overlap at all, as a share of the height. */
const OVERLAP = 0.75;
/** The most a figure is moved, in tiles, so no one is drawn away from what they are doing. */
export const MOST = 0.6;
const ROUNDS = 8;
/** How far a drawn offset moves toward where the spread puts it, in tiles a tick. */
export const EASE = 0.2;
/** A gap between frames longer than this, in ticks, is a jump (a seek, a hidden tab): no easing. */
const JUMP = 2;

/** The key of a pair of citizens, lower id first. */
const pairOf = (a: number, b: number): string => (a < b ? `${a}:${b}` : `${b}:${a}`);

/**
 * How far east each citizen is drawn from where the 2D frame stands it, in tiles, for those
 * moved. `tall` is a citizen's height in tiles. Two figures overlap when they are less than
 * APART of a figure across the screen from each other and less than OVERLAP up or down; then
 * they are pushed apart across the screen, each half the way, until they are not, by at most
 * MOST each. Moving across the screen leaves each where it is in depth.
 *
 * Which of a pair goes east is the side `was` holds for it, from the last frame, while the two
 * still overlap; a pair new to it goes the way it stands, and level, the higher id goes east.
 * Without that, the side would flip the moment one passes the other and both would jump by the
 * whole room between them. The sides used are written to `now`, for the next frame.
 */
export function spreadOf(
  feet: readonly Footing[],
  tall: number,
  was: ReadonlyMap<string, number> = new Map(),
  now: Map<string, number> = new Map(),
): Map<number, number> {
  const list = [...feet].sort((a, b) => a.id - b.id);
  const n = list.length;
  const sx = list.map((f) => f.x - SHEAR * f.y);
  const sy = list.map((f) => DEPTH * f.y);
  const dx = new Float64Array(n);
  const wide = APART * tall;
  const high = OVERLAP * tall;
  for (let round = 0; round < ROUNDS; round++) {
    let moved = false;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const up = Math.abs((sy[j] as number) - (sy[i] as number));
        if (up >= high) continue;
        // The room needed across: all of it level, none of it a whole OVERLAP up or down.
        const need = wide * Math.sqrt(1 - (up / high) ** 2);
        const across =
          (sx[j] as number) + (dx[j] as number) - ((sx[i] as number) + (dx[i] as number));
        const key = pairOf((list[i] as Footing).id, (list[j] as Footing).id);
        const side = now.get(key) ?? was.get(key) ?? (across >= 0 ? 1 : -1);
        // Short of the room on the side this pair keeps; past it the other way counts as short.
        const short = need - side * across;
        if (short <= 1e-4) continue;
        now.set(key, side);
        const half = short / 2;
        dx[i] = Math.max(-MOST, Math.min(MOST, (dx[i] as number) - side * half));
        dx[j] = Math.max(-MOST, Math.min(MOST, (dx[j] as number) + side * half));
        moved = true;
      }
    if (!moved) break;
  }
  // A pair held apart last frame that others' pushes cleared this frame keeps its side too.
  const at = new Map(list.map((f) => [f.id, f]));
  for (const [key, side] of was) if (!now.has(key)) now.set(key, side);
  // A kept pair whose feet are clear of each other without any push lets its side go.
  for (const key of [...now.keys()]) {
    const [a, b] = key.split(":").map(Number) as [number, number];
    const fa = at.get(a);
    const fb = at.get(b);
    if (!fa || !fb) {
      now.delete(key);
      continue;
    }
    const up = DEPTH * Math.abs(fb.y - fa.y);
    const need = wide * Math.sqrt(Math.max(0, 1 - (up / high) ** 2));
    if (Math.abs(fb.x - SHEAR * fb.y - (fa.x - SHEAR * fa.y)) >= need) now.delete(key);
  }
  const out = new Map<number, number>();
  for (let i = 0; i < n; i++) if (dx[i] !== 0) out.set((list[i] as Footing).id, dx[i] as number);
  return out;
}

/**
 * The spread from frame to frame: each pair keeps its side while it overlaps, and each drawn
 * offset moves toward where the spread puts it by at most EASE a tick. The first frame, and the
 * first after a jump in time, takes the spread as it is, so a capture shows it whole.
 */
export class Spread {
  private sides = new Map<string, number>();
  private last = new Map<number, number>();
  private at: number | null = null;

  /** The offsets for this frame, at time `t` in ticks. */
  of(feet: readonly Footing[], tall: number, t: number): Map<number, number> {
    const now = new Map<string, number>();
    const aim = spreadOf(feet, tall, this.sides, now);
    const dt = this.at === null ? -1 : t - this.at;
    const out = new Map<number, number>();
    if (dt < 0 || dt > JUMP) {
      for (const [id, v] of aim) out.set(id, v);
    } else {
      const step = EASE * dt;
      for (const f of feet) {
        const from = this.last.get(f.id) ?? 0;
        const to = aim.get(f.id) ?? 0;
        const v = from + Math.max(-step, Math.min(step, to - from));
        if (v !== 0) out.set(f.id, v);
      }
    }
    this.sides = now;
    this.last = out;
    this.at = t;
    return out;
  }
}
