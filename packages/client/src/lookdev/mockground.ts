// Mockup hack for #523 (not for main): terrain as masses. Woods and ridges are
// laid along the borders between neighbouring pockets, as one canopy outline
// or one crest line each, with a pass left open where a path goes through.
// Drawn in the ground layer, the line at 45% ink.

import { CONTOUR, type Draw, FORM, INK } from "./draw.ts";
import { hash, noise1, noise2, rng } from "./geom.ts";
import type { Pocket } from "./land.ts";
import { ART, MOCK, U } from "./mock.ts";
import { SPRITES } from "./art543.ts";
import { sheetPine } from "./drawsheet543.ts";

export interface MockMass {
  kind: "wood" | "ridge";
  /** A wood: its canopy outline, closed. A ridge: its crest, west to east or as laid. */
  pts: number[];
  /** A ridge: which way its slope falls, per crest point (unit normal). */
  fall?: number[];
  seed: number;
  /** Length in units. */
  length: number;
}

const GROWTH = 0x98b47e;
const GROWTH_DEEP = 0x6f9468;
const ROCK = 0xa99a88;
const LINE = 0.45;

interface Ctx {
  cols: number;
  rows: number;
  city: { x: number; y: number };
  pockets: Pocket[];
  river: number[];
  paths: number[][];
  inCorner: (x: number, y: number, m: number) => boolean;
  seed: number;
}

const dist = (pts: number[], x: number, y: number): number => {
  let best = 99;
  for (let i = 0; i < pts.length; i += 2)
    best = Math.min(best, Math.hypot(x - (pts[i] as number), y - (pts[i + 1] as number)));
  return best;
};

/** Woods and ridges between neighbouring pockets. */
export function mockMasses(c: Ctx): MockMass[] {
  const random = rng(c.seed * 31 + 7);
  const out: MockMass[] = [];
  // In map tiles from the city's middle: beyond the planted feet and a margin.
  const nearCity = (x: number, y: number): boolean =>
    Math.abs(x - c.city.x) * U < 17 && Math.abs(y - c.city.y) * U < 14;
  const ok = (x: number, y: number, clear = 6.2): boolean =>
    x > 1.2 &&
    y > 1.6 &&
    x < c.cols - 1.2 &&
    y < c.rows - 1.2 &&
    !c.inCorner(x, y, 0.5) &&
    !nearCity(x, y) &&
    c.pockets.every((p) => Math.hypot(x - p.x, (y - p.y) * 1.25) > clear) &&
    dist(c.river, x, y) > 2.2;
  const pairs: { a: Pocket; b: Pocket; gap: number }[] = [];
  const P = c.pockets;
  for (let i = 0; i < P.length; i++)
    for (let j = i + 1; j < P.length; j++) {
      const a = P[i] as Pocket;
      const b = P[j] as Pocket;
      const gap = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      if (P.some((q, k) => k !== i && k !== j && Math.hypot(q.x - mx, q.y - my) < gap * 0.55))
        continue;
      pairs.push({ a, b, gap });
    }
  // Pockets against the map's edge get a border there too, as a mass along the edge's side.
  pairs.sort((p, q) => q.gap - p.gap);
  let woods = 0;
  let ridges = 0;
  // D (the large): one wood and one ridge over 400 px, laid first wherever a run that long is clear.
  if (MOCK?.key === "D")
    for (const kind of ["ridge", "wood"] as const) {
      for (let tries = 0; tries < 6000; tries++) {
        const len = 22.5;
        const cx = 4 + random() * (c.cols - 8);
        const cy = 4 + random() * (c.rows - 8);
        const ang = (random() - 0.5) * 1.6;
        const tx = Math.cos(ang);
        const ty = Math.sin(ang);
        const run: number[] = [];
        let clear = true;
        for (let s = -len / 2; s <= len / 2 && clear; s += 0.6) {
          const bend = noise1(s / 7 + tries, c.seed + 77) * 2.0;
          const x = cx + tx * s - ty * bend;
          const y = cy + ty * s + tx * bend * 0.8;
          if (!ok(x, y, 5.0) || overlaps(out, x, y)) clear = false;
          else run.push(x, y);
        }
        if (!clear) continue;
        out.push(kind === "ridge" ? ridgeOf(run, 590) : woodOf(run, 591, c.seed));
        if (kind === "ridge") ridges++;
        else woods++;
        break;
      }
    }
  for (const [n, { a, b, gap }] of pairs.entries()) {
    if (gap > 34 || random() < 0.2) continue;
    const mx = (a.x + b.x) / 2 + (random() - 0.5) * 2;
    const my = (a.y + b.y) / 2 + (random() - 0.5) * 2;
    // Along the border: across the line between the two pockets.
    let tx = -(b.y - a.y) / gap;
    let ty = (b.x - a.x) / gap;
    if (tx < 0) {
      tx = -tx;
      ty = -ty;
    }
    const ridge = (random() < 0.42 || woods > ridges + 2) && !(ridges > woods + 1);
    const want = Math.min(26, gap * (0.75 + random() * 0.35));
    const shift = (random() - 0.5) * want * 0.5;
    // Sample the border and keep the longest clear run, broken where a path crosses.
    const pts: number[] = [];
    const runs: number[][] = [];
    for (let s = -want / 2; s <= want / 2; s += 0.6) {
      const bend = noise1(s / 7 + n * 3.1, c.seed + n) * 2.2;
      const x = mx + tx * (s + shift) + ty * -bend;
      const y = my + ty * (s + shift) + tx * bend * 0.8;
      if (ok(x, y) && dist(c.paths.flat(), x, y) > 1.4 && !overlaps(out, x, y)) pts.push(x, y);
      else if (pts.length > 0) runs.push(pts.splice(0));
    }
    if (pts.length > 0) runs.push(pts.splice(0));
    const run = runs.sort((p, q) => q.length - p.length)[0];
    if (!run || run.length < 14) continue;
    if (ridge) {
      out.push(ridgeOf(run, 600 + n));
      ridges++;
    } else {
      out.push(woodOf(run, 600 + n, c.seed));
      woods++;
    }
  }
  return out;
}

