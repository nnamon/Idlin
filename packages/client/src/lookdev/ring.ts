// The red ring round a monster that is awake (docs/art.md, sections 3 and 6). The body
// is drawn once onto a surface that lays every fill and stroke it is handed in one colour, grown
// by the ring's weight, then once more in the ground's colour at its own size, and then as it is.
// So the ring is the body's own outline laid again outside its ink, with the pen's wobble, and
// is drawn in the body's place among everything else.

import type { Draw } from "./draw.ts";
import { type Flat, len } from "./geom.ts";
import type { Surface } from "./surface.ts";

/** Fills and strokes fainter than this are left out of the silhouette. */
const FAINT = 0.1;

const band: number[] = [];
const disc: number[] = [];

/**
 * A surface that lays what it is handed onto `real` in `rgb` at `alpha`, grown by `grow` px all
 * round. Washes, hatching, brushwork and lettering are left out: they are not the body's shape.
 */
export class Silhouette implements Surface {
  rgb = 0;
  grow = 0;
  alpha = 1;
  private readonly real: Surface;

  constructor(real: Surface) {
    this.real = real;
  }

  get kind(): Surface["kind"] {
    return this.real.kind;
  }

  get vertices(): number {
    return this.real.vertices;
  }

  begin(): void {}
  end(): void {}
  finish(): void {}
  paper(): void {}
  brush(): void {}
  text(): void {}
  hatch(): void {}

  anchor(x: number, y: number): void {
    this.real.anchor(x, y);
  }

  layer(_name: string, _key: string, paint: () => void): void {
    paint();
  }

  keep(_name: string, _key: readonly number[], draw: () => void): void {
    draw();
  }

  poly(xy: Flat, n: number, _rgb: number, alpha: number, wash?: boolean): void {
    if (wash || alpha < FAINT || n < 3) return;
    this.real.poly(xy, n, this.rgb, this.alpha);
    const w = this.grow;
    if (w <= 0) return;
    // A band 2w wide along the outline, mitred at each corner, and a disc on a sharp one.
    let o = 0;
    for (let k = 0; k <= n; k++) {
      const i = k % n;
      const h = (i + n - 1) % n;
      const j = (i + 1) % n;
      const x = xy[i * 2] as number;
      const y = xy[i * 2 + 1] as number;
      let ax = x - (xy[h * 2] as number);
      let ay = y - (xy[h * 2 + 1] as number);
      let bx = (xy[j * 2] as number) - x;
      let by = (xy[j * 2 + 1] as number) - y;
      const al = len(ax, ay) || 1;
      const bl = len(bx, by) || 1;
      ax /= al;
      ay /= al;
      bx /= bl;
      by /= bl;
      let nx = -(ay + by);
      let ny = ax + bx;
      const nl = len(nx, ny);
      // How far the mitre reaches: 1 / cos of half the turn, kept to twice the width.
      const cos = nl / 2;
      if (nl < 1e-6) {
        nx = -ay;
        ny = ax;
      } else {
        nx /= nl;
        ny /= nl;
      }
      const m = w * Math.min(2, 1 / Math.max(cos, 0.5));
      band[o++] = x + nx * m;
      band[o++] = y + ny * m;
      band[o++] = x - nx * m;
      band[o++] = y - ny * m;
      if (cos < 0.5 && k < n) this.disc(x, y, w);
    }
    this.real.strip(band, n + 1, this.rgb, this.alpha);
  }

  strip(xy: Flat, n: number, _rgb: number, alpha: number, wash?: boolean): void {
    if (wash || alpha < FAINT || n < 2) return;
    const w = this.grow;
    if (w <= 0) {
      this.real.strip(xy, n, this.rgb, this.alpha);
      return;
    }
    let o = 0;
    for (let i = 0; i < n; i++) {
      const lx = xy[i * 4] as number;
      const ly = xy[i * 4 + 1] as number;
      const rx = xy[i * 4 + 2] as number;
      const ry = xy[i * 4 + 3] as number;
      let ux = lx - rx;
      let uy = ly - ry;
      const l = len(ux, uy);
      if (l < 0.01) {
        // A station pinched to a point: go across the stroke's way instead.
        const j = i + 1 < n ? i + 1 : i - 1;
        const tx = (xy[j * 4] as number) - lx;
        const ty = (xy[j * 4 + 1] as number) - ly;
        const tl = len(tx, ty) || 1;
        ux = -ty / tl;
        uy = tx / tl;
      } else {
        ux /= l;
        uy /= l;
      }
      band[o++] = lx + ux * w;
      band[o++] = ly + uy * w;
      band[o++] = rx - ux * w;
      band[o++] = ry - uy * w;
    }
    this.real.strip(band, n, this.rgb, this.alpha);
    // Round ends, so the ring closes over a stroke's tip.
    for (const i of [0, n - 1]) {
      const lx = xy[i * 4] as number;
      const ly = xy[i * 4 + 1] as number;
      const rx = xy[i * 4 + 2] as number;
      const ry = xy[i * 4 + 3] as number;
      this.disc((lx + rx) / 2, (ly + ry) / 2, len(lx - rx, ly - ry) / 2 + w);
    }
  }

  private disc(x: number, y: number, r: number): void {
    const k = r < 3 ? 8 : 12;
    for (let i = 0; i < k; i++) {
      const a = (i / k) * Math.PI * 2;
      disc[i * 2] = x + Math.cos(a) * r;
      disc[i * 2 + 1] = y + Math.sin(a) * r;
    }
    this.real.poly(disc, k, this.rgb, this.alpha);
  }
}

const silhouettes = new WeakMap<Surface, Silhouette>();

/**
 * Draws what `body` draws with a ring `weight` px wide outside it in `rgb`: the ring, then the
 * body's shape in `ground` so nothing of the ring shows through a faint part of it, then the
 * body. Both are laid at the drawing's strength, solid when that is 1, so where the grown pieces
 * overlap the ring keeps one tone. With no weight it draws the body alone.
 */
export function ringed(
  d: Draw,
  weight: number,
  rgb: number,
  ground: number,
  body: () => void,
): void {
  if (weight <= 0) {
    body();
    return;
  }
  const real = d.surface;
  let s = silhouettes.get(real);
  if (!s) {
    s = new Silhouette(real);
    silhouettes.set(real, s);
  }
  const sil = s;
  sil.alpha = d.strength;
  sil.rgb = rgb;
  sil.grow = weight;
  d.onto(sil, body);
  sil.rgb = ground;
  sil.grow = 0;
  d.onto(sil, body);
  body();
}
