// A set piece of the landing as drawn: filled polygons, ink segments and the
// odd word, in pixels from its ground anchor at (0, 0), back to front. Solids
// built from citizen/mesh.ts come out through the same `render` and `order`
// the citizen uses, so they share its light, its three values a material (two
// at landing size) and its ink. Pieces are baked to bitmaps and packed into an
// atlas with their anchors, the way citizen/atlas.ts packs a look (#753).

import { INK, SHADOW, type Tones } from "../citizen/look.ts";
import { type Mesh, order, type Part2, type Part3, render } from "../citizen/mesh.ts";
import { TALL } from "../citizen/pose.ts";

export type Op =
  /** A filled polygon: x0, y0, x1, y1, ... */
  | { readonly k: "fill"; readonly pts: readonly number[]; readonly c: string }
  /** Separate ink segments: x0, y0, x1, y1 each. */
  | { readonly k: "segs"; readonly pts: readonly number[]; readonly c: string; readonly w: number }
  /** An open or closed stroke through the points. */
  | {
      readonly k: "line";
      readonly pts: readonly number[];
      readonly c: string;
      readonly w: number;
      readonly closed?: boolean;
    }
  /** A word centred on (x, y), its baseline a third of its size below. */
  | {
      readonly k: "text";
      readonly s: string;
      readonly x: number;
      readonly y: number;
      readonly size: number;
      readonly c: string;
    };

export interface Drawing {
  readonly key: string;
  readonly ops: readonly Op[];
  /** Bounds in pixels from the ground anchor: x0, y0, x1, y1. */
  readonly box: readonly [number, number, number, number];
  /**
   * On a site, the point a worker's work anchor goes on, in pixels from the ground anchor, by the
   * way the worker faces: N for one standing south of it and facing north, and so on.
   */
  readonly works?: Works;
}

/** A shadow on the ground, at the citizens' fixed strength. */
export const SHADE = `${SHADOW}66`;
export { INK };

/** True for the landing size, where a material keeps two values (as citizen/paint.ts). */
export const isSmall = (citizenPx: number): boolean => citizenPx <= 48;
/** The ink's width for a figure-scale drawing: 1 px at landing size. */
export const inkOf = (citizenPx: number): number => Math.max(1, citizenPx * 0.013);
/** Pixels a citizen unit at a citizen height. */
export const unitPx = (citizenPx: number): number => citizenPx / TALL;

/** Bounds of a list of ops. */
export function boxOf(ops: readonly Op[]): [number, number, number, number] {
  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (const op of ops) {
    if (op.k === "text") {
      const w = op.s.length * op.size * 0.32;
      x0 = Math.min(x0, op.x - w);
      x1 = Math.max(x1, op.x + w);
      y0 = Math.min(y0, op.y - op.size * 0.7);
      y1 = Math.max(y1, op.y + op.size * 0.4);
      continue;
    }
    const grow = op.k === "fill" ? 0 : op.w / 2;
    for (let i = 0; i < op.pts.length; i += 2) {
      const x = op.pts[i] as number;
      const y = op.pts[i + 1] as number;
      x0 = Math.min(x0, x - grow);
      x1 = Math.max(x1, x + grow);
      y0 = Math.min(y0, y - grow);
      y1 = Math.max(y1, y + grow);
    }
  }
  return [x0, y0, x1, y1];
}

/** Work points by the worker's facing. */
export type Works = Readonly<Partial<Record<"N" | "E" | "S" | "W", readonly [number, number]>>>;

const shift = (w: Works | undefined, dx: number, dy: number): Works | null =>
  w
    ? Object.fromEntries(
        Object.entries(w).map(([f, p]) => {
          const [x, y] = p as readonly [number, number];
          return [f, [x + dx, y + dy]];
        }),
      )
    : null;

export const drawing = (key: string, ops: Op[], works?: Works): Drawing => ({
  key,
  ops,
  box: boxOf(ops),
  ...(works ? { works } : {}),
});

/** Every colour a drawing is painted in. */
export function coloursOf(d: Drawing): string[] {
  return [...new Set(d.ops.map((op) => op.c))];
}

/**
 * Solids as ops: each part projected, shaded and sorted as the citizen's are, at `k` pixels a
 * unit, with ink round what shows. `ink` is the ink's width in pixels. At landing size a
 * material keeps two values: the citizen keeps shade and base, and the land keeps base and
 * light (`lit`), as the monster sheet does, so a rock's top still takes the sun.
 */
export function solidOps(
  parts: readonly Part3[],
  k: number,
  small: boolean,
  ink: number,
  lit = false,
): Op[] {
  const drawn: Part2[] = order(parts.flatMap(render));
  const ops: Op[] = [];
  for (const part of drawn) {
    for (const poly of part.polys) {
      const tone = !small ? poly.tone : lit ? Math.max(1, poly.tone) : Math.min(1, poly.tone);
      ops.push({ k: "fill", pts: poly.pts.map((v) => v * k), c: part.tones[tone as 0 | 1 | 2] });
    }
    const segs: number[] = [];
    for (const e of part.edges) for (const v of e) segs.push(v * k);
    if (segs.length > 0) ops.push({ k: "segs", pts: segs, c: INK, w: ink });
  }
  return ops;
}

/** A part for `solidOps`. */
export const part = (id: string, tones: Tones, mesh: Mesh, extra: Partial<Part3> = {}): Part3 => ({
  id,
  tones,
  mesh,
  ...extra,
});