/** A ridge along a run: its slope falls south where it can, so it reads as a scarp. */
function ridgeOf(run: number[], seed: number): MockMass {
  const fall: number[] = [];
  for (let i = 0; i < run.length; i += 2) {
    const i0 = Math.max(0, i - 2);
    const i1 = Math.min(run.length - 2, i + 2);
    let dx = (run[i1] as number) - (run[i0] as number);
    let dy = (run[i1 + 1] as number) - (run[i0 + 1] as number);
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
    let nx = -dy;
    let ny = dx;
    if (ny < 0 || (Math.abs(ny) < 0.2 && nx < 0)) {
      nx = -nx;
      ny = -ny;
    }
    fall.push(nx, ny);
  }
  return { kind: "ridge", pts: run, fall, seed, length: (run.length / 2) * 0.6 };
}

/** A canopy along a run: the run widened either side, its edge lumpy, closed. */
function woodOf(run: number[], seed: number, cseed: number): MockMass {
  const left: number[] = [];
  const right: number[] = [];
  const m = run.length / 2;
  for (let k = 0; k < m; k++) {
    const i0 = Math.max(0, k - 1) * 2;
    const i1 = Math.min(m - 1, k + 1) * 2;
    let dx = (run[i1] as number) - (run[i0] as number);
    let dy = (run[i1 + 1] as number) - (run[i0 + 1] as number);
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
    const u = k / (m - 1);
    const taper = Math.sin(Math.PI * u) ** 0.55;
    const w = (1.4 + 1.6 * (0.5 + 0.5 * noise1(k / 4 + seed, cseed + 9 + seed))) * taper + 0.3;
    const x = run[k * 2] as number;
    const y = run[k * 2 + 1] as number;
    left.push(x - dy * w, y + dx * w * 0.8);
    right.push(x + dy * w * 0.9, y - dx * w * 0.75);
  }
  const ring: number[] = [...left];
  for (let k = m - 1; k >= 0; k--) ring.push(right[k * 2] as number, right[k * 2 + 1] as number);
  return { kind: "wood", pts: scallop(ring, seed), seed, length: (run.length / 2) * 0.6 };
}

