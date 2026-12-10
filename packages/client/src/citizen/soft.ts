// A citizen frame painted in software the way paintFrame and the atlas paint
// it, as pixels, for the tests to measure without a canvas.

import { extent } from "./atlas.ts";
import type { Frame } from "./figure.ts";
import { INK, SHADOW } from "./look.ts";
import { coloursOf, inkOf, inkWidth, isSmall, nearest, rgbOf } from "./paint.ts";
import { TALL } from "./pose.ts";

export interface Soft {
  readonly w: number;
  readonly h: number;
  /** The ground anchor, in pixels from the top left. */
  readonly ax: number;
  readonly ay: number;
  /** Each pixel's colour, averaged over its samples: r, g, b. */
  readonly rgb: Float64Array;
  /** The part that painted most of each pixel's samples last, "ink" for the outer contour, or "". */
  readonly owner: string[];
  /** The colours a pixel can be counted as: the figure's, the ground and the shadowed ground. */
  readonly colours: string[];
}

const SAMPLES = 4;

/** The ground under the ground shadow, which is SHADOW at 0x66. */
export const shade = (bg: string): string => {
  const a = 0x66 / 255;
  const [r, g, b] = rgbOf(bg);
  const [sr, sg, sb] = rgbOf(SHADOW);
  const hex = (v: number): string => Math.round(v).toString(16).padStart(2, "0");
  return `#${hex(r + (sr - r) * a)}${hex(g + (sg - g) * a)}${hex(b + (sb - b) * a)}`;
};

