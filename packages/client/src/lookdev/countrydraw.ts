// The country drawn (docs/art.md, sections 2, 3 and 8, and the art brief on #531): one ground
// wash, woods as a flat wash with no line round them, ridges as a crest and runs of hachures, the
// river with its two banks, flow marks and fords, worn paths, clumps of ground marks, and the rim
// where the washes dry short of the edge and the lines stop. And the scenes that show it with the
// city on the wide frame and nobody out: `country`, `country-large`, and their plans, which mark
// the districts, passages, clear ground and every tree and rock placement over it, the trees as
// dots or as outlined marks the size of a crown.

import {
  CLEAR,
  type Country,
  type CountrySpec,
  clipToRim,
  countryReport,
  cut,
  growCountry,
  LARGE,
  lengthOf,
  MEDIUM,
  PATH_HALF,
  type Path,
  resample,
  riverEnds,
  type Stone,
} from "./country.ts";
import { CONTOUR, type Draw, FORM, HAIR, PAPER } from "./draw.ts";
import { LANDED, MARCH } from "./expeditions.ts";
import type { Feed } from "./feed.ts";
import { clamp, hash, noise1 } from "./geom.ts";
import type { Landing, View } from "./land.ts";
import { type LandingScene, landingScene, MID_SIZES, type Stage } from "./landing.ts";
import { type Corners, cornerBoxes, UP } from "./stage.ts";
import { VALE_COLOURS } from "./vale.ts";

const { GROUND, WATER } = VALE_COLOURS;
/** Mockup B's washes on #543, kept: the ground, a wood and the river. */
const GROUND_WASH = 0.16;
const GROWTH = 0x98b47e;
const WOOD_WASH = 0.46;
const WATER_WASH = 0.55;
/** Everything the map draws in line is at 45% ink. */
const LINE = 0.45;
/** A path is worn ground: the paper left bare in the ground wash. */
const PATH_WASH = 1;

const at = (p: ArrayLike<number>, i: number): number => p[i] as number;

/** How far in from the map's edge a point is, in tiles. */
const edgeOf = (c: Country, x: number, y: number): number => Math.min(x, y, c.cols - x, c.rows - y);

/** Lines thin out in the rim and stop short of the edge. */
const inkAt = (c: Country, x: number, y: number): number => clamp((edgeOf(c, x, y) - 1.1) / 0.9);

/**
 * Runs of a line's points (every half tile) that keep out of the rim: each run ends where the
 * line comes within a tile and a bit of the edge, at a place that differs from line to line.
 */
function runsInside(
  c: Country,
  pts: readonly number[],
  seed: number,
  skip?: (i: number) => boolean,
): number[][] {
  const out: number[][] = [];
  let run: number[] = [];
  const n = pts.length / 2;
  for (let i = 0; i < n; i++) {
    const x = at(pts, i * 2);
    const y = at(pts, i * 2 + 1);
    const stop = 1.15 + 0.5 * hash(seed, Math.round(x), Math.round(y));
    const ok = edgeOf(c, x, y) > stop && !skip?.(i);
    if (ok) run.push(x, y);
    if (!ok || i === n - 1) {
      if (run.length >= 4) out.push(run);
      run = [];
    }
  }
  return out;
}

/** A long line laid as a hand lays it: strokes of seven to fourteen tiles, each just over the last. */
function strokes(d: Draw, c: Country, run: readonly number[], weight: number, seed: number): void {
  const n = run.length / 2;
  let i = 0;
  let k = 0;
  while (i < n - 1) {
    const len = 14 + Math.floor(hash(seed, k) * 15);
    const j = Math.min(n - 1, i + len);
    const piece = run.slice(i * 2, j * 2 + 2);
    const mid = Math.floor((i + j) / 2);
    d.strength = LINE * inkAt(c, at(run, mid * 2), at(run, mid * 2 + 1));
    d.curve(piece, weight, seed * 31 + k);
    i = j - 1 === i ? j : j - 1;
    k++;
  }
}