function overlaps(masses: MockMass[], x: number, y: number): boolean {
  return masses.some((m) => dist(m.pts, x, y) < 3.4);
}

/** A canopy's lumpy edge: the outline resampled, each step pushed out in a bump. */
function scallop(ring: number[], seed: number): number[] {
  const n = ring.length / 2;
  // Area sign, so bumps go outward.
  let a = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    a +=
      (ring[i * 2] as number) * (ring[j * 2 + 1] as number) -
      (ring[j * 2] as number) * (ring[i * 2 + 1] as number);
  }
  const sign = a >= 0 ? 1 : -1;
  // Evenly spaced points round the ring.
  const even: number[] = [];
  let carry = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const x0 = ring[i * 2] as number;
    const y0 = ring[i * 2 + 1] as number;
    const x1 = ring[j * 2] as number;
    const y1 = ring[j * 2 + 1] as number;
    const l = Math.hypot(x1 - x0, y1 - y0);
    let s = carry;
    while (s < l) {
      even.push(x0 + ((x1 - x0) * s) / l, y0 + ((y1 - y0) * s) / l);
      // Mock (#543): B and C lay the canopy's lobes about a tile across, not two.
      s += ART === "A" ? 1.0 + hash(seed, even.length) * 0.5 : 0.5 + hash(seed, even.length) * 0.35;
    }
    carry = s - l;
  }
  // Each step bowed out in an arc, so the edge is a run of crowns.
  const out: number[] = [];
  const m = even.length / 2;
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m;
    const x0 = even[i * 2] as number;
    const y0 = even[i * 2 + 1] as number;
    const x1 = even[j * 2] as number;
    const y1 = even[j * 2 + 1] as number;
    const l = Math.hypot(x1 - x0, y1 - y0) || 1;
    const nx = (-(y1 - y0) / l) * -sign;
    const ny = ((x1 - x0) / l) * -sign;
    const h = l * (0.3 + hash(seed, i + 5) * 0.12);
    out.push(x0, y0);
    for (const u of [0.12, 0.3, 0.5, 0.7, 0.88])
      out.push(
        x0 + (x1 - x0) * u + nx * Math.sin(Math.PI * u) * h,
        y0 + (y1 - y0) * u + ny * Math.sin(Math.PI * u) * h,
      );
  }
  return out;
}

