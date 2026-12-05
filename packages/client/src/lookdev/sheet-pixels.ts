// What a sheet drawing lays, in pixels, for tests that measure the drawn
// result: each colour as it shows once later shapes have covered earlier ones,
// the parts of a colour thinner than 2 px, and a drawing's silhouette for
// telling builds apart. The same measure as the citizen sheet's test, made to
// take any sheet. Only tests import this.

import { Draw } from "./draw.ts";
import { type Body, drawBodies, type Look, type Shape } from "./model.ts";
import { recorder } from "./recorder.ts";

/** Samples a pixel each way. */
export const S = 8;

/** The colour on top at each sample of what a drawing lays, -1 where nothing is laid. */
export interface Laid {
  readonly top: Int32Array;
  readonly W: number;
  readonly H: number;
  /** The pixel the first sample is in. */
  readonly ox: number;
  readonly oy: number;
}

/**
 * A drawing as drawPose lays it, feet at (0, 0), facing right, `tall` sheet units drawn `px`
 * tall. What is laid translucent (the shadow on the ground) is left out: it is not part of the
 * body.
 */
export function laid(shapes: readonly Shape[], px: number, tall: number, look: Look): Laid {
  return laidBodies([{ shapes, x: 0, y: 0, k: px / tall, face: 1, seed: 0 }], px, look);
}

/**
 * Bodies as one drawing, as drawBodies lays them (a swarm's heap), `px` tall by their kind's
 * measure. Translucent shadows are left out, as in `laid`.
 */
export function laidBodies(bodies: readonly Body[], px: number, look: Look): Laid {
  const polys: { xy: number[]; rgb: number }[] = [];
  const take = (xy: number[], rgb: number, alpha: number): void => {
    if (alpha >= 1) polys.push({ xy, rgb });
  };
  const surface = {
    ...recorder(),
    poly(xy: ArrayLike<number>, n: number, rgb: number, alpha: number): void {
      take(Array.from(xy).slice(0, n * 2), rgb, alpha);
    },
    strip(xy: ArrayLike<number>, n: number, rgb: number, alpha: number): void {
      // Each step of the ribbon is a quad.
      for (let i = 0; i + 1 < n; i++) {
        const a = i * 4;
        const b = a + 4;
        const q = [xy[a], xy[a + 1], xy[b], xy[b + 1], xy[b + 2], xy[b + 3], xy[a + 2], xy[a + 3]];
        take(q as number[], rgb, alpha);
      }
    },
  };
  drawBodies(new Draw(surface), bodies, look, px);
  const all = polys.flatMap((p) => p.xy);
  const [x0, y0, x1, y1] = box(all);
  const ox = Math.floor(x0) - 2;
  const oy = Math.floor(y0) - 2;
  const W = (Math.ceil(x1) + 2 - ox) * S;
  const H = (Math.ceil(y1) + 2 - oy) * S;
  const top = new Int32Array(W * H).fill(-1);
  for (const { xy, rgb } of polys) {
    const [bx0, by0, bx1, by1] = box(xy);
    const n = xy.length / 2;
    for (let j = Math.max(0, Math.floor((by0 - oy) * S)); j < Math.min(H, (by1 - oy) * S); j++) {
      const y = oy + (j + 0.5) / S;
      for (let i = Math.max(0, Math.floor((bx0 - ox) * S)); i < Math.min(W, (bx1 - ox) * S); i++)
        if (winding(xy, n, ox + (i + 0.5) / S, y) !== 0) top[j * W + i] = rgb;
    }
  }
  return { top, W, H, ox, oy };
}

/** The left, top, right and bottom of points x, y, … */
export function box(pts: readonly number[]): [number, number, number, number] {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    x0 = Math.min(x0, pts[i] as number);
    x1 = Math.max(x1, pts[i] as number);
    y0 = Math.min(y0, pts[i + 1] as number);
    y1 = Math.max(y1, pts[i + 1] as number);
  }
  return [x0, y0, x1, y1];
}

/** The winding number of a closed polygon round (x, y): canvas's nonzero rule. */
export function winding(xy: readonly number[], n: number, x: number, y: number): number {
  let w = 0;
  for (let a = 0, c = n - 1; a < n; c = a++) {
    const xa = xy[a * 2] as number;
    const ya = xy[a * 2 + 1] as number;
    const xc = xy[c * 2] as number;
    const yc = xy[c * 2 + 1] as number;
    const side = (xa - xc) * (y - yc) - (x - xc) * (ya - yc);
    if (yc <= y) {
      if (ya > y && side > 0) w++;
    } else if (ya <= y && side < 0) w--;
  }
  return w;
}

/** The sharp corners of a drawing's filled and spot shapes on screen, as `laid` places them. */
export function corners(shapes: readonly Shape[], px: number, tall: number): number[] {
  const k = px / tall;
  const out: number[] = [];
  for (const s of shapes)
    if (s.role === "fill" || s.role === "spot")
      s.corners.forEach((c, i) => {
        if (c) out.push((s.pts[i * 2] as number) * k, (s.pts[i * 2 + 1] as number) * k);
      });
  return out;
}

/**
 * Thin parts larger than this, in square px, count. Smaller ones are where two edges meet at a
 * slant, as an eye under a brim or an arm across a cloak.
 */
export const THIN_PART = 2.5;

/**
 * Each colour's parts thinner than `w` px: what a disc `w` across, inside the colour, cannot
 * reach. Within 2.5 px of a sharp corner (a blade's point, a hat's tip) nothing counts. Returns
 * the connected thin parts over THIN_PART, as "colour, area, where".
 */