export function drawCountry(d: Draw, c: Country, v: View): void {
  const strength = d.strength;
  d.push();
  d.move(v.ox, v.oy);
  d.scale(v.T);
  const seed = c.spec.seed;
  // One ground wash, dried short of the edge.
  const ground = clipToRim(
    [-1, -1, c.cols + 1, -1, c.cols + 1, c.rows + 1, -1, c.rows + 1],
    c.cols,
    c.rows,
    seed + 1,
  );
  d.strength = strength;
  d.wash(ground, GROUND, GROUND_WASH, true);
  for (const w of c.woods) d.wash(w.outline, GROWTH, WOOD_WASH, true);
  drawRiver(d, c);
  drawPaths(d, c);
  drawStones(d, c);
  for (const r of c.ridges) drawRidge(d, c, r);
  drawMarks(d, c);
  d.pop();
  d.strength = strength;
}

function drawRiver(d: Draw, c: Country): void {
  const r = c.river;
  const n = r.s.length;
  const fordOf = (i: number): number =>
    r.fords.findIndex((f) => Math.abs(at(r.s, i) - f.s) <= f.half);
  // At the top and bottom the banks stop at different places and the wash ends in a tongue.
  const [top, bottom] = riverEnds(c, c.spec.seed + 3);
  /**
   * The water from index i0 to i1: down the west bank, across at the lower end (the tongue at the
   * river's end, or the line `lower` gives), up the east bank, and across at the upper end.
   */
  const body = (
    i0: number,
    i1: number,
    upper: number[] | null,
    lower: number[] | null,
  ): number[] => {
    const out: number[] = [];
    const w0 = upper ? i0 : top.meetWest;
    const w1 = lower ? i1 : bottom.meetWest;
    const e0 = upper ? i0 : top.meetEast;
    const e1 = lower ? i1 : bottom.meetEast;
    for (let i = w0; i <= w1; i++) out.push(at(r.west, i * 2), at(r.west, i * 2 + 1));
    out.push(...(lower ?? bottom.tongue));
    for (let i = e1; i >= e0; i--) out.push(at(r.east, i * 2), at(r.east, i * 2 + 1));
    const up = upper ?? top.tongue;
    for (let q = up.length - 2; q >= 0; q -= 2) out.push(at(up, q), at(up, q + 1));
    return out;
  };
  // Paper under the water, then the wash at half strength along its whole length, and again over
  // all of it but the fords, so each ford is at half. The second wash ends at a ford in an uneven
  // line across the water, as a brush lifted there would leave it.
  const whole = body(0, n - 1, null, null);
  d.strength = 1;
  d.fill(whole, PAPER, 1);
  d.wash(whole, WATER, WATER_WASH / 2);
  const across = (i: number, k: number): number[] => {
    // From the west bank to the east at point i, wandering up and down the river a little.
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    const tx = at(r.centre, b * 2) - at(r.centre, a * 2);
    const ty = at(r.centre, b * 2 + 1) - at(r.centre, a * 2 + 1);
    const l = Math.hypot(tx, ty) || 1;
    const out: number[] = [];
    for (let q = 1; q < 6; q++) {
      const u = q / 6;
      const off = (hash(c.spec.seed, k * 10 + q, 56) - 0.5) * 0.7;
      out.push(
        at(r.west, i * 2) + (at(r.east, i * 2) - at(r.west, i * 2)) * u + (tx / l) * off,
        at(r.west, i * 2 + 1) +
          (at(r.east, i * 2 + 1) - at(r.west, i * 2 + 1)) * u +
          (ty / l) * off,
      );
    }
    return out;
  };
  const second = 1 - (1 - WATER_WASH) / (1 - WATER_WASH / 2);
  let start = 0;
  for (let i = 1; i <= n; i++) {
    if (i < n && fordOf(i) === fordOf(start)) continue;
    const end = Math.min(n - 1, i);
    if (fordOf(start) < 0) {
      const p = body(
        start,
        end,
        start > 0 ? across(start, start) : null,
        i < n ? across(end, end) : null,
      );
      if (p.length >= 6) d.wash(p, WATER, second);
    }
    start = i;
  }
  // Each bank its own line, stopping at the fords and at its own place at each end, where its
  // stroke leaves in a flick.
  for (const [k, bank] of [r.west, r.east].entries()) {
    const from = k === 0 ? top.west : top.east;
    const to = k === 0 ? bottom.west : bottom.east;
    const runs: number[][] = [];
    let run: number[] = [];
    for (let i = from; i <= to; i++) {
      if (fordOf(i) < 0) run.push(at(bank, i * 2), at(bank, i * 2 + 1));
      if (fordOf(i) >= 0 || i === to) {
        if (run.length >= 4) runs.push(run);
        run = [];
      }
    }
    for (const [q, line] of runs.entries())
      strokes(d, c, line, CONTOUR, c.spec.seed * 7 + k * 100 + q);
  }
  // Flow marks: two to four short strokes in a group, the groups four to ten tiles apart.
  let s = 2 + hash(c.spec.seed, 50) * 4;
  let g = 0;
  const total = at(r.s, n - 1);
  while (s < total - 2) {
    const i = Math.round(s / 0.5);
    const x = at(r.centre, i * 2);
    const y = at(r.centre, i * 2 + 1);
    const nearFord = r.fords.some((f) => Math.abs(s - f.s) < f.half + 1.5);
    if (!nearFord && edgeOf(c, x, y) > 3) {
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      let tx = at(r.centre, b * 2) - at(r.centre, a * 2);
      let ty = at(r.centre, b * 2 + 1) - at(r.centre, a * 2 + 1);
      const l = Math.hypot(tx, ty) || 1;
      tx /= l;
      ty /= l;
      const w = at(r.width, i);
      const count = 2 + Math.floor(hash(c.spec.seed, g, 51) * 3);
      d.strength = LINE;
      for (let m = 0; m < count; m++) {
        const across = (hash(c.spec.seed, g * 10 + m, 52) - 0.5) * w * 0.55;
        const along = (m - count / 2) * 0.55 + (hash(c.spec.seed, g * 10 + m, 53) - 0.5) * 0.4;
        const len = 0.6 + hash(c.spec.seed, g * 10 + m, 54) * 0.5;
        const x0 = x + tx * along - ty * across;
        const y0 = y + ty * along + tx * across;
        d.line(x0, y0, x0 + tx * len, y0 + ty * len, FORM, c.spec.seed * 3 + g * 10 + m);
      }
    }
    s += 4 + hash(c.spec.seed, g, 55) * 6;
    g++;
  }
}

