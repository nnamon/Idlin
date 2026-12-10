// Draws a citizen frame on a Canvas 2D context at a height in pixels, the way
// art.md section 2 lays a composed drawing: every part grown by the contour in
// ink first, so one line runs round the whole figure, then the fills on their
// points. The contour is 2 px under 60 px tall and 3 px from 100 px. A part
// marked `line` also gets a thinner ink rim laid under its own fill, which
// shows where it crosses another part. Every size keeps a material's three
// tones (art.md, section 3). At landing size (48 px and under) the finest
// parts drop out; at 150 px and over a few light flecks run along lit plate
// edges.

import type { Frame } from "./figure.ts";
import { INK, IRON, IRON_EDGE, SHADOW } from "./look.ts";
import { TALL } from "./pose.ts";

export interface PaintOptions {
  /** Draw the ground shadow under the feet. */
  readonly shadow?: boolean;
  /** Draw the grown silhouette alone in this one colour. */
  readonly solid?: string;
}

/**
 * A 2D context kept in memory rather than on the GPU: thousands of small flat paths raster far
 * faster there, and the sheet reads the same either way.
 */
export const context2d = (canvas: HTMLCanvasElement): CanvasRenderingContext2D =>
  canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;

/** True for the landing size, where the finest parts drop out. */
export const isSmall = (px: number): boolean => px <= 48;
/** Whether a part is drawn at `px`. */
export const shown = (part: Frame["parts"][number], px: number): boolean =>
  !(isSmall(px) ? part.fine : part.coarse) && px >= part.from;
/** The contour's width in pixels for a figure `px` tall (art.md, section 2). */
export const contourPx = (px: number): number => (px < 60 ? 2 : px >= 100 ? 3 : 2 + (px - 60) / 40);
/** The width of the ink rim round a `line` part, in pixels. */
export const rimPx = (px: number): number => (px < 60 ? 1.5 : contourPx(px) * 0.75);

type Poly = Frame["parts"][number]["polys"][number];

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
  const ink = contourPx(px);
  const X = (u: number): number => x + u * k;
  const Y = (v: number): number => y + v * k;
  const trace = (poly: Poly): void => {
    for (let i = 0; i < poly.pts.length; i += 2) {
      const px2 = X(poly.pts[i] as number);
      const py2 = Y(poly.pts[i + 1] as number);
      if (i === 0) g.moveTo(px2, py2);
      else g.lineTo(px2, py2);
    }
    g.closePath();
  };
  /** Traces a face anticlockwise on screen whichever way it was wound. */
  const wound = (poly: Poly): void => {
    const p = poly.pts;
    let area = 0;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
      area += ((p[j] as number) - (p[i] as number)) * ((p[j + 1] as number) + (p[i + 1] as number));
    if (area >= 0) {
      trace(poly);
      return;
    }
    for (let i = p.length - 2; i >= 0; i -= 2) {
      const px2 = X(p[i] as number);
      const py2 = Y(p[i + 1] as number);
      if (i === p.length - 2) g.moveTo(px2, py2);
      else g.lineTo(px2, py2);
    }
    g.closePath();
  };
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
  const parts = frame.parts.filter((p) => shown(p, px));
  // The ink: every part grown by the contour, as one path. Stroking a part's outline grows it as
  // far as stroking each of its faces would, since the fills below cover the inside, and costs a
  // fraction of it.
  g.fillStyle = options.solid ?? INK;
  g.strokeStyle = options.solid ?? INK;
  g.lineWidth = 2 * ink;
  g.beginPath();
  for (const part of parts) {
    if (part.bare) continue;
    for (const [x0, y0, x1, y1] of part.edges as [number, number, number, number][]) {
      g.moveTo(X(x0), Y(y0));
      g.lineTo(X(x1), Y(y1));
    }
  }
  g.stroke();
  if (options.solid) {
    // The fills below cover the inside of the ink; a silhouette fills it itself, a face at a
    // time, so faces wound opposite ways don't cancel.
    for (const part of parts) {
      for (const poly of part.polys) {
        g.beginPath();
        trace(poly);
        g.fill();
      }
    }
    g.restore();
    return;
  }
  const rim = rimPx(px);
  for (const part of parts) {
    if (part.line) {
      // The rim: the part's outline stroked under its own fill, so half of it shows outside.
      g.strokeStyle = INK;
      g.lineWidth = 2 * rim;
      g.beginPath();
      for (const [x0, y0, x1, y1] of part.edges as [number, number, number, number][]) {
        g.moveTo(X(x0), Y(y0));
        g.lineTo(X(x1), Y(y1));
      }
      g.stroke();
    }
    // The part's whole shape in one of its tones first, every face wound the same way so they
    // join, so the ink under it can't show through the seams between faces.
    const used = [0, 0, 0];
    for (const poly of part.polys) used[poly.tone] = (used[poly.tone] as number) + 1;
    g.fillStyle = part.tones[used[1] ? 1 : used[0] ? 0 : 2];
    g.beginPath();
    for (const poly of part.polys) wound(poly);
    g.fill();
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
      const colour = part.tones[poly.tone];
      if (colour !== run || part.sheet) {
        flush();
        run = colour;
        g.beginPath();
      }
      trace(poly);
    }
    flush();
    if (part.flecks && px >= 150) flecks(g, part, X, Y, ink, k);
  }
  g.restore();
}

/** A colour as [r, g, b], 0 to 255. */
export const rgbOf = (hex: string): [number, number, number] => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
];

/** The colours a frame is painted in at `px`: each part's tones as drawn there, and the ink. */
export function coloursOf(frame: Frame, px: number): string[] {
  const out = new Set<string>([INK]);
  for (const part of frame.parts) {
    if (!shown(part, px)) continue;
    for (const poly of part.polys) out.add(part.tones[poly.tone]);
  }
  return [...out];
}

/**
 * Of `colours`, the one nearest (r, g, b). A pixel at landing size is counted as the tone it is
 * nearest, which is how the art brief on #768 counts dye, pale canvas and the blade's light.
 */
export function nearest(r: number, g: number, b: number, colours: readonly string[]): string {
  let best = colours[0] as string;
  let least = Number.POSITIVE_INFINITY;
  for (const c of colours) {
    const [cr, cg, cb] = rgbOf(c);
    const d = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2;
    if (d < least) {
      least = d;
      best = c;
    }
  }
  return best;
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
  g.lineWidth = Math.max(1, ink * 0.4);
  for (const c of lit) {
    const [x0, y0, x1, y1] = c.e as [number, number, number, number];
    const inset = (ink * 1.2) / k;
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