/** Inside a closed outline, by crossings. */
export function insideMass(m: MockMass, x: number, y: number, pad = 0): boolean {
  if (m.kind === "ridge") {
    // The crest and the slope below it.
    const p = m.pts;
    const f = m.fall as number[];
    for (let i = 0; i < p.length; i += 2) {
      const cx = (p[i] as number) + (f[i] as number) * 0.7;
      const cy = (p[i + 1] as number) + (f[i + 1] as number) * 0.7;
      if (Math.hypot(x - cx, y - cy) < 1.1 + pad) return true;
    }
    return false;
  }
  if (dist(m.pts, x, y) < pad) return true;
  const p = m.pts;
  const n = p.length / 2;
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = p[i * 2] as number;
    const yi = p[i * 2 + 1] as number;
    const xj = p[j * 2] as number;
    const yj = p[j * 2 + 1] as number;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The masses, in the ground layer, under a transform already scaled to units. */
export function drawMockMasses(d: Draw, masses: readonly MockMass[]): void {
  if (ART === "S") {
    drawMassesB(
      d,
      masses.filter((m) => m.kind === "ridge"),
    );
    drawWoodsS(
      d,
      masses.filter((m) => m.kind === "wood"),
    );
    return;
  }
  if (ART === "B") {
    drawMassesB(d, masses);
    return;
  }
  if (ART === "C") {
    drawMassesC(d, masses);
    return;
  }
  const toned = MOCK?.toned ?? false;
  const strength = d.strength;
  for (const m of masses) {
    if (m.kind === "wood") {
      d.strength = strength;
      d.wash(m.pts, GROWTH, toned ? 0.42 : 0.5, true);
      if (toned) {
        // The shade side: a band inside the lower right edge, a second wash, open hatching.
        const shade = shadeOf(m.pts, 1.5);
        d.wash(shade, GROWTH_DEEP, 0.42, true);
        d.hatch(shade, 1, INK, 0.5, true);
      }
      d.strength = strength * LINE;
      d.curve(m.pts, CONTOUR, m.seed, true);
      // Trunks along the near edge only.
      // A short trunk under each crown along the edge that faces the viewer.
      const p = m.pts;
      const n = p.length / 2;
      for (let i = 0; i < n; i += 4) {
        const x = p[i * 2] as number;
        const y = p[i * 2 + 1] as number;
        // Facing down: the wood lies above this point and not below it.
        if (!pointAbove(p, x, y) || pointBelow(p, x, y)) continue;
        d.line(x + 0.35, y + 0.1, x + 0.37, y + 0.55, FORM, m.seed * 7 + i);
      }
    } else {
      const p = m.pts;
      const f = m.fall as number[];
      const n = p.length / 2;
      if (toned) {
        const band: number[] = [];
        const shadeBand: number[] = [];
        for (let i = 0; i < n; i++)
          band.push(p[i * 2] as number, p[i * 2 + 1] as number);
        for (let i = n - 1; i >= 0; i--) {
          const reach = 1.5 * Math.sin((Math.PI * (i + 0.5)) / n) ** 0.5;
          band.push(
            (p[i * 2] as number) + (f[i * 2] as number) * reach,
            (p[i * 2 + 1] as number) + (f[i * 2 + 1] as number) * reach,
          );
        }
        for (let i = 0; i < n; i++) {
          const reach = 0.5 * Math.sin((Math.PI * (i + 0.5)) / n) ** 0.5;
          shadeBand.push(
            (p[i * 2] as number) + (f[i * 2] as number) * reach,
            (p[i * 2 + 1] as number) + (f[i * 2 + 1] as number) * reach,
          );
        }
        for (let i = n - 1; i >= 0; i--) {
          const reach = 1.5 * Math.sin((Math.PI * (i + 0.5)) / n) ** 0.5;
          shadeBand.push(
            (p[i * 2] as number) + (f[i * 2] as number) * reach,
            (p[i * 2 + 1] as number) + (f[i * 2 + 1] as number) * reach,
          );
        }
        d.strength = strength;
        d.wash(band, ROCK, 0.32, true);
        d.wash(shadeBand, ROCK, 0.36, true);
        d.hatch(shadeBand, 1, INK, 0.5, true);
      }
      d.strength = strength * LINE;
      d.curve(p, CONTOUR, m.seed);
      // Hachures: short strokes falling from the crest, longest in the middle of the ridge.
      // The crest is sampled every 0.6 units; a hachure every half of that.
      const step = toned ? 1 : 0.5;
      for (let s = 0.5; s < n - 1.5; s += step) {
        const i = Math.floor(s);
        const w = s - i;
        const u = s / (n - 1);
        const len =
          (0.6 + 1.2 * Math.sin(Math.PI * u) ** 0.6) *
          (0.85 + 0.45 * noise1(s / 2.5, m.seed)) *
          (0.85 + hash(m.seed, Math.round(s * 2)) * 0.3);
        const x = (p[i * 2] as number) * (1 - w) + (p[i * 2 + 2] as number) * w;
        const y = (p[i * 2 + 1] as number) * (1 - w) + (p[i * 2 + 3] as number) * w;
        // Fanned a little toward the ridge's ends.
        const fan = (u - 0.5) * 0.5;
        const f0x = f[i * 2] as number;
        const f0y = f[i * 2 + 1] as number;
        const fx = f0x * Math.cos(fan) - f0y * Math.sin(fan);
        const fy = f0x * Math.sin(fan) + f0y * Math.cos(fan);
        d.line(
          x + fx * 0.1,
          y + fy * 0.1,
          x + fx * len,
          y + fy * len,
          FORM,
          m.seed + Math.round(s * 2),
        );
      }
    }
  }
  d.strength = strength;
}

function pointBelow(p: number[], x: number, y: number): boolean {
  for (let i = 0; i < p.length; i += 2)
    if (Math.abs((p[i] as number) - x) < 0.4 && (p[i + 1] as number) > y + 0.6) return true;
  return false;
}

/** Whether some of the outline lies above (north of) the point, within a tile across. */
function pointAbove(p: number[], x: number, y: number): boolean {
  for (let i = 0; i < p.length; i += 2)
    if (Math.abs((p[i] as number) - x) < 0.5 && (p[i + 1] as number) < y - 1.2) return true;
  return false;
}

/**
 * The shade side of a wood: a band inside its lower right edge, as deep as `k` units where the
 * edge faces down and right and nothing where it faces up and left.
 */
function shadeOf(pts: number[], k: number): number[] {
  const n = pts.length / 2;
  let a = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    a +=
      (pts[i * 2] as number) * (pts[j * 2 + 1] as number) -
      (pts[j * 2] as number) * (pts[i * 2 + 1] as number);
  }
  const sign = a >= 0 ? 1 : -1;
  const depth: number[] = [];
  const inner: number[] = [];
  for (let i = 0; i < n; i++) {
    const h = (i + n - 3) % n;
    const j = (i + 3) % n;
    const tx = (pts[j * 2] as number) - (pts[h * 2] as number);
    const ty = (pts[j * 2 + 1] as number) - (pts[h * 2 + 1] as number);
    const l = Math.hypot(tx, ty) || 1;
    // Outward normal.
    const nx = (ty / l) * sign;
    const ny = (-tx / l) * sign;
    const facing = nx * 0.6 + ny * 0.8;
    const t = Math.min(1, Math.max(0, (facing + 0.05) / 0.55));
    const dd = k * t * t * (3 - 2 * t);
    depth.push(dd);
    inner.push((pts[i * 2] as number) - nx * dd, (pts[i * 2 + 1] as number) - ny * dd);
  }
  // The longest run of points with some depth, round the ring.
  let start = depth.findIndex((dd) => dd <= 0.02);
  if (start < 0) start = 0;
  let best: number[] = [];
  let run: number[] = [];
  for (let s = 1; s <= n; s++) {
    const i = (start + s) % n;
    if ((depth[i] as number) > 0.02) run.push(i);
    else {
      if (run.length > best.length) best = run;
      run = [];
    }
  }
  if (run.length > best.length) best = run;
  const out: number[] = [];
  for (const i of best) out.push(pts[i * 2] as number, pts[i * 2 + 1] as number);
  for (let q = best.length - 1; q >= 0; q--) {
    const i = best[q] as number;
    out.push(inner[i * 2] as number, inner[i * 2 + 1] as number);
  }
  return out;
}