/**
 * A flat stone: paper, and a form line round it at 45% ink that starts on a corner and goes round
 * to end just past it or just short of it, as a hand closes a small shape (section 2).
 */
function drawStone(d: Draw, st: Stone): void {
  d.strength = 1;
  d.fill(st.pts, PAPER, 1, true);
  const p = st.pts;
  const n = p.length / 2;
  const fx = at(p, 0);
  const fy = at(p, 1);
  const lx = at(p, n * 2 - 2);
  const ly = at(p, n * 2 - 1);
  // The last point lies a sixth of a side short of the first corner: past the corner by a little
  // more than that, or a little short of it.
  const u = st.overshoot ? 2.2 : 0.55;
  d.strength = LINE;
  d.curve([...p, lx + (fx - lx) * u, ly + (fy - ly) * u], FORM, st.seed);
}

/** Each ford's stones, laid after the paths that meet them. */
function drawStones(d: Draw, c: Country): void {
  for (const f of c.river.fords) for (const st of f.stones) drawStone(d, st);
}

/** How far before a worn-out end the path starts to narrow, in tiles. */
const WEAR = 3;

/**
 * How wide a path is worn `left` tiles before a worn-out end: its full width and a half tile from
 * three tiles out, falling fastest at first, down to 0.42 of a tile at the end.
 */
const wornWidth = (left: number): number =>
  PATH_HALF * 2 - (PATH_HALF * 2 - 0.42) * clamp(1 - left / WEAR) ** 0.7;

/**
 * Where a worn end's patches go, from the end back: two or three, each as wide as the path is worn
 * there, longer the farther they are from the end, with uneven ground between them. Gives each
 * patch's middle, width and length in tiles before the end, and where the band stops.
 */