/** A small seeded generator, 0 to 1. */
export function rng(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type P2 = readonly [number, number];

/** The convex hull of points, as a flat list. */
export function hull(points: readonly P2[]): number[] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts.flat();
  const turn = (o: P2, a: P2, b: P2): number =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: readonly P2[]): P2[] => {
    const out: P2[] = [];
    for (const p of list) {
      while (out.length >= 2 && turn(out[out.length - 2] as P2, out[out.length - 1] as P2, p) <= 0)
        out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(pts), ...half([...pts].reverse())].flat();
}

/** An ellipse as a polygon. */
export function ellipse(x: number, y: number, rx: number, ry: number, n = 16): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push(x + Math.cos(a) * rx, y + Math.sin(a) * ry);
  }
  return out;
}

/** Paints ops onto a 2D context with the anchor at (x, y), `s` times their size. */
export function paintOps(
  g: CanvasRenderingContext2D,
  ops: readonly Op[],
  x: number,
  y: number,
  s = 1,
): void {
  g.save();
  g.lineJoin = "round";
  g.lineCap = "round";
  for (const op of ops) {
    if (op.k === "text") {
      g.fillStyle = op.c;
      g.font = `${op.size * s}px sans-serif`;
      g.textAlign = "center";
      g.fillText(op.s, x + op.x * s, y + op.y * s + op.size * s * 0.34);
      continue;
    }
    g.beginPath();
    const p = op.pts;
    if (op.k === "segs") {
      for (let i = 0; i + 3 < p.length; i += 4) {
        g.moveTo(x + (p[i] as number) * s, y + (p[i + 1] as number) * s);
        g.lineTo(x + (p[i + 2] as number) * s, y + (p[i + 3] as number) * s);
      }
    } else {
      for (let i = 0; i + 1 < p.length; i += 2) {
        const px = x + (p[i] as number) * s;
        const py = y + (p[i + 1] as number) * s;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      if (op.k === "fill" || op.closed) g.closePath();
    }
    if (op.k === "fill") {
      g.fillStyle = op.c;
      g.fill();
      // A hairline in the same colour closes the seams between neighbouring faces.
      if (!op.c.startsWith(SHADOW)) {
        g.strokeStyle = op.c;
        g.lineWidth = 0.6;
        g.stroke();
      }
    } else {
      g.strokeStyle = op.c;
      g.lineWidth = op.w * s;
      g.stroke();
    }
  }
  g.restore();
}

/** A drawing baked to a bitmap: the canvas and where its ground anchor falls in it. */
export interface Baked {
  readonly canvas: HTMLCanvasElement;
  readonly ax: number;
  readonly ay: number;
  readonly works: Works | null;
}

const baked = new Map<string, Baked>();

export const context2d = (canvas: HTMLCanvasElement): CanvasRenderingContext2D =>
  canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;

/** A drawing painted once into a bitmap with a pad round it, kept by its key. */
export function bakeDrawing(d: Drawing, pad = 2): Baked {
  const hit = baked.get(d.key);
  if (hit) return hit;
  const [x0, y0, x1, y1] = d.box;
  const ax = Math.ceil(-x0) + pad;
  const ay = Math.ceil(-y0) + pad;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(x1 - x0) + pad * 2 + 1);
  canvas.height = Math.max(1, Math.ceil(y1 - y0) + pad * 2 + 1);
  paintOps(context2d(canvas), d.ops, ax, ay);
  const out = { canvas, ax, ay, works: shift(d.works, ax, ay) };
  baked.set(d.key, out);
  return out;
}

export interface Cell {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** The ground anchor from the cell's top left. */
  readonly ax: number;
  readonly ay: number;
  /** A site's work points from the cell's top left. */
  readonly works: Works | null;
}

export interface Packed {
  readonly width: number;
  readonly height: number;
  readonly cells: ReadonlyMap<string, Cell>;
}

/**
 * Lays drawings out in rows `width` pixels wide, as `packAtlas` in lookdev/c-monster-atlas.ts
 * does, with the anchors the bitmaps would have. Pure, so the tests can check it.
 */
export function packDrawings(list: readonly Drawing[], width = 2048, pad = 2): Packed {
  const cells = new Map<string, Cell>();
  let x = 0;
  let y = 0;
  let row = 0;
  for (const d of list) {
    const [x0, y0, x1, y1] = d.box;
    const ax = Math.ceil(-x0) + pad;
    const ay = Math.ceil(-y0) + pad;
    const w = Math.max(1, Math.ceil(x1 - x0) + pad * 2 + 1);
    const h = Math.max(1, Math.ceil(y1 - y0) + pad * 2 + 1);
    if (x + w > width) {
      x = 0;
      y += row;
      row = 0;
    }
    cells.set(d.key, { key: d.key, x, y, w, h, ax, ay, works: shift(d.works, ax, ay) });
    x += w;
    row = Math.max(row, h);
  }
  return { width, height: y + row, cells };
}

/** The packed drawings painted into one bitmap, for the renderer's texture. */
export function bakeAtlas(
  list: readonly Drawing[],
  width = 2048,
): {
  canvas: HTMLCanvasElement;
  packed: Packed;
} {
  const packed = packDrawings(list, width);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.max(1, packed.height);
  const g = context2d(canvas);
  for (const d of list) {
    const c = packed.cells.get(d.key) as Cell;
    paintOps(g, d.ops, c.x + c.ax, c.y + c.ay);
  }
  return { canvas, packed };
}