/**
 * Mock (#543): B's masses. A wood is one lumpy outline with lobes about a tile across, one flat
 * wash, crown arcs in clumps inside it with bare wash between, trunk ticks in runs along its near
 * edge, and a copse or two of tile-sized trees outside that edge. A ridge is a crest line with
 * hachures in runs of five to twelve and gaps between the runs. No hatching for tone.
 */
function drawMassesB(d: Draw, masses: readonly MockMass[]): void {
  const strength = d.strength;
  const weight = d.weightScale;
  d.weightScale = 0.8;
  for (const m of masses) {
    const p = m.pts;
    const n = p.length / 2;
    if (m.kind === "wood") {
      d.strength = strength;
      d.wash(p, GROWTH, 0.46, true);
      // Crowns inside, in clumps.
      let x0 = 1e9;
      let y0 = 1e9;
      let x1 = -1e9;
      let y1 = -1e9;
      for (let i = 0; i < n; i++) {
        x0 = Math.min(x0, p[i * 2] as number);
        x1 = Math.max(x1, p[i * 2] as number);
        y0 = Math.min(y0, p[i * 2 + 1] as number);
        y1 = Math.max(y1, p[i * 2 + 1] as number);
      }
      d.strength = strength * 0.38;
      let row = 0;
      for (let y = y0 + 0.5; y < y1; y += 0.5, row++) {
        for (let x = x0 + 0.4 + (row % 2) * 0.33; x < x1; x += 0.66) {
          const jx = x + (hash(m.seed, Math.round(x * 13), Math.round(y * 17)) - 0.5) * 0.3;
          const jy = y + (hash(m.seed + 1, Math.round(x * 13), Math.round(y * 17)) - 0.5) * 0.2;
          if (!insideMass(m, jx, jy) || dist(p, jx, jy) < 0.55) continue;
          if (noise2(jx * 0.5, jy * 0.5, m.seed) < 0.47) continue;
          const r = 0.26 + hash(m.seed, Math.round(jx * 7), Math.round(jy * 5)) * 0.08;
          d.curve(
            [jx - r, jy + 0.04, jx - r * 0.7, jy - r * 0.7, jx, jy - r, jx + r * 0.75, jy - r * 0.6, jx + r, jy + 0.06],
            FORM,
            m.seed + Math.round(jx * 31 + jy * 7),
          );
        }
      }
      d.strength = strength * LINE;
      d.curve(p, CONTOUR, m.seed, true);
      // Trunk ticks in runs along the near edge, and a copse or two below it.
      let copses = 0;
      for (let i = 0; i < n; i += 3) {
        const x = p[i * 2] as number;
        const y = p[i * 2 + 1] as number;
        if (!pointAbove(p, x, y) || pointBelow(p, x, y)) continue;
        if (noise1(i / 7, m.seed + 3) < -0.15) continue;
        const h = 0.28 + hash(m.seed, i) * 0.1;
        d.strength = strength * LINE;
        d.line(x + 0.05, y + 0.02, x + 0.07, y + h, FORM, m.seed * 7 + i);
        if (copses < 2 && hash(m.seed, i, 9) < 0.16) {
          copses++;
          const k = 3 + Math.floor(hash(m.seed, i, 10) * 4);
          for (let t = 0; t < k; t++) {
            const tx = x + (t - k / 2) * 0.5 + (hash(m.seed, i, t) - 0.5) * 0.3;
            const ty = y + 0.75 + (hash(m.seed, i, t + 20) - 0.3) * 0.7;
            const r = 0.26 + hash(m.seed, i, t + 40) * 0.08;
            d.strength = strength;
            d.wash(d.round(tx, ty - r, r, r * 0.92, 9, m.seed + t), GROWTH, 0.5, true);
            d.strength = strength * LINE;
            d.curve(d.round(tx, ty - r, r, r * 0.92, 9, m.seed + t), FORM, m.seed + i * 5 + t, true);
            d.line(tx + 0.03, ty - 0.02, tx + 0.04, ty + 0.3, FORM, m.seed + i * 9 + t);
          }
        }
      }
    } else {
      const f = m.fall as number[];
      d.strength = strength * LINE;
      d.curve(p, CONTOUR, m.seed);
      // Hachures in runs, with gaps between the runs and uneven spacing in them.
      let s = 0.4;
      let k = 0;
      while (s < n - 1.4) {
        const runLen = 5 + Math.floor(hash(m.seed, k) * 8);
        for (let q = 0; q < runLen && s < n - 1.4; q++) {
          const i = Math.floor(s);
          const w = s - i;
          const u = s / (n - 1);
          const len =
            (0.55 + 0.6 * Math.sin(Math.PI * u) ** 0.6) * (0.85 + hash(m.seed, Math.round(s * 9)) * 0.3);
          const x = (p[i * 2] as number) * (1 - w) + (p[i * 2 + 2] as number) * w;
          const y = (p[i * 2 + 1] as number) * (1 - w) + (p[i * 2 + 3] as number) * w;
          const fan = (u - 0.5) * 0.5;
          const f0x = f[i * 2] as number;
          const f0y = f[i * 2 + 1] as number;
          const fx = f0x * Math.cos(fan) - f0y * Math.sin(fan);
          const fy = f0x * Math.sin(fan) + f0y * Math.cos(fan);
          d.line(x + fx * 0.1, y + fy * 0.1, x + fx * len, y + fy * len, FORM, m.seed + Math.round(s * 9));
          s += 0.28 + hash(m.seed, Math.round(s * 11)) * 0.22;
        }
        s += 0.9 + hash(m.seed, k, 3) * 1.2;
        k++;
      }
    }
  }
  d.weightScale = weight;
  d.strength = strength;
}