function wornPatches(seed: number): { patches: [number, number, number][]; stop: number } {
  const count = 2 + Math.floor(hash(seed, 80) * 2);
  const patches: [number, number, number][] = [];
  let s = 0;
  for (let k = 0; k < count; k++) {
    const stretch = 1.3 + 0.4 * k + 0.2 * hash(seed, k, 83);
    // Each patch's width is the worn width at its middle; found by stepping in from its far end.
    let wide = wornWidth(s + 0.2);
    for (let q = 0; q < 3; q++) wide = wornWidth(s + (wide * stretch) / 2) * 0.9;
    const long = wide * stretch;
    patches.push([s + long / 2, wide, long]);
    s += long + 0.2 + 0.2 * hash(seed, k, 81);
  }
  return { patches, stop: s };
}

/**
 * A path's band, a tile and a half wide: laid as a strip along it rather than one outline, so a
 * bend can never fold it into a shape the fill cannot cut. Its ends are cut square, at a ford's
 * bank line, under the ramp or inside the band it meets. An end in a pocket wears out: over its
 * last three tiles it narrows, and short of the end the band stops in a narrow tip and the rest
 * is two or three separate worn patches, the last under half a tile wide.
 */
function drawBand(d: Draw, path: Path, alpha: number, seed: number): void {
  let p = resample(path.pts, 0.5);
  const worn = path.ends[1] === "pocket";
  const total = lengthOf(p);
  const wear = wornPatches(seed);
  if (worn) p = resample(cut(p, 0, total - wear.stop), 0.25);
  const n = p.length / 2;
  if (n < 2) return;
  const rib: number[] = [];
  const left = lengthOf(p);
  for (let i = 0; i < n; i++) {
    const [nx, ny] = normalAt(p, i);
    const x = at(p, i * 2);
    const y = at(p, i * 2 + 1);
    const s = (i / (n - 1)) * left;
    // Worn wider and narrower along its length, by a tenth either way, and full width at its ends.
    const fade = Math.min(1, s / 2, (left - s) / 2);
    let half = PATH_HALF * (1 + 0.1 * fade * noise1(s / 4.5, seed));
    if (worn) {
      // Narrowing toward the worn end, and to a tip over its last third of a tile.
      const toEnd = left - s + wear.stop;
      half = Math.min(half, wornWidth(toEnd) / 2) * (0.2 + 0.8 * clamp((left - s) / 0.45) ** 0.6);
    }
    const lx = x + nx * half;
    const ly = y + ny * half;
    const rx = x - nx * half;
    const ry = y - ny * half;
    rib.push(d.sx(lx, ly), d.sy(lx, ly), d.sx(rx, ry), d.sy(rx, ry));
  }
  d.surface.strip(rib, n, PAPER, alpha * d.strength);
  if (worn) wornEnd(d, path.pts, total, wear.patches, alpha, seed);
}

/**
 * The worn patches past a band's end: each a ragged piece of the band, narrower toward the end,
 * off the line to one side and then the other.
 */
function wornEnd(
  d: Draw,
  pts: readonly number[],
  total: number,
  patches: readonly [number, number, number][],
  alpha: number,
  seed: number,
): void {
  const p = resample(pts, 0.1);
  const flip = hash(seed, 84) < 0.5 ? 1 : -1;
  for (const [k, [back, wide, long]] of patches.entries()) {
    const i = clamp(Math.round((total - back) / 0.1), 0, p.length / 2 - 1);
    const [nx, ny] = normalAt(p, i);
    // Along the path toward its end.
    const tx = -ny;
    const ty = nx;
    const side = (k % 2 === 0 ? flip : -flip) * (0.06 + 0.1 * hash(seed, k, 82));
    const x = at(p, i * 2) + nx * side;
    const y = at(p, i * 2 + 1) + ny * side;
    const blob: number[] = [];
    for (let q = 0; q < 10; q++) {
      const a = (q / 10) * Math.PI * 2 + (hash(seed, k * 10 + q, 86) - 0.5) * 0.3;
      const r = 0.5 * (0.72 + 0.28 * hash(seed, k * 10 + q, 85));
      const u = Math.cos(a) * r * long;
      // Narrower at the end nearer the path's end.
      const v = Math.sin(a) * r * wide * (1 - 0.3 * Math.cos(a));
      blob.push(x + tx * u + nx * v, y + ty * u + ny * v);
    }
    d.fill(blob, PAPER, alpha, true);
  }
}

