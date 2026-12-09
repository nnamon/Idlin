// Held drawings of the citizen baked to bitmaps at one size: each frame on its
// own, and every frame of a look packed into one atlas with its rectangle and
// anchors, for the renderer to draw from (#753).

import { type Frame, frameOf, type Load } from "./figure.ts";
import type { Look } from "./look.ts";
import { context2d, inkWidth, paintFrame } from "./paint.ts";
import { allFrames, type Facing, type Pose, TALL } from "./pose.ts";

/** A frame's box in its own units: left, right, top, bottom. */
export function extent(f: Frame): [number, number, number, number] {
  let x0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  const take = (x: number, y: number): void => {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  };
  for (const p of f.parts) {
    for (const poly of p.polys) {
      for (let i = 0; i < poly.pts.length; i += 2)
        take(poly.pts[i] as number, poly.pts[i + 1] as number);
    }
  }
  const [cx, cy, rx, ry] = f.shadow;
  take(cx - rx, cy - ry);
  take(cx + rx, cy + ry);
  return [x0, x1, y0, y1];
}

/** A baked frame: its bitmap, where the ground anchor and the blade's tip fall in it. */
export interface Baked {
  readonly canvas: HTMLCanvasElement;
  /** The ground anchor, in the bitmap's pixels. */
  readonly ax: number;
  readonly ay: number;
  readonly tip: readonly [number, number] | null;
  /** Where the hands meet the body on the aid's kneel, or the left hand on the pickup. */
  readonly hand: readonly [number, number] | null;
  /** The point that goes on the site, on a work drawing. */
  readonly work: readonly [number, number] | null;
}

const baked = new Map<string, Baked>();

/** A frame painted once at `px` tall, kept for reuse (the sheets; the live landing uses `paint`). */
export function bake(look: Look, pose: Pose, facing: Facing, px: number): Baked {
  const key = `${look.helm}/${look.cut}/${look.dye}/${pose}/${facing}/${px}`;
  const hit = baked.get(key);
  if (hit) return hit;
  const out = paint(look, pose, facing, px);
  baked.set(key, out);
  return out;
}

/**
 * A frame painted at `px` tall into a fresh bitmap, not kept; `load` sizes a carried bundle.
 * `shadow` false leaves the ground shadow out, for the landing, which casts its own.
 */
export function paint(
  look: Look,
  pose: Pose,
  facing: Facing,
  px: number,
  load: Load = 3,
  shadow = true,
): Baked {
  const f = frameOf(look, pose, facing, load);
  const k = px / TALL;
  const pad = Math.ceil(inkWidth(px)) + 2;
  const [x0, x1, y0, y1] = extent(f);
  const ax = Math.ceil(-x0 * k) + pad;
  const ay = Math.ceil(-y0 * k) + pad;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil((x1 - x0) * k) + pad * 2 + 1;
  canvas.height = Math.ceil((y1 - y0) * k) + pad * 2 + 1;
  paintFrame(context2d(canvas), f, ax, ay, px, { shadow });
  const tip = f.tip ? ([ax + f.tip[0] * k, ay + f.tip[1] * k] as const) : null;
  const hand = f.hand ? ([ax + f.hand[0] * k, ay + f.hand[1] * k] as const) : null;
  const work = f.work ? ([ax + f.work[0] * k, ay + f.work[1] * k] as const) : null;
  return { canvas, ax, ay, tip, hand, work };
}

/** Draws a baked frame with its ground anchor at (x, y). */
export function blit(
  g: CanvasRenderingContext2D,
  look: Look,
  pose: Pose,
  facing: Facing,
  x: number,
  y: number,
  px: number,
): void {
  const b = bake(look, pose, facing, px);
  g.drawImage(b.canvas, Math.round(x - b.ax), Math.round(y - b.ay));
}

export interface Cell {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** The ground anchor, from the cell's top left. */
  readonly ax: number;
  readonly ay: number;
  /** The blade's tip from the cell's top left, on the strike's contact frame. */
  readonly tip: readonly [number, number] | null;
  /** Where the hands meet the body from the cell's top left, on the aid's kneel or the pickup. */
  readonly hand: readonly [number, number] | null;
  /** The point that goes on the site from the cell's top left, on a work drawing. */
  readonly work: readonly [number, number] | null;
}

export interface Atlas {
  readonly canvas: HTMLCanvasElement;
  readonly px: number;
  /** By `pose/facing`. */
  readonly cells: ReadonlyMap<string, Cell>;
}

/** Every frame of a look at `px` tall, packed in rows into one bitmap `width` wide. */
export function bakeAtlas(look: Look, px: number, width = 2048): Atlas {
  const frames = allFrames().map(([pose, facing]) => ({
    pose,
    facing,
    b: bake(look, pose, facing, px),
  }));
  const cells = new Map<string, Cell>();
  let x = 0;
  let y = 0;
  let row = 0;
  for (const { pose, facing, b } of frames) {
    if (x + b.canvas.width > width) {
      x = 0;
      y += row;
      row = 0;
    }
    cells.set(`${pose}/${facing}`, {
      x,
      y,
      w: b.canvas.width,
      h: b.canvas.height,
      ax: b.ax,
      ay: b.ay,
      tip: b.tip,
      hand: b.hand,
      work: b.work,
    });
    x += b.canvas.width;
    row = Math.max(row, b.canvas.height);
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = y + row;
  const g = context2d(canvas);
  for (const { pose, facing, b } of frames) {
    const c = cells.get(`${pose}/${facing}`) as Cell;
    g.drawImage(b.canvas, c.x, c.y);
  }
  return { canvas, px, cells };
}