/**
 * Mock (#543, second round): a wood is its wash with pines from the model sheet standing in it:
 * three rows along its near edge, clumps inside with about half the wash bare. No canopy outline.
 * Units are 1.5 tiles; a pine is 36 px for the tallest build, about two and a half tiles.
 */
function drawWoodsS(d: Draw, masses: readonly MockMass[]): void {
  const strength = d.strength;
  for (const m of masses) {
    const p = m.pts;
    const n = p.length / 2;
    d.strength = strength;
    d.wash(p, GROWTH, 0.46, true);
    const trees: [number, number, number][] = [];
    const taken = (x: number, y: number): boolean =>
      trees.some(([tx, ty]) => Math.abs(tx - x) < 0.62 && Math.abs(ty - y) < 0.34);
    // The near edge: outline points with the wood above them and none below.
    for (let i = 0; i < n; i++) {
      const x = p[i * 2] as number;
      const y = p[i * 2 + 1] as number;
      if (!pointAbove(p, x, y) || pointBelow(p, x, y)) continue;
      for (let row = 0; row < 3; row++) {
        const jx = x + (hash(m.seed, i, row) - 0.5) * 0.3 + (row % 2) * 0.25;
        const jy = y - 0.12 - row * 0.42 + (hash(m.seed, i, row + 7) - 0.5) * 0.12;
        if (!insideMass(m, jx, jy) || taken(jx, jy)) continue;
        trees.push([jx, jy, hash(m.seed, i, row + 13)]);
      }
    }
    // Clumps inside.
    let x0 = 1e9;
    let y0 = 1e9;
    let x1 = -1e9;
    let y1 = -1e9;
    for (let i = 0; i < n; i++) {
      x0 = Math.min(x0, p[i * 2] as number);
      x1 = Math.max(x1, p[i * 2] as number);
      y0 = Math.min(y0, p[i * 2 + 1] as number);
      y1 = Math.max(y1, p[i * 2 + 1] as number);
    }
    let row = 0;
    for (let y = y0 + 0.5; y < y1; y += 0.4, row++)
      for (let x = x0 + 0.3 + (row % 2) * 0.25; x < x1; x += 0.5) {
        const jx = x + (hash(m.seed, Math.round(x * 13), Math.round(y * 17)) - 0.5) * 0.25;
        const jy = y + (hash(m.seed + 1, Math.round(x * 13), Math.round(y * 17)) - 0.5) * 0.15;
        if (!insideMass(m, jx, jy) || dist(p, jx, jy) < 0.35) continue;
        if (noise2(jx * 0.55, jy * 0.55, m.seed) < 0.68) continue;
        if (taken(jx, jy)) continue;
        trees.push([jx, jy, hash(m.seed, Math.round(jx * 7), Math.round(jy * 5))]);
      }
    trees.sort((a, b) => a[1] - b[1]);
    for (const [x, y, h] of trees)
      sheetPine(d, x, y, 36 * (0.82 + h * 0.18), Math.floor(h * 997) % 8, h > 0.5, 0.4);
  }
  d.strength = strength;
}