/** The normal to a line at its i-th point, to the right of its direction (y down). */
function normalAt(p: readonly number[], i: number): [number, number] {
  const n = p.length / 2;
  const a = Math.max(0, i - 1);
  const b = Math.min(n - 1, i + 1);
  const tx = at(p, b * 2) - at(p, a * 2);
  const ty = at(p, b * 2 + 1) - at(p, a * 2 + 1);
  const l = Math.hypot(tx, ty) || 1;
  return [ty / l, -tx / l];
}

function drawPaths(d: Draw, c: Country): void {
  for (const [k, path] of c.paths.entries()) {
    d.strength = 1;
    drawBand(d, path, PATH_WASH, c.spec.seed * 13 + k);
  }
  // Stones after every band, so a band laid later never covers one.
  for (const path of c.paths)
    for (const group of path.stones) for (const st of group) drawStone(d, st);
}

/**
 * A ridge: one crest line at contour weight, and hachures on its fall at form weight, a tile to a
 * tile and a half long, starting on the crest and leaving in a flick. They lean with the fall and
 * fan round a bend, 3 to 7 px apart and never even, in runs of five to twelve; between runs the
 * crest goes on alone for one to three tiles.
 */
function drawRidge(d: Draw, c: Country, r: Country["ridges"][number]): void {
  const crest = r.crest;
  const n = crest.length / 2;
  for (const [q, run] of runsInside(c, crest, r.seed).entries()) {
    d.strength =
      LINE *
      inkAt(
        c,
        at(run, Math.floor(run.length / 4) * 2),
        at(run, Math.floor(run.length / 4) * 2 + 1),
      );
    d.curve(run, CONTOUR, r.seed * 5 + q);
  }
  const T = c.T;
  const lean = 0.2;
  let s = 0.6 + hash(r.seed, 1) * 1.2;
  let k = 0;
  const total = (n - 1) * 0.5;
  while (s < total - 0.6) {
    const count = 5 + Math.floor(hash(r.seed, k, 2) * 8);
    for (let q = 0; q < count && s < total - 0.6; q++) {
      const i = Math.floor(s / 0.5);
      const u = s / 0.5 - i;
      const x = at(crest, i * 2) + (at(crest, i * 2 + 2) - at(crest, i * 2)) * u;
      const y = at(crest, i * 2 + 1) + (at(crest, i * 2 + 3) - at(crest, i * 2 + 1)) * u;
      if (edgeOf(c, x, y) > 1.6) {
        const a = Math.max(0, i - 2);
        const b = Math.min(n - 1, i + 3);
        const tx = at(crest, b * 2) - at(crest, a * 2);
        const ty = at(crest, b * 2 + 1) - at(crest, a * 2 + 1);
        const l = Math.hypot(tx, ty) || 1;
        // The fall: the crest's normal on its falling side, leant a little toward the lower right.
        let fx = (ty / l) * r.fall;
        let fy = (-tx / l) * r.fall;
        const cs = Math.cos(lean);
        const sn = Math.sin(lean);
        const rx = fx * cs - fy * sn;
        const ry = fx * sn + fy * cs;
        fx = rx;
        fy = ry;
        // Longest in the middle of a run and of the ridge, shorter toward the ends of each.
        const inRun = Math.sin((Math.PI * (q + 0.5)) / count) ** 0.6;
        const ends = Math.min(1, s / 4, (total - s) / 4);
        const len =
          1 + 0.5 * inRun * (0.55 + 0.45 * ends) * (0.8 + 0.2 * hash(r.seed, k * 20 + q, 3));
        d.strength = LINE * inkAt(c, x, y);
        // Each stroke bows a little, the same way through a run, as a hand pulling down a slope.
        const bow = len * 0.07 * (hash(r.seed, k, 9) < 0.5 ? 1 : -1);
        d.curve(
          [
            x + fx * 0.04,
            y + fy * 0.04,
            x + fx * len * 0.5 + (tx / l) * bow,
            y + fy * len * 0.5 + (ty / l) * bow,
            x + fx * len,
            y + fy * len,
          ],
          FORM,
          r.seed * 11 + k * 20 + q,
        );
      }
      s += (3 + hash(r.seed, k * 20 + q, 4) * 4) / T;
    }
    s += 1 + hash(r.seed, k, 5) * 2;
    k++;
  }
}

