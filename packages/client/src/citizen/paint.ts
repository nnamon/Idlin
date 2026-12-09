// Draws a citizen frame on a Canvas 2D context at a height in pixels. The ink
// is 1.3% of the figure's height and never under 1 px; at landing size
// (48 px and under) each material keeps two values and the finest parts drop
// out; at 150 px and over a few light flecks run along lit plate edges.

import type { Frame } from "./figure.ts";
import { INK, IRON, IRON_EDGE, SHADOW } from "./look.ts";
import { project } from "./mesh.ts";
import { TALL } from "./pose.ts";

export interface PaintOptions {
  /** Draw the ground shadow under the feet. */
  readonly shadow?: boolean;
  /** Draw every part in this one colour, for a silhouette. */
  readonly solid?: string;
  /** Cover everything above the collar with a flat block of this colour. */
  readonly hood?: string;
}

/**
 * A 2D context kept in memory rather than on the GPU: thousands of small flat paths raster far
 * faster there, and the sheet reads the same either way.
 */
export const context2d = (canvas: HTMLCanvasElement): CanvasRenderingContext2D =>
  canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;

/** True for the landing size, where a material keeps two values. */
export const isSmall = (px: number): boolean => px <= 48;
export const inkWidth = (px: number): number => Math.max(1, px * 0.013);

/** Draws `frame` with its ground anchor at (x, y), `px` tall from sole to crown. */
export function paintFrame(
  g: CanvasRenderingContext2D,
  frame: Frame,
  x: number,
  y: number,
  px: number,
  options: PaintOptions = {},
): void {
  const k = px / TALL;
  const small = isSmall(px);
  const ink = inkWidth(px);
  const X = (u: number): number => x + u * k;
  const Y = (v: number): number => y + v * k;
  g.save();
  g.lineJoin = "round";
  g.lineCap = "round";
  if (options.shadow !== false) {
    const [cx, cy, rx, ry] = frame.shadow;
    g.fillStyle = `${SHADOW}66`;
    g.beginPath();
    g.ellipse(X(cx), Y(cy), rx * k, ry * k, 0, 0, Math.PI * 2);
    g.fill();
  }
  for (const part of frame.parts) {
    if (small && part.fine) continue;
    // Runs of faces in one colour go down as one path, in the order they were sorted.
    let run: string | null = null;
    const flush = (): void => {
      if (run === null) return;
      g.fillStyle = run;
      g.strokeStyle = run;
      g.lineWidth = 0.6;
      g.fill();
      g.stroke();
    };
    for (const poly of part.polys) {
      const tone = small && poly.tone === 2 ? 1 : poly.tone;
      const colour = options.solid ?? part.tones[tone];
      if (colour !== run || part.sheet) {
        flush();
        run = colour;
        g.beginPath();
      }
      for (let i = 0; i < poly.pts.length; i += 2) {
        const px2 = X(poly.pts[i] as number);
        const py2 = Y(poly.pts[i + 1] as number);
        if (i === 0) g.moveTo(px2, py2);
        else g.lineTo(px2, py2);
      }
      g.closePath();
    }
    flush();
    g.strokeStyle = options.solid ?? INK;
    g.lineWidth = ink;
    g.beginPath();
    for (const [x0, y0, x1, y1] of part.edges as [number, number, number, number][]) {
      g.moveTo(X(x0), Y(y0));
      g.lineTo(X(x1), Y(y1));
    }
    g.stroke();
    if (part.flecks && px >= 150 && !options.solid) flecks(g, part, X, Y, ink, k);
  }
  if (options.hood) {
    // Everything drawn for the head, down to the collar's top, under one flat block.
    let x0 = Number.POSITIVE_INFINITY;
    let x1 = Number.NEGATIVE_INFINITY;
    let y0 = Number.POSITIVE_INFINITY;
    let y1 = Number.NEGATIVE_INFINITY;
    for (const part of frame.parts) {
      if (!part.id.startsWith("helm")) continue;
      for (const poly of part.polys) {
        for (let i = 0; i < poly.pts.length; i += 2) {
          x0 = Math.min(x0, poly.pts[i] as number);
          x1 = Math.max(x1, poly.pts[i] as number);
          y0 = Math.min(y0, poly.pts[i + 1] as number);
          y1 = Math.max(y1, poly.pts[i + 1] as number);
        }
      }
    }
    const head = frame.skeleton.head;
    const collar = project([head.o[0], head.o[1], head.o[2] + 3]);
    const m = 4 + ink / k;
    g.fillStyle = options.hood;
    g.fillRect(X(x0 - m), Y(y0 - m), (x1 - x0 + 2 * m) * k, (Math.max(y1, collar[1]) - y0 + m) * k);
  }
  g.restore();
}

/** A few short strokes of the light value inside the part's upper-left edges. */
function flecks(
  g: CanvasRenderingContext2D,
  part: Frame["parts"][number],
  X: (u: number) => number,
  Y: (v: number) => number,
  ink: number,
  k: number,
): void {
  let cx = 0;
  let cy = 0;
  let n = 0;
  for (const p of part.polys) {
    for (let i = 0; i < p.pts.length; i += 2) {
      cx += p.pts[i] as number;
      cy += p.pts[i + 1] as number;
      n++;
    }
  }
  cx /= n;
  cy /= n;
  const lit = part.edges
    .map(([x0, y0, x1, y1]) => {
      const mx = ((x0 as number) + (x1 as number)) / 2 - cx;
      const my = ((y0 as number) + (y1 as number)) / 2 - cy;
      const l = Math.hypot(mx, my) || 1;
      const toward = (-mx - my) / (l * Math.SQRT2);
      const long = Math.hypot((x1 as number) - (x0 as number), (y1 as number) - (y0 as number));
      return { e: [x0, y0, x1, y1] as number[], toward, long, mx: mx / l, my: my / l };
    })
    .filter((c) => c.toward > 0.75 && c.long * k > 5)
    .sort((a, b) => b.long - a.long)
    .slice(0, 2);
  g.strokeStyle = part.tones === IRON ? IRON_EDGE : part.tones[2];
  g.lineWidth = Math.max(1, ink * 0.55);
  for (const c of lit) {
    const [x0, y0, x1, y1] = c.e as [number, number, number, number];
    const inset = (ink * 1.6) / k;
    const ax = x0 + (x1 - x0) * 0.25 - c.mx * inset;
    const ay = y0 + (y1 - y0) * 0.25 - c.my * inset;
    const bx = x0 + (x1 - x0) * 0.7 - c.mx * inset;
    const by = y0 + (y1 - y0) * 0.7 - c.my * inset;
    g.beginPath();
    g.moveTo(X(ax), Y(ay));
    g.lineTo(X(bx), Y(by));
    g.stroke();
  }
}
