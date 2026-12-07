import { MARCH, MARCH_TICKS, TICKS_PER_SECOND } from "@idlin/sim";
import { PAD, shownOf } from "./front.ts";
import { clamp } from "./geom.ts";
import type { View } from "./land.ts";
import type { SimLanding } from "./sitemap.ts";
import { FRAME } from "./stage.ts";
import { HEIGHT, WIDTH } from "./surface.ts";

const MARGIN = 5;
// On the widest maps five tiles can be shorter than a far figure with a raised spear.
const WALKER_HEADROOM = 64;
const DEPTH_PER_TICK = 0.5 / TICKS_PER_SECOND;
const OUTER_SHARE = 0.1;
const RULE_W = FRAME.x1 - FRAME.x0;
const RULE_H = FRAME.y1 - FRAME.y0;

/** Close at full speed when the front has pulled ahead, and ease as it catches up. */
function close(depth: number, target: number, ease: number): number {
  const gap = depth - target;
  const step = DEPTH_PER_TICK * ease * clamp(gap / 0.25);
  return Math.max(target, depth - step);
}

/** The first row or column past the thin outer ground on this side of the front. */
function edge(counts: Int32Array, skip: number, direction: 1 | -1): number {
  let i = direction === 1 ? 0 : counts.length - 1;
  while (skip >= (counts[i] as number)) {
    skip -= counts[i] as number;
    i += direction;
  }
  return i;
}

/** The live march's shot, in tiles from the centre of the whole landing. */
export class MarchCamera {
  private readonly x: number;
  private readonly y: number;
  private readonly whole: View;
  private readonly wide: number;
  private readonly ground: Float64Array;
  private readonly unheld: Float64Array;
  private depth: number;
  private tick: number | null = null;

  constructor(sim: SimLanding, whole: View) {
    this.whole = whole;
    this.x = (WIDTH / 2 - whole.ox) / whole.T;
    this.y = (HEIGHT / 2 - whole.oy) / whole.T;
    this.depth = this.wide = HEIGHT / (2 * whole.T);

    const { at, width } = shownOf(sim);
    const near = HEIGHT / (2 * (sim.citySize === 1 ? 40 : 32));
    const unheld = new Float64Array(MARCH_TICKS + 1);
    const lastClear = Array.from({ length: unheld.length }, (): number[] => []);
    // The drawn front includes terrain that goes under with the walkable ground.
    for (let y = 0; y < sim.height; y++) {
      for (let x = 0; x < sim.width; x++) {
        const last = Math.min(MARCH_TICKS, (at[(y + PAD) * width + x + PAD] as number) - MARCH - 1);
        lastClear[last]?.push(y * sim.width + x);
      }
    }
    const cols = new Int32Array(sim.width);
    const rows = new Int32Array(sim.height);
    let area = 0;
    for (let i = MARCH_TICKS; i >= 0; i--) {
      const tiles = lastClear[i] as number[];
      for (const tile of tiles) {
        const x = tile % sim.width;
        const y = (tile - x) / sim.width;
        cols[x] = (cols[x] as number) + 1;
        rows[y] = (rows[y] as number) + 1;
      }
      area += tiles.length;
      // A long finger of clear ground can keep the whole plate wide. Follow the body of
      // the front along each axis. Citizens in those fingers still get their own margin.
      const skip = Math.floor(area * OUTER_SHARE);
      const x = Math.max(this.x - edge(cols, skip, 1), edge(cols, skip, -1) + 1 - this.x);
      const y = Math.max(this.y - edge(rows, skip, 1), edge(rows, skip, -1) + 1 - this.y);
      unheld[i] = Math.max(near, this.fit(this.x + x, this.y + y, 0, MARGIN));
    }
    // The clear area only shrinks. Its percentile can drift out as other sides are taken.
    // Keep the tightest fit the front has already reached.
    for (let i = 1; i < unheld.length; i++)
      unheld[i] = Math.min(unheld[i] as number, unheld[i - 1] as number);
    this.unheld = unheld;
    let depth = this.wide;
    this.ground = Float64Array.from(unheld, (target, i) => {
      if (i > 0) depth = close(depth, Math.min(depth, target), clamp(i / TICKS_PER_SECOND));
      return depth;
    });
  }

  /** Full-picture half-depth that fits a point and its margins inside the rule. */
  private fit(x: number, y: number, side: number, vertical: number): number {
    return Math.max(
      ((Math.abs(x - this.x) + side) * HEIGHT) / RULE_W,
      ((Math.abs(y - this.y) + vertical) * HEIGHT) / RULE_H,
    );
  }

  take(tick: number, out: readonly { x: number; y: number }[]): void {
    if (this.tick !== null && tick <= this.tick) return;
    const first = this.tick === null;
    this.tick = tick;
    if (tick < MARCH) return;
    const i = Math.min(MARCH_TICKS, tick - MARCH);
    let walkers = 0;
    for (const { x, y } of out) {
      const headroom = ((this.y - y) * HEIGHT) / (RULE_H - 2 * WALKER_HEADROOM);
      walkers = Math.max(walkers, this.fit(x, y, MARGIN, MARGIN), headroom);
    }
    // A new viewer starts at the march's framing. An existing viewer only gets one
    // step from the displayed shot, even if several ticks passed between messages.
    const target = Math.min(this.wide, this.unheld[i] as number);
    this.depth = first
      ? Math.max(walkers, this.ground[i] as number)
      : close(this.depth, Math.max(walkers, target), clamp(i / TICKS_PER_SECOND));
  }

  view(): View {
    if (this.depth === this.wide) return this.whole;
    const T = HEIGHT / (2 * this.depth);
    return { T, ox: WIDTH / 2 - this.x * T, oy: HEIGHT / 2 - this.y * T };
  }
}