function drawMarks(d: Draw, c: Country): void {
  for (const clump of c.clumps)
    for (const m of clump.marks) {
      d.strength = LINE * inkAt(c, m.x, m.y);
      if (m.kind === 0) {
        for (let b = 0; b < 3; b++) {
          const lean = (b - 1) * 0.09 + (hash(m.seed, b) - 0.5) * 0.06;
          d.line(
            m.x + b * 0.08,
            m.y,
            m.x + b * 0.08 + lean,
            m.y - (0.2 + hash(m.seed, b + 4) * 0.12) * UP,
            FORM,
            m.seed + b,
          );
        }
      } else
        d.curve(
          [
            m.x - 0.15,
            m.y,
            m.x - 0.08,
            m.y - 0.12 * UP,
            m.x + 0.1,
            m.y - 0.13 * UP,
            m.x + 0.17,
            m.y,
          ],
          FORM,
          m.seed,
        );
    }
}

// ---------------------------------------------------------------- the diagnostic

/**
 * Still 3 of the art brief: the layout under the drawing, in plain marks. It is not the target.
 * With `crowns`, each tree in a wood is an outlined mark the size of a crown standing on its foot,
 * 14 px across and 28 tall, drawn back to front, so the pattern can be judged before the trees are
 * drawn (#573).
 */
export function drawCountryPlan(d: Draw, c: Country, v: View, crowns = false): void {
  const strength = d.strength;
  const ink = d.ink;
  d.push();
  d.move(v.ox, v.oy);
  d.scale(v.T);
  d.strength = 0.9;
  // District borders, in blue.
  d.ink = 0x2f5f9f;
  for (const b of c.borders) d.curve(b.pts, HAIR, b.a * 100 + b.b);
  // The yard and its strip.
  const Y = c.yard;
  const ring = (grow: number): number[] => {
    const out: number[] = [];
    for (let k = 0; k <= 64; k++) {
      const a = (k / 64) * Math.PI * 2;
      const x = Math.cos(a) > 0 ? Y.x1 - Y.r : Y.x0 + Y.r;
      const y = Math.sin(a) > 0 ? Y.y1 - Y.r : Y.y0 + Y.r;
      out.push(x + Math.cos(a) * (Y.r + grow), y + Math.sin(a) * (Y.r + grow));
    }
    return out;
  };
  d.curve(ring(0), FORM, 3);
  d.curve(ring(2), HAIR, 4);
  // Clear ground, in purple, and each pocket's number.
  d.ink = 0x7a3f9a;
  for (const p of c.pockets) {
    for (let k = 0; k < 16; k += 2) {
      const a0 = (k / 16) * Math.PI * 2;
      const a1 = ((k + 1) / 16) * Math.PI * 2;
      d.line(
        p.x + Math.cos(a0) * CLEAR,
        p.y + Math.sin(a0) * CLEAR,
        p.x + Math.cos(a1) * CLEAR,
        p.y + Math.sin(a1) * CLEAR,
        FORM,
        p.n,
      );
    }
    d.dot(p.x, p.y, 3);
  }
  // Passages in green, fords as squares.
  d.ink = 0x2a7a3a;
  for (const q of c.passages) {
    if (q.ford) d.path(d.box(q.x - 1, q.y - 1, q.x + 1, q.y + 1), FORM, 7, true);
    else d.curve(d.round(q.x, q.y, 0.9, 0.9, 10), FORM, 8, true);
  }
  // Trees as dots, a copse's as rings; a ridge's high points as triangles.
  d.ink = 0x2f2621;
  if (crowns) {
    const rx = 7 / v.T;
    const ry = 14 / v.T;
    const all = c.woods.flatMap((w) => w.place.trees).sort((a, b) => a.y - b.y);
    for (const [k, t] of all.entries())
      d.path(d.round(t.x, t.y - ry, rx, ry, 16), t.copse ? HAIR : FORM, 20 + k, true);
  } else
    for (const w of c.woods)
      for (const t of w.place.trees) {
        if (t.copse) d.curve(d.round(t.x, t.y, 0.22, 0.22, 8), HAIR, 9, true);
        else d.dot(t.x, t.y, 1.8);
      }
  d.ink = 0x9c3b22;
  for (const r of c.ridges)
    for (let i = 0; i < r.highs.length; i += 2) {
      const x = at(r.highs, i);
      const y = at(r.highs, i + 1);
      d.path([x, y - 0.6, x + 0.55, y + 0.35, x - 0.55, y + 0.35], FORM, 10 + i, true);
    }
  d.pop();
  d.ink = ink;
  d.strength = strength;
}