/**
 * Mock (#543): C's masses, from Kenney's Cartography Pack (CC0) where it has a piece. A wood is
 * B's wash with pine stamps over it in clumps, a ridge a chain of mountain and rock stamps along
 * its crest, a copse a few single pines. Each stamp is the file's line art re-inked in sepia.
 */
function stamp(d: Draw, name: string, x: number, y: number, size: number, alpha: number, flip = false): void {
  const img = SPRITES.get(name);
  if (!img) return;
  const k = size / 128;
  const h = img.height * k;
  d.push();
  d.move(x, y);
  if (flip) d.scale(-1, 1);
  // The files stand on a foot 7 px above their bottom edge, centred.
  d.image(img, -64 * k, -h + 7 * k, 128 * k, h, alpha);
  d.pop();
}

const PINES = ["treePine", "treePineLarge", "treePine", "treePines", "treePinesSmall"] as const;
const PEAKS = ["rocksMountain", "rocksA", "rocksTall", "rocksB", "rocks"] as const;

function drawMassesC(d: Draw, masses: readonly MockMass[]): void {
  const strength = d.strength;
  for (const m of masses) {
    const p = m.pts;
    const n = p.length / 2;
    if (m.kind === "wood") {
      d.strength = strength;
      d.wash(p, GROWTH, 0.42, true);
      let x0 = 1e9;
      let y0 = 1e9;
      let x1 = -1e9;
      let y1 = -1e9;
      for (let i = 0; i < n; i++) {
        x0 = Math.min(x0, p[i * 2] as number);
        x1 = Math.max(x1, p[i * 2] as number);
        y0 = Math.min(y0, p[i * 2 + 1] as number);
        y1 = Math.max(y1, p[i * 2 + 1] as number);
      }
      // Rows top to bottom, so a nearer stamp is laid over the one behind it.
      let row = 0;
      for (let y = y0 + 0.9; y < y1 + 0.2; y += 0.78, row++) {
        for (let x = x0 + 0.3 + (row % 2) * 0.55; x < x1; x += 1.1) {
          const jx = x + (hash(m.seed, Math.round(x * 13), Math.round(y * 17)) - 0.5) * 0.35;
          const jy = y + (hash(m.seed + 1, Math.round(x * 13), Math.round(y * 17)) - 0.5) * 0.2;
          if (!insideMass(m, jx, jy - 0.2)) continue;
          const edge = dist(p, jx, jy) < 0.9;
          if (!edge && noise2(jx * 0.45, jy * 0.45, m.seed) < 0.36) continue;
          const pick = PINES[Math.floor(hash(m.seed, Math.round(jx * 7), Math.round(jy * 5)) * PINES.length)] as string;
          const size = (pick === "treePines" || pick === "treePinesSmall" ? 2.0 : 1.75) * (0.85 + hash(m.seed, Math.round(jx * 3), 2) * 0.3);
          stamp(d, pick, jx, jy, size, 1, hash(m.seed, Math.round(jx * 5), 4) < 0.5);
        }
      }
      // A copse or two of single pines below the near edge.
      let copses = 0;
      for (let i = 0; i < n && copses < 2; i += 3) {
        const x = p[i * 2] as number;
        const y = p[i * 2 + 1] as number;
        if (!pointAbove(p, x, y) || pointBelow(p, x, y)) continue;
        if (hash(m.seed, i, 9) >= 0.16) continue;
        copses++;
        const k = 3 + Math.floor(hash(m.seed, i, 10) * 4);
        for (let t = 0; t < k; t++) {
          const tx = x + (t - k / 2) * 0.5 + (hash(m.seed, i, t) - 0.5) * 0.3;
          const ty = y + 0.9 + (hash(m.seed, i, t + 20) - 0.3) * 0.7;
          stamp(d, t % 3 === 2 ? "bush" : "treePine", tx, ty, 1.6, 1, t % 2 === 1);
        }
      }
    } else {
      // Peaks along the crest, about one and a half units apart.
      let s = 0.6;
      let k = 0;
      while (s < n - 1) {
        const i = Math.floor(s);
        const w = s - i;
        const x = (p[i * 2] as number) * (1 - w) + (p[i * 2 + 2] as number) * w;
        const y = (p[i * 2 + 1] as number) * (1 - w) + (p[i * 2 + 3] as number) * w;
        const u = s / (n - 1);
        const size = 2.0 + 0.9 * Math.sin(Math.PI * u) ** 0.7;
        stamp(d, PEAKS[Math.floor(hash(m.seed, k) * PEAKS.length)] as string, x, y + 0.5, size, 0.95, hash(m.seed, k, 2) < 0.5);
        s += 1.7 + hash(m.seed, k, 3) * 0.6;
        k++;
      }
    }
  }
  d.strength = strength;
}
