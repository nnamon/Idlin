// A citizen frame painted in software the way paintFrame paints it, as
// pixels, for the tests to measure without a canvas: the parts grown by the
// contour in ink, then each part's rim if it has one and its fills.

import { extent } from "./atlas.ts";
import type { Frame } from "./figure.ts";
import { DYE_TONES, INK, IRON, MAIL, SHADOW, STEEL } from "./look.ts";
import { coloursOf, contourPx, nearest, rgbOf, rimPx, shown } from "./paint.ts";
import { TALL } from "./pose.ts";

export interface Soft {
  readonly w: number;
  readonly h: number;
  /** The ground anchor, in pixels from the top left. */
  readonly ax: number;
  readonly ay: number;
  /** Each pixel's colour, averaged over its samples: r, g, b. */
  readonly rgb: Float64Array;
  /** The part that painted most of each pixel's samples last, "ink" for the contour, or "". */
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

/** Far enough to stand for no sample at all. */
const FAR = 1e12;

/** The squared distance transform of one row or column (Felzenszwalb and Huttenlocher). */
function edt1(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array): void {
  const cut = (q: number, p: number): number =>
    ((f[q] as number) + q * q - ((f[p] as number) + p * p)) / (2 * q - 2 * p);
  let k = 0;
  v[0] = 0;
  z[0] = Number.NEGATIVE_INFINITY;
  z[1] = Number.POSITIVE_INFINITY;
  for (let q = 1; q < n; q++) {
    let s = cut(q, v[k] as number);
    while (s <= (z[k] as number)) {
      k--;
      s = cut(q, v[k] as number);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Number.POSITIVE_INFINITY;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while ((z[k + 1] as number) < q) k++;
    const p = v[k] as number;
    d[q] = (q - p) ** 2 + (f[p] as number);
  }
}

/** Each sample's squared distance to the nearest set sample of `mask`, `w` by `h`. */
export function distances(mask: Uint8Array, w: number, h: number): Float64Array {
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  const out = new Float64Array(w * h);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = mask[y * w + x] ? 0 : FAR;
    edt1(f, h, d, v, z);
    for (let y = 0; y < h; y++) out[y * w + x] = d[y] as number;
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = out[y * w + x] as number;
    edt1(f, w, d, v, z);
    for (let x = 0; x < w; x++) out[y * w + x] = d[x] as number;
  }
  return out;
}

/** Paints `frame` at `px` tall over `bg`, the whole grown silhouette in `solid` if given. */
export function soft(frame: Frame, px: number, bg: string, solid?: string): Soft {
  const k = px / TALL;
  const ink = contourPx(px);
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
  /** Calls `put` for each sample a polygon covers, with the fills' slight overdraw. */
  const fill = (poly: { pts: readonly number[] }, put: (i: number) => void): void => {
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
        if (inside(pts, sx, sy) || segs.some((s) => near(sx, sy, s, r))) put(j * sw + i);
      }
    }
  };
  const parts = frame.parts.filter((p) => shown(p, px));
  // The ink: every part but the bare ones, grown by the contour.
  const mask = new Uint8Array(sw * sh);
  for (const part of parts) {
    if (part.bare) continue;
    for (const poly of part.polys)
      fill(poly, (i) => {
        mask[i] = 1;
      });
  }
  const far = distances(mask, sw, sh);
  const reach = (ink * SAMPLES) ** 2;
  for (let i = 0; i < sw * sh; i++) {
    if ((far[i] as number) <= reach) {
      col[i] = solid ?? INK;
      own[i] = "ink";
    }
  }
  const rim = rimPx(px) * SAMPLES;
  for (const part of parts) {
    if (solid) {
      if (part.bare)
        for (const poly of part.polys)
          fill(poly, (i) => {
            col[i] = solid;
            own[i] = part.id;
          });
      continue;
    }
    if (part.line) {
      for (const [ex0, ey0, ex1, ey1] of part.edges as [number, number, number, number][]) {
        const s = [X(ex0), Y(ey0), X(ex1), Y(ey1)];
        const [bx0, bx1, by0, by1] = box(
          [s[0] as number, s[2] as number],
          [s[1] as number, s[3] as number],
          rim,
        );
        for (let j = by0; j <= by1; j++) {
          for (let i = bx0; i <= bx1; i++) {
            if (near(i + 0.5, j + 0.5, s, rim)) {
              col[j * sw + i] = INK;
              own[j * sw + i] = part.id;
            }
          }
        }
      }
    }
    for (const poly of part.polys) {
      const colour = part.tones[poly.tone];
      fill(poly, (i) => {
        col[i] = colour;
        own[i] = part.id;
      });
    }
  }
  // Down to pixels, over transparent; then the shadow and ground under it.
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

/** The shares of a figure's painted pixels at 40 px. */
export interface Shares {
  /** In the first dye: the surcoat, the sleeves of a tunic and the cloak. */
  readonly first: number;
  /** The first dye's share of the figure without what it carries: weapon, shield, quiver, haul. */
  readonly body: number;
  /** In the second dye: the belt, the bandana or crest, the shield's face, the pennon. */
  readonly second: number;
  /** In the steel and mail tones. */
  readonly metal: number;
}

/** The parts a citizen carries rather than wears. */
const CARRIED = /^(w\.|shield|quiver|bundle|tool)/;

/**
 * How much of a frame shows in each dye and in steel at 40 px over `bg`. The pixels counted are
 * those a part paints most of, so the contour round the figure is left out. A pixel counts for a
 * dye when the part that paints it is in that dye and the pixel isn't nearest the ink, so the
 * rims inside the figure count as figure that is neither; steel is counted by colour.
 */
export function sharesOf(frame: Frame, bg: string): Shares {
  const s = soft(frame, 40, bg);
  const first = DYE_TONES[frame.look.first];
  const second = DYE_TONES[frame.look.second];
  const metal = [...IRON, ...MAIL, ...STEEL] as readonly string[];
  const tones = new Map(frame.parts.map((p) => [p.id, p.tones]));
  let all = 0;
  let worn = 0;
  const n = { first: 0, body: 0, second: 0, metal: 0 };
  for (let i = 0; i < s.w * s.h; i++) {
    const o = s.owner[i] as string;
    if (o === "" || o === "ink") continue;
    all++;
    const carried = CARRIED.test(o);
    if (!carried) worn++;
    const c = nearest(
      s.rgb[i * 3] as number,
      s.rgb[i * 3 + 1] as number,
      s.rgb[i * 3 + 2] as number,
      s.colours,
    );
    if (c === INK) continue;
    const t = tones.get(o);
    if (t === first) {
      n.first++;
      if (!carried) n.body++;
    } else if (t === second) n.second++;
    else if (metal.includes(c)) n.metal++;
  }
  return {
    first: n.first / all,
    body: n.body / worn,
    second: n.second / all,
    metal: n.metal / all,
  };
}