function inside(pts: number[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const xi = pts[i] as number;
    const yi = pts[i + 1] as number;
    const xj = pts[j] as number;
    const yj = pts[j + 1] as number;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Paints `frame` at `px` tall over `bg`, every part in `solid` if given, with the outer contour. */
export function soft(frame: Frame, px: number, bg: string, solid?: string): Soft {
  const k = px / TALL;
  const small = isSmall(px);
  const ink = inkWidth(px);
  const pad = Math.ceil(ink) + 3;
  const [x0, x1, y0, y1] = extent(frame);
  const ax = Math.ceil(-x0 * k) + pad;
  const ay = Math.ceil(-y0 * k) + pad;
  const w = Math.ceil((x1 - x0) * k) + pad * 2 + 1;
  const h = Math.ceil((y1 - y0) * k) + pad * 2 + 1;
  const sw = w * SAMPLES;
  const sh = h * SAMPLES;
  const col = new Array<string>(sw * sh).fill("");
  const own = new Array<string>(sw * sh).fill("");
  const X = (u: number): number => (ax + u * k) * SAMPLES;
  const Y = (v: number): number => (ay + v * k) * SAMPLES;
  const box = (xs: number[], ys: number[], r: number): [number, number, number, number] => [
    Math.max(0, Math.floor(Math.min(...xs) - r)),
    Math.min(sw - 1, Math.ceil(Math.max(...xs) + r)),
    Math.max(0, Math.floor(Math.min(...ys) - r)),
    Math.min(sh - 1, Math.ceil(Math.max(...ys) + r)),
  ];
  const near = (x: number, y: number, s: number[], r: number): boolean => {
    const [ax0, ay0, ax1, ay1] = s as [number, number, number, number];
    const dx = ax1 - ax0;
    const dy = ay1 - ay0;
    const l = dx * dx + dy * dy;
    const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax0) * dx + (y - ay0) * dy) / l));
    return Math.hypot(x - ax0 - dx * t, y - ay0 - dy * t) <= r;
  };
  for (const part of frame.parts) {
    if (small ? part.fine : part.coarse) continue;
    for (const poly of part.polys) {
      const colour = solid ?? part.tones[poly.tone];
      const xs: number[] = [];
      const ys: number[] = [];
      for (let i = 0; i < poly.pts.length; i += 2) {
        xs.push(X(poly.pts[i] as number));
        ys.push(Y(poly.pts[i + 1] as number));
      }
      const pts = xs.flatMap((x, i) => [x, ys[i] as number]);
      const segs = xs.map((x, i) => {
        const n = (i + 1) % xs.length;
        return [x, ys[i] as number, xs[n] as number, ys[n] as number];
      });
      const r = 0.3 * SAMPLES;
      const [bx0, bx1, by0, by1] = box(xs, ys, r);
      for (let j = by0; j <= by1; j++) {
        for (let i = bx0; i <= bx1; i++) {
          const sx = i + 0.5;
          const sy = j + 0.5;
          if (inside(pts, sx, sy) || segs.some((s) => near(sx, sy, s, r))) {
            col[j * sw + i] = colour;
            own[j * sw + i] = part.id;
          }
        }
      }
    }
    const r = (ink / 2) * SAMPLES;
    for (const [ex0, ey0, ex1, ey1] of part.edges as [number, number, number, number][]) {
      const s = [X(ex0), Y(ey0), X(ex1), Y(ey1)];
      const [bx0, bx1, by0, by1] = box(
        [s[0] as number, s[2] as number],
        [s[1] as number, s[3] as number],
        r,
      );
      for (let j = by0; j <= by1; j++) {
        for (let i = bx0; i <= bx1; i++) {
          if (near(i + 0.5, j + 0.5, s, r)) {
            col[j * sw + i] = solid ?? inkOf(part, small);
            own[j * sw + i] = part.id;
          }
        }
      }
    }
  }
  // Down to pixels, over transparent; then the outer contour and the shadow and ground under it.
  const rgb = new Float64Array(w * h * 3);
  const alpha = new Float64Array(w * h);
  const owner = new Array<string>(w * h).fill("");
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const votes = new Map<string, number>();
      const p = y * w + x;
      for (let j = 0; j < SAMPLES; j++) {
        for (let i = 0; i < SAMPLES; i++) {
          const si = (y * SAMPLES + j) * sw + x * SAMPLES + i;
          const c = col[si] as string;
          if (c === "") continue;
          const v = rgbOf(c);
          for (let n = 0; n < 3; n++)
            rgb[p * 3 + n] = (rgb[p * 3 + n] as number) + (v[n] as number);
          alpha[p] = (alpha[p] as number) + 1;
          const o = own[si] as string;
          votes.set(o, (votes.get(o) ?? 0) + 1);
        }
      }
      const a = alpha[p] as number;
      if (a > 0) for (let n = 0; n < 3; n++) rgb[p * 3 + n] = (rgb[p * 3 + n] as number) / a;
      alpha[p] = a / SAMPLES ** 2;
      if ((alpha[p] as number) > 96 / 255)
        owner[p] = [...votes].sort((m, n) => n[1] - m[1])[0]?.[0] ?? "";
    }
  }
  const ink3 = rgbOf(solid ?? INK);
  const isSolid = (p: number): boolean => (alpha[p] as number) > 96 / 255;
  const rim: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (isSolid(p)) continue;
      if (
        (x > 0 && isSolid(p - 1)) ||
        (x + 1 < w && isSolid(p + 1)) ||
        (y > 0 && isSolid(p - w)) ||
        (y + 1 < h && isSolid(p + w))
      )
        rim.push(p);
    }
  }
  for (const p of rim) {
    const a = (alpha[p] as number) * 0.4;
    for (let n = 0; n < 3; n++)
      rgb[p * 3 + n] = (ink3[n] as number) + ((rgb[p * 3 + n] as number) - (ink3[n] as number)) * a;
    alpha[p] = 1;
    owner[p] = "ink";
  }
  const [cx, cy, rx, ry] = frame.shadow;
  const shadowed = shade(bg);
  const g3 = rgbOf(bg);
  const s3 = rgbOf(shadowed);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const a = alpha[p] as number;
      if (a >= 1) continue;
      const u = (x + 0.5 - ax) / k;
      const v = (y + 0.5 - ay) / k;
      const under = ((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2 <= 1 ? s3 : g3;
      for (let n = 0; n < 3; n++)
        rgb[p * 3 + n] = (rgb[p * 3 + n] as number) * a + (under[n] as number) * (1 - a);
    }
  }
  const colours = solid ? [solid, bg, shadowed] : [...coloursOf(frame, px), bg, shadowed];
  return { w, h, ax, ay, rgb, owner, colours };
}

/** How many pixels are nearest one of `tones`, of those painted mostly by a part `by` accepts. */
export function countNearest(
  s: Soft,
  tones: readonly string[],
  by: (id: string) => boolean = () => true,
): number {
  let n = 0;
  for (let i = 0; i < s.w * s.h; i++) {
    if (!by(s.owner[i] as string)) continue;
    if (
      tones.includes(
        nearest(
          s.rgb[i * 3] as number,
          s.rgb[i * 3 + 1] as number,
          s.rgb[i * 3 + 2] as number,
          s.colours,
        ),
      )
    )
      n++;
  }
  return n;
}

/** The pixels a flat-black figure covers at 40 px, keyed by their place from the ground anchor. */
export function blackMask(frame: Frame, bg: string, black = "#1c1c1c"): Set<string> {
  const s = soft(frame, 40, bg, black);
  const out = new Set<string>();
  for (let i = 0; i < s.w * s.h; i++) {
    if (
      nearest(
        s.rgb[i * 3] as number,
        s.rgb[i * 3 + 1] as number,
        s.rgb[i * 3 + 2] as number,
        s.colours,
      ) === black
    )
      out.add(`${(i % s.w) - s.ax},${Math.floor(i / s.w) - s.ay}`);
  }
  return out;
}