// ---------------------------------------------------------------- the scenes

const NOBODY: Feed = {
  citizens: () => [],
  citizen: () => undefined,
  monsters: () => [],
  home: () => undefined,
  hits: [],
  blows: [],
  shots: [],
  kills: [],
  markers: [],
  burns: [],
  slams: [],
  thrusts: [],
  telegraphs: [],
  chests: [],
  scripted: true,
};

/** The seed the look target's country is grown from: picked by eye from the first nine. */
export const COUNTRY_SEED = 6;

/** The corner slips of the country scenes: peace, a minute after the ramp came down. */
function countryCorners(size: "Medium" | "Large"): (t: number) => Corners {
  const levels = size === "Large" ? [31, 76] : [23, 68];
  const since = 80;
  return (t: number): Corners => ({
    left: MARCH - LANDED - since - t,
    to: "march",
    gone: clamp((since + t) / (MARCH - LANDED)),
    horn: 1,
    late: false,
    head: `${size} ${levels[0]}–${levels[1]}`,
    lines: ["packs ×2", "rares +40%"],
    log: null,
    counts: [0, 0, 0, 0],
  });
}

/** What the country scene grows its country from: the landing, the seed and its corner slips. */
export function countrySpec(size: "Medium" | "Large", seed = COUNTRY_SEED): CountrySpec {
  return {
    ...(size === "Large" ? LARGE : MEDIUM),
    seed,
    keepOff: cornerBoxes(countryCorners(size)(0)),
  };
}

/**
 * The country of the first city's medium or large landing, with the city on it and nobody out,
 * and with its plan marked over it if asked: the trees as dots, or as marks the size of a crown.
 */
export function countryScene(
  size: "Medium" | "Large",
  plan: false | "dots" | "crowns" = false,
  seed = COUNTRY_SEED,
): LandingScene & { paper: { pale: number } } {
  const levels: readonly [number, number] = size === "Large" ? [31, 76] : [23, 68];
  const corners = countryCorners(size);
  const c = growCountry(countrySpec(size, seed));
  const land: Landing = {
    size,
    cols: c.cols,
    rows: c.rows,
    T: c.T,
    ox: c.ox,
    oy: c.oy,
    city: c.city,
    rampSide: 1,
    levels,
    patches: [],
    river: [],
    left: [],
    right: [],
    fords: [],
    paths: [],
    clumps: [],
    masses: [],
    things: [],
    pockets: [],
  };
  const report = countryReport(c);
  const stage: Stage = {
    land,
    feed: NOBODY,
    seconds: 10,
    sizes: MID_SIZES,
    view: () => ({ T: c.T, ox: c.ox, oy: c.oy }),
    city: () => ({
      gait: 0,
      walk: 0,
      settle: 1,
      ramp: 1,
      rampSide: 1,
      detail: 0,
      size: 40,
      crew: [],
      lantern: 0.2,
      wide: true,
    }),
    black: () => null,
    corners,
    ground: (d, v) => {
      drawCountry(d, c, v);
      if (plan) drawCountryPlan(d, c, v, plan === "crowns");
    },
    cityScale: c.cityScale,
    extra: () => report,
  };
  return { ...landingScene(stage), paper: { pale: 0.5 } };
}