export function thinParts(l: Laid, sharp: readonly number[], w: number): string[] {
  const r2 = ((w / 2) * S - 0.5) ** 2;
  const pad = Math.ceil(w * S);
  const found: string[] = [];
  for (const rgb of new Set(l.top)) {
    if (rgb < 0) continue;
    let i0 = l.W;
    let j0 = l.H;
    let i1 = -1;
    let j1 = -1;
    for (let j = 0; j < l.H; j++)
      for (let i = 0; i < l.W; i++)
        if (l.top[j * l.W + i] === rgb) {
          i0 = Math.min(i0, i);
          j0 = Math.min(j0, j);
          i1 = Math.max(i1, i);
          j1 = Math.max(j1, j);
        }
    // The colour's box, with a margin of nothing round it.
    const W = i1 - i0 + 1 + pad * 2;
    const H = j1 - j0 + 1 + pad * 2;
    const mask = new Uint8Array(W * H);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++)
        if (l.top[j * l.W + i] === rgb) mask[(j - j0 + pad) * W + (i - i0 + pad)] = 1;
    const out = dist2(mask, W, H, 0);
    const core = new Uint8Array(W * H);
    for (let q = 0; q < W * H; q++) if (mask[q] && (out[q] as number) > r2) core[q] = 1;
    const toCore = dist2(core, W, H, 1);
    const thin = new Uint8Array(W * H);
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const q = j * W + i;
        if (!mask[q] || (toCore[q] as number) <= r2) continue;
        const x = l.ox + (i - pad + i0 + 0.5) / S;
        const y = l.oy + (j - pad + j0 + 0.5) / S;
        let near = false;
        for (let c = 0; c < sharp.length && !near; c += 2)
          near = Math.hypot(x - (sharp[c] as number), y - (sharp[c + 1] as number)) <= 2.5;
        if (!near) thin[q] = 1;
      }
    // Connected thin parts, eight ways.
    const stack: number[] = [];
    for (let q0 = 0; q0 < W * H; q0++) {
      if (!thin[q0]) continue;
      thin[q0] = 0;
      stack.push(q0);
      let count = 0;
      let sx = 0;
      let sy = 0;
      while (stack.length) {
        const q = stack.pop() as number;
        count++;
        sx += q % W;
        sy += Math.floor(q / W);
        for (let v = -1; v <= 1; v++)
          for (let u = -1; u <= 1; u++) {
            const p = q + v * W + u;
            if (p >= 0 && p < W * H && thin[p]) {
              thin[p] = 0;
              stack.push(p);
            }
          }
      }
      const area = count / (S * S);
      if (area > THIN_PART) {
        const x = l.ox + (sx / count - pad + i0) / S;
        const y = l.oy + (sy / count - pad + j0) / S;
        found.push(
          `${rgb.toString(16)} ${area.toFixed(1)} px² at ${x.toFixed(1)}, ${y.toFixed(1)}`,
        );
      }
    }
  }
  return found;
}

/**
 * The squared distance in samples from each sample to the nearest sample where `grid` is `to`,
 * by the exact transform of Felzenszwalb and Huttenlocher, down the columns and then the rows.
 */
export function dist2(grid: Uint8Array, W: number, H: number, to: 0 | 1): Float64Array {
  const FAR = 1e12;
  const d = new Float64Array(W * H);
  for (let q = 0; q < W * H; q++) d[q] = grid[q] === to ? 0 : FAR;
  const n = Math.max(W, H);
  const f = new Float64Array(n);
  const g = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  const line = (len: number): void => {
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    const meet = (q: number, p: number): number =>
      ((f[q] as number) + q * q - ((f[p] as number) + p * p)) / (2 * q - 2 * p);
    for (let q = 1; q < len; q++) {
      let s = meet(q, v[k] as number);
      // z[0] is minus infinity, so this stops at k = 0.
      while (s <= (z[k] as number)) {
        k--;
        s = meet(q, v[k] as number);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while ((z[k + 1] as number) < q) k++;
      const p = v[k] as number;
      g[q] = (q - p) * (q - p) + (f[p] as number);
    }
  };
  for (let i = 0; i < W; i++) {
    for (let j = 0; j < H; j++) f[j] = d[j * W + i] as number;
    line(H);
    for (let j = 0; j < H; j++) d[j * W + i] = g[j] as number;
  }
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) f[i] = d[j * W + i] as number;
    line(W);
    for (let i = 0; i < W; i++) d[j * W + i] = g[i] as number;
  }
  return d;
}

/**
 * A drawing's silhouette, the union of its filled and spot shapes as laid without contour, scaled
 * so its longer side fills an N by N grid, standing on the grid's foot and centred across it, so
 * a copy changed only in size gives the same grid. Mirrored left for right with `mirror`.
 */
export function silhouette(shapes: readonly Shape[], N = 64, mirror = false): Uint8Array {
  const parts = shapes.filter((s) => s.role === "fill" || s.role === "spot");
  const [x0, y0, x1, y1] = box(parts.flatMap((s) => [...s.pts]));
  const side = Math.max(x1 - x0, y1 - y0);
  const cx = (x0 + x1) / 2;
  const grid = new Uint8Array(N * N);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const u = (i + 0.5) / N - 0.5;
      const x = cx + (mirror ? -u : u) * side;
      const y = y1 - (1 - (j + 0.5) / N) * side;
      if (parts.some((s) => winding(s.pts, s.pts.length / 2, x, y) !== 0)) grid[j * N + i] = 1;
    }
  return grid;
}

/** How much two silhouettes share: what both cover over what either covers. */
export function overlap(a: Uint8Array, b: Uint8Array): number {
  let both = 0;
  let either = 0;
  for (let q = 0; q < a.length; q++) {
    if (a[q] && b[q]) both++;
    if (a[q] || b[q]) either++;
  }
  return either ? both / either : 1;
}
