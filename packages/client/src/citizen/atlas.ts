// Held drawings of the citizen baked to bitmaps at one size, with their
// anchors, for the renderer and the sheets to draw from (#753).

import { buildFrame, type Frame, type Load } from "./figure.ts";
import { type Gear, gearKey, type Look, lookKey } from "./look.ts";
import { context2d, contourPx, paintFrame } from "./paint.ts";
import { type Facing, type Pose, TALL } from "./pose.ts";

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

/** A baked frame: its bitmap, where the ground anchor and the weapon's tip fall in it. */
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
export function bake(look: Look, gear: Gear, pose: Pose, facing: Facing, px: number): Baked {
  const key = `${lookKey(look)}/${gearKey(gear)}/${pose}/${facing}/${px}`;
  const hit = baked.get(key);
  if (hit) return hit;
  const out = paint(look, gear, pose, facing, px);
  baked.set(key, out);
  return out;
}

/**
 * A frame painted at `px` tall into a fresh bitmap, not kept; `load` sizes a carried bundle.
 * `shadow` false leaves the ground shadow out, for the landing, which casts its own.
 */
export function paint(
  look: Look,
  gear: Gear,
  pose: Pose,
  facing: Facing,
  px: number,
  load: Load = 3,
  shadow = true,
): Baked {
  const f = buildFrame(look, gear, pose, facing, load);
  const k = px / TALL;
  const pad = Math.ceil(contourPx(px)) + 3;
  const [x0, x1, y0, y1] = extent(f);
  const ax = Math.ceil(-x0 * k) + pad;
  const ay = Math.ceil(-y0 * k) + pad;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil((x1 - x0) * k) + pad * 2 + 1;
  canvas.height = Math.ceil((y1 - y0) * k) + pad * 2 + 1;
  const g = context2d(canvas);
  paintFrame(g, f, ax, ay, px, { shadow: false });
  if (shadow) {
    // Under the figure.
    g.save();
    g.globalCompositeOperation = "destination-over";
    paintFrame(g, { ...f, parts: [] }, ax, ay, px, { shadow: true });
    g.restore();
  }
  const tip = f.tip ? ([ax + f.tip[0] * k, ay + f.tip[1] * k] as const) : null;
  const hand = f.hand ? ([ax + f.hand[0] * k, ay + f.hand[1] * k] as const) : null;
  const work = f.work ? ([ax + f.work[0] * k, ay + f.work[1] * k] as const) : null;
  return { canvas, ax, ay, tip, hand, work };
}

/** Draws a baked frame with its ground anchor at (x, y). */
export function blit(
  g: CanvasRenderingContext2D,
  look: Look,
  gear: Gear,
  pose: Pose,
  facing: Facing,
  x: number,
  y: number,
  px: number,
): void {
  const b = bake(look, gear, pose, facing, px);
  g.drawImage(b.canvas, Math.round(x - b.ax), Math.round(y - b.ay));
}
