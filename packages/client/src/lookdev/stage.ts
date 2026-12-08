// What every scene of the look target shares (docs/art.md, sections 3, 4 and
// 11): the rule round the picture, the four corner slips, the black at the
// rim of a landing, shadows, and the name tags with their hold rule.

import { BLOW, CONTOUR, type Draw, FORM, HAIR, INK, PAPER } from "./draw.ts";
import { clamp, hash, lerp, mix, noise1 } from "./geom.ts";
import { HEIGHT, measure, WIDTH } from "./surface.ts";

/** The rule round the picture, 20 px in from the frame's edge. */
export const FRAME = { x0: 20, y0: 20, x1: WIDTH - 20, y1: HEIGHT - 20 } as const;

export const SHADOW = 0x4a4038;
export const BRUISE = 0x5a2a3a;
export const OXIDE = 0xa8644a;
/** How much taller a thing stands than its plan scale, and how flat a shape on the ground is drawn. */
export const UP = 1.4;
export const BACK = 0.8;

/** A citizen's height by the camera (docs/art.md, section 5): px a tile, then px tall. */
const CITIZEN_BY_TILE = [
  [14, 40],
  [17, 42],
  [23, 46],
  [31, 58],
  [47, 76],
  [66, 96],
  [100, 120],
] as const;

/**
 * A citizen's height in pixels at `T` px a tile: on the straight line between two columns of the
 * bible's table, 40 px below the first and 120 past the last.
 */
export function citizenFor(T: number): number {
  const first = CITIZEN_BY_TILE[0];
  if (T <= first[0]) return first[1];
  for (let k = 1; k < CITIZEN_BY_TILE.length; k++) {
    const [t1, s1] = CITIZEN_BY_TILE[k] as readonly [number, number];
    const [t0, s0] = CITIZEN_BY_TILE[k - 1] as readonly [number, number];
    if (T <= t1) return lerp(s0, s1, (T - t0) / (t1 - t0));
  }
  return 120;
}

// ---------------------------------------------------------------- the rule

export function drawFrameRule(d: Draw): void {
  const { x0, y0, x1, y1 } = FRAME;
  const s = d.surface;
  s.paper(0, 0, WIDTH, y0);
  s.paper(0, y1, WIDTH, HEIGHT);
  s.paper(0, y0, x0, y1);
  s.paper(x1, y0, WIDTH, y1);
  d.rule(x0, y0, x1, y0, CONTOUR, 11);
  d.rule(x1, y0, x1, y1, CONTOUR, 12);
  d.rule(x1, y1, x0, y1, CONTOUR, 13);
  d.rule(x0, y1, x0, y0, CONTOUR, 14);
}

// ---------------------------------------------------------------- shadows

/** A cast shadow to the lower right, in frame pixels, for something `h` px tall and `w` px wide. */
export function castShadow(
  d: Draw,
  x: number,
  y: number,
  h: number,
  w: number,
  alpha = 0.24,
): void {
  const pts: number[] = [];
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const along = Math.cos(a) * (w * 0.36 + h * 0.13);
    const across = Math.sin(a) * (w * 0.2 + 2);
    const cx = x + w * 0.1 + h * 0.12;
    const cy = y + 2 + h * 0.05;
    pts.push(cx + along * 0.92 - across * 0.35, cy + along * 0.3 + across * BACK);
  }
  d.wash(pts, SHADOW, alpha, true);
}

// ---------------------------------------------------------------- corners

/** A slip of paper with clipped corners and a frame at form weight. */
export function slip(d: Draw, x: number, y: number, w: number, h: number, seed: number): void {
  const n = 10;
  d.body(
    [
      x + n,
      y,
      x + w - n,
      y,
      x + w,
      y + n,
      x + w,
      y + h - n,
      x + w - n,
      y + h,
      x + n,
      y + h,
      x,
      y + h - n,
      x,
      y + n,
    ],
    { smooth: false, weight: FORM, seed },
  );
}

export interface Corners {
  /**
   * Seconds left on the clock, and what it counts to. With `to` null and no `shield`, the upper
   * left holds nothing: from the march to the break until the shield is built.
   */
  left: number;
  to: "landing" | "march" | "lift-off" | null;
  /**
   * From the march to the break the clock is not drawn and the slip holds the
   * shield (docs/art.md, section 11): each post's lamp, lit or dark, in order
   * round the foot from the far side clockwise, and the pool's loss a minute in percent.
   */
  shield?: { lit: readonly boolean[]; loss: number };
  /** The part of the cycle gone, 0 to 1; the dial's wedge. */
  gone: number;
  /** Where the horn is on the dial, 0 to 1: the stretch after it is hatched. */
  horn: number;
  /** The last two minutes: the wedge and the number in red-brown. */
  late: boolean;
  /** The landing's size and level range, then its modifiers, one a line. */
  head: string;
  lines: readonly string[];
  /** The log's one line: a username ruled in its cloak colour, then an item in its colour or a label. */
  log: { who: string; rgb: number; what: string; whatRgb: number } | null;
  /** Out, aboard, kills, banked. */
  counts: readonly [number, number, number, number];
  alpha?: number;
}

/** The four corner slips. Returns the rectangles they cover (x0, y0, x1, y1, …). */
export function drawCorners(d: Draw, c: Corners): number[] {
  const taken: number[] = [];
  const strength = d.strength;
  d.strength = strength * (c.alpha ?? 1);
  const inset = 18;
  if (c.shield) {
    // The shield in the clock's place: a ring of one dot a post, lamps lit of posts at 32 px,
    // the loss a minute at 24 px in red-brown beside them, and `shield` under at 20.
    const { w, h, count, loss } = shieldSlip(c.shield);
    const x = FRAME.x0 + inset;
    const y = FRAME.y0 + inset;
    slip(d, x, y, w, h, 31);
    const cx = x + CLOCK.dial;
    const cy = y + h / 2;
    const r = 30;
    const n = c.shield.lit.length;
    c.shield.lit.forEach((on, k) => {
      const a = -Math.PI / 2 + (k / n) * Math.PI * 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (on) {
        d.dot(px, py, 4.6, INK);
        d.dot(px, py, 3.2, LAMP_ACCENT);
      } else d.dot(px, py, 3.2, INK);
    });
    d.text(count, x + CLOCK.text, y + CLOCK.base, { size: 32 });
    const cw = measure("roman", 32, count);
    d.text(loss, x + CLOCK.text + cw + 12, y + CLOCK.base, { size: 24, rgb: BLOW });
    d.text("shield", x + CLOCK.text + 1, y + CLOCK.under, { size: 20 });
    taken.push(x, y, x + w, y + h);
  } else if (c.to !== null) {
    // The clock: a dial 60 px across, the time left at 32 px, what it counts to under it at 20.
    const time = clockText(c.left);
    const label = clockLabel(c.to);
    const w = clockWidth(time, label);
    const h = CLOCK.h;
    const x = FRAME.x0 + inset;
    const y = FRAME.y0 + inset;
    slip(d, x, y, w, h, 31);
    const cx = x + CLOCK.dial;
    const cy = y + h / 2;
    const r = 30;
    const tint = c.late ? BLOW : 0xc9a36b;
    const wedge = [cx, cy];
    for (let i = 0; i <= 40; i++) {
      const a = -Math.PI / 2 + (i / 40) * c.gone * Math.PI * 2;
      wedge.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    if (c.gone > 0.005) d.wash(wedge, tint, 0.8);
    const end = [cx, cy];
    for (let i = 0; i <= 12; i++) {
      const a = -Math.PI / 2 + (c.horn + (i / 12) * (1 - c.horn)) * Math.PI * 2;
      end.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    if (c.horn < 0.999) d.hatch(end, 2, INK, 0.8);
    d.curve(d.round(cx, cy, r, r, 24).slice(), CONTOUR, 32, true);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      d.line(
        cx + Math.cos(a) * (r - 6),
        cy + Math.sin(a) * (r - 6),
        cx + Math.cos(a) * r,
        cy + Math.sin(a) * r,
        i % 3 ? HAIR : FORM,
        40 + i,
      );
    }
    const ha = -Math.PI / 2 + c.gone * Math.PI * 2;
    d.line(cx, cy, cx + Math.cos(ha) * (r - 4), cy + Math.sin(ha) * (r - 4), CONTOUR, 33);
    d.dot(cx, cy, 3);
    d.text(time, x + CLOCK.text, y + CLOCK.base, {
      size: 32,
      rgb: c.late ? mix(BLOW, INK, 0.1) : INK,
    });
    d.text(label, x + CLOCK.text + 1, y + CLOCK.under, { size: 20 });
    taken.push(x, y, x + w, y + h);
  }
  // The landing: its size and level range at 24, its modifiers at 20, one a line.
  {
    const [w, h] = landingSlip(c);
    const x = FRAME.x1 - inset - w;
    const y = FRAME.y0 + inset;
    slip(d, x, y, w, h, 51);
    d.text(c.head, x + 18, y + 34, { size: 24 });
    for (const [i, l] of c.lines.entries()) d.text(l, x + 18, y + 60 + i * 24, { size: 20 });
    taken.push(x, y, x + w, y + h);
  }
  // The log: one line at 24.
  if (c.log) {
    const { who, what } = c.log;
    const ww = measure("roman", 24, who);
    const w = ww + 30 + measure("roman", 24, what) + 36;
    const h = BOTTOM_H;
    const x = FRAME.x0 + inset;
    const y = FRAME.y1 - inset - h;
    slip(d, x, y, w, h, 61);
    d.text(who, x + 18, y + 31, { size: 24 });
    d.fill(d.box(x + 18, y + 36, x + 18 + ww, y + 36 + FORM), c.log.rgb);
    d.text(what, x + 18 + ww + 30, y + 31, { size: 24, rgb: c.log.whatRgb });
    taken.push(x, y, x + w, y + h);
  }
  // Counts: an icon and a number each, at 24.
  {
    const counts = c.counts.map(String);
    const h = BOTTOM_H;
    const w = countsWidth(counts);
    const x0 = FRAME.x1 - inset - w;
    const y = FRAME.y1 - inset - h;
    slip(d, x0, y, w, h, 71);
    let x = x0 + 12;
    counts.forEach((s, k) => {
      const ix = x + 12;
      const iy = y + h / 2;
      if (k === 0) {
        // Out: a cloaked figure.
        d.body([ix - 7, iy + 11, ix - 5, iy - 1, ix + 5, iy - 1, ix + 7, iy + 11], {
          smooth: false,
          wash: 0x7a9cc0,
          weight: FORM,
          seed: 72,
        });
        d.body(d.round(ix, iy - 6, 5, 5, 8), { weight: FORM, seed: 73 });
        d.body([ix - 5, iy - 9, ix, iy - 19, ix + 5, iy - 9], {
          smooth: false,
          weight: FORM,
          wash: 0x7a9cc0,
          seed: 74,
        });
      } else if (k === 1) {
        // Aboard: the hull on its legs.
        d.body([ix - 12, iy - 3, ix + 12, iy - 3, ix + 8, iy + 3, ix - 9, iy + 3], {
          smooth: false,
          wash: 0x5b5048,
          washAlpha: 0.8,
          weight: FORM,
          seed: 75,
        });
        d.body(d.box(ix - 6, iy - 10, ix + 2, iy - 3), {
          smooth: false,
          wash: OXIDE,
          washAlpha: 0.8,
          weight: FORM,
          seed: 76,
        });
        for (const lx of [-8, -2, 3, 9])
          d.line(ix + lx, iy + 2, ix + lx * 1.35, iy + 11, FORM, 77 + lx);
      } else if (k === 2) {
        // Kills: a splash of ink.
        d.fill(d.round(ix, iy + 1, 7, 5.5, 10, 78), INK, 1, true);
        d.dot(ix + 10, iy - 5, 2);
        d.dot(ix - 10, iy + 6, 1.6);
        d.dot(ix + 7, iy + 8, 1.3);
      } else {
        // Banked: a tied sack.
        d.body(
          [
            ix - 8,
            iy + 10,
            ix - 9,
            iy,
            ix - 3,
            iy - 6,
            ix + 3,
            iy - 6,
            ix + 9,
            iy,
            ix + 8,
            iy + 10,
          ],
          {
            wash: 0xc9a36b,
            washAlpha: 0.85,
            weight: FORM,
            seed: 79,
          },
        );
        d.line(ix - 4, iy - 6, ix + 4, iy - 6, CONTOUR, 80);
        d.line(ix - 2, iy - 6, ix - 4, iy - 11, FORM, 81);
        d.line(ix + 2, iy - 6, ix + 4, iy - 11, FORM, 82);
      }
      d.text(s, x + COUNT_TEXT, y + 32, { size: 24 });
      x += countCell(s);
    });
    taken.push(x0, y, x0 + w, y + h);
  }
  d.strength = strength;
  return taken;
}

/** Seconds as m:ss. */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds - 1e-6));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** The label under the clock's number: what the number counts to, not the beat on screen. */
export function clockLabel(to: NonNullable<Corners["to"]>): string {
  return to === "march" ? "to the march" : `to ${to}`;
}

/** The lamp accent, for the shield's lit dots in the corner. */
const LAMP_ACCENT = 0xf6cf6a;

/**
 * The pool's loss a minute as the corner sets it: a negative whole percent of the full pool, or 0%.
 * The minus is an en dash: the faces have no minus sign (U+2212).
 */
export function lossText(loss: number): string {
  const v = Math.round(Math.max(0, loss));
  return v === 0 ? "0%" : `–${v}%`;
}

/** The shield's slip: its size and the two numbers it sets. */
function shieldSlip(s: { lit: readonly boolean[]; loss: number }): {
  w: number;
  h: number;
  count: string;
  loss: string;
} {
  const count = `${s.lit.filter(Boolean).length}/${s.lit.length}`;
  const loss = lossText(s.loss);
  const w = CLOCK.text + measure("roman", 32, count) + 12 + measure("roman", 24, loss) + 22;
  return { w, h: CLOCK.h, count, loss };
}

/**
 * The clock's slip: its height, the dial's middle from its left edge, where the number starts and
 * the baselines of the number and of the label under it.
 */
const CLOCK = { h: 84, dial: 42, text: 84, base: 44, under: 68 } as const;
const clockWidth = (time: string, to: string): number =>
  CLOCK.text + Math.max(measure("roman", 32, time), measure("roman", 20, to)) + 22;
/** The landing's slip, wide and high. */
const landingSlip = (c: Corners): [number, number] => [
  Math.max(measure("roman", 24, c.head), ...c.lines.map((l) => measure("roman", 20, l))) + 36,
  24 + 26 + c.lines.length * 24,
];
/** The log's and the counts' slips are this high. */
const BOTTOM_H = 48;
/** Where a count's number starts in its cell, and a cell's width. */
const COUNT_TEXT = 32;
const countCell = (s: string): number => COUNT_TEXT + measure("roman", 24, s) + 20;
const countsWidth = (counts: readonly string[]): number =>
  counts.reduce((sum, s) => sum + countCell(s), 0) + 12;

/** The corners' rectangles without drawing them, for laying tags out ahead of a frame. */
export function cornerBoxes(c: Corners): number[] {
  const out: number[] = [];
  const inset = 18;
  if (c.shield || c.to !== null) {
    const w0 = c.shield
      ? shieldSlip(c.shield).w
      : clockWidth(clockText(c.left), c.to === null ? "" : clockLabel(c.to));
    out.push(FRAME.x0 + inset, FRAME.y0 + inset, FRAME.x0 + inset + w0, FRAME.y0 + inset + CLOCK.h);
  }
  const [w1, h1] = landingSlip(c);
  out.push(FRAME.x1 - inset - w1, FRAME.y0 + inset, FRAME.x1 - inset, FRAME.y0 + inset + h1);
  // The log's slip is laid out for the longest line it shows, so tags stay off it whatever it says;
  // the counts' for four numbers of up to four figures.
  const log = 560;
  const counts = Math.max(
    countsWidth(c.counts.map(String)),
    countsWidth(["0", "00", "0000", "0000"]),
  );
  out.push(FRAME.x0 + inset, FRAME.y1 - inset - BOTTOM_H, FRAME.x0 + inset + log, FRAME.y1 - inset);
  out.push(
    FRAME.x1 - inset - counts,
    FRAME.y1 - inset - BOTTOM_H,
    FRAME.x1 - inset,
    FRAME.y1 - inset,
  );
  return out;
}

// ---------------------------------------------------------------- the black

export interface Station {
  ix: number;
  iy: number;
  ox: number;
  oy: number;
  nx: number;
  ny: number;
  /** 0 to 1: how far in the black has come here. */
  env: number;
}

/** A band of black along one edge of a box, in frame pixels. */
export function band(
  box: { x0: number; y0: number; x1: number; y1: number },
  edge: "n" | "s" | "e" | "w",
  depth: number,
  seed: number,
): Station[] {
  const out: Station[] = [];
  const horizontal = edge === "n" || edge === "s";
  const from = (horizontal ? box.x0 : box.y0) - 30;
  const to = (horizontal ? box.x1 : box.y1) + 30;
  const steps = Math.max(2, Math.round((to - from) / 12));
  for (let s = 0; s <= steps; s++) {
    const along = lerp(from, to, s / steps);
    const dd =
      depth * (0.82 + 0.18 * noise1(along / 190, seed)) +
      14 * noise1(along / 46, seed + 1) +
      6 * noise1(along / 14, seed + 2);
    const dep = Math.max(8, dd);
    let x = 0;
    let y = 0;
    let nx = 0;
    let ny = 0;
    if (edge === "e") [x, y, nx, ny] = [box.x1, along, -1, 0];
    else if (edge === "w") [x, y, nx, ny] = [box.x0, along, 1, 0];
    else if (edge === "n") [x, y, nx, ny] = [along, box.y0, 0, 1];
    else [x, y, nx, ny] = [along, box.y1, 0, -1];
    out.push({
      ix: x + nx * dep,
      iy: y + ny * dep,
      ox: x - nx * 40,
      oy: y - ny * 40,
      nx,
      ny,
      env: 1,
    });
  }
  return out;
}

/**
 * The edge of the black as one closed curve round (cx, cy), radii rx and ry in
 * frame pixels. The last point repeats the first.
 */
export function ringEdge(cx: number, cy: number, rx: number, ry: number, seed: number): number[] {
  const out: number[] = [];
  const n = 260;
  for (let s = 0; s <= n; s++) {
    const a = ((s % n) / n) * Math.PI * 2;
    const r =
      1 +
      0.13 * noise1(a * 2.2, seed) +
      0.05 * noise1(a * 9, seed + 1) +
      0.022 * noise1(a * 30, seed + 2);
    out.push(cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r);
  }
  return out;
}

/** Stations along a closed edge, with the black outside it. */
export function ringStations(edge: number[], cx: number, cy: number): Station[] {
  const out: Station[] = [];
  for (let i = 0; i < edge.length; i += 2) {
    const ix = edge[i] as number;
    const iy = edge[i + 1] as number;
    const dx = ix - cx;
    const dy = iy - cy;
    const nl = Math.hypot(dx, dy) || 1;
    out.push({
      ix,
      iy,
      ox: cx + (dx / nl) * 2600,
      oy: cy + (dy / nl) * 2600,
      nx: -dx / nl,
      ny: -dy / nl,
      env: 1,
    });
  }
  return out;
}

/** Whether (x, y) is inside a closed polygon of flat points. */
export function inside(poly: readonly number[], x: number, y: number): boolean {
  let hit = false;
  const n = poly.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i * 2] as number;
    const yi = poly[i * 2 + 1] as number;
    const xj = poly[j * 2] as number;
    const yj = poly[j * 2 + 1] as number;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/**
 * Black on the ground: the bruise ahead in two flat steps, the red-brown hatch
 * of a blow about to land, the mass with heads and backs along its front,
 * bodies crowded on the edge, and eyes and teeth in clusters behind it.
 * Returns how many bodies it stood along the edge.
 */
export function drawBlack(d: Draw, st: Station[], t: number, seed: number, alpha = 1): number {
  const n = st.length;
  if (n < 2) return 0;
  const strength = d.strength;
  d.strength = strength * alpha;
  const strip: number[] = [];
  for (const [ahead, a] of [
    [150, 0.09],
    [64, 0.12],
  ] as const) {
    strip.length = 0;
    for (let i = 0; i < n; i++) {
      const s = st[i] as Station;
      const reach = ahead * s.env * (0.75 + 0.25 * noise1(i / 9, seed + 3));
      strip.push(s.ix + s.nx * reach, s.iy + s.ny * reach, s.ox, s.oy);
    }
    d.surface.strip(strip, n, BRUISE, a * d.strength, true);
  }
  for (let i = 0; i + 1 < n; i += 8) {
    const j = Math.min(n - 1, i + 8);
    const poly: number[] = [];
    for (let k = i; k <= j; k++) {
      const s = st[k] as Station;
      poly.push(s.ix, s.iy);
    }
    for (let k = j; k >= i; k--) {
      const s = st[k] as Station;
      const reach = (34 + 12 * noise1(k / 6, seed + 4)) * s.env;
      poly.push(s.ix + s.nx * reach, s.iy + s.ny * reach);
    }
    d.hatch(poly, 2, BLOW, 0.9, false, 2.2);
  }
  strip.length = 0;
  for (let i = 0; i < n; i++) {
    const s = st[i] as Station;
    const bump =
      Math.abs(Math.sin(i * 0.9 + noise1(i / 7, seed + 5) * 3)) * 9 + hash(i, seed + 6) * 5;
    strip.push(s.ix + s.nx * bump, s.iy + s.ny * bump, s.ox, s.oy);
  }
  d.surface.strip(strip, n, INK, d.strength);
  // Bodies on the edge: a hunched back, a head and a reaching limb, each different, every few stations.
  let bodies = 0;
  for (let i = 1; i < n - 1; i += 2) {
    const s = st[i] as Station;
    if (
      s.ix < FRAME.x0 - 10 ||
      s.ix > FRAME.x1 + 10 ||
      s.iy < FRAME.y0 - 10 ||
      s.iy > FRAME.y1 + 10
    )
      continue;
    if (hash(i, seed + 21) < 0.35) continue;
    const tx = -s.ny;
    const ty = s.nx;
    const size = 9 + hash(i, seed + 22) * 9;
    const lean = (hash(i, seed + 8) - 0.5) * 1.2;
    const bx = s.ix + s.nx * 4;
    const by = s.iy + s.ny * 4;
    // A back humped out of the mass.
    d.fill(
      [
        bx - tx * size,
        by - ty * size,
        bx + s.nx * size * 0.9 - tx * size * 0.4,
        by + s.ny * size * 0.9 - ty * size * 0.4,
        bx + s.nx * size * 1.1 + tx * size * (0.3 + lean * 0.3),
        by + s.ny * size * 1.1 + ty * size * (0.3 + lean * 0.3),
        bx + tx * size,
        by + ty * size,
      ],
      INK,
      1,
      true,
    );
    const hx = bx + s.nx * size * 1.1 + tx * size * (0.6 + lean * 0.4);
    const hy = by + s.ny * size * 1.1 + ty * size * (0.6 + lean * 0.4);
    d.dot(hx, hy, size * 0.42);
    d.dot(hx + s.nx * 1.5, hy + s.ny * 1.5, 1.6, PAPER);
    if (hash(i, seed + 23) < 0.5) {
      const reach = size * (1.4 + hash(i, seed + 24));
      d.line(
        bx + tx * size * 0.4,
        by + ty * size * 0.4,
        bx + s.nx * reach + tx * size * lean,
        by + s.ny * reach + ty * size * lean,
        CONTOUR,
        i + 600,
      );
    }
    bodies++;
  }
  // Eyes and teeth inside the front, thick near the edge and in clusters.
  for (let i = 2; i < n; i += 3) {
    const s = st[i] as Station;
    if (noise1(i / 5, seed + 12) < 0.45) continue;
    const room = Math.hypot(s.ix - s.ox, s.iy - s.oy) - 40;
    if (room < 18) continue;
    const cluster = 1 + Math.floor(hash(i, seed + 13) * 3);
    for (let c = 0; c < cluster; c++) {
      const back = 10 + hash(i, seed + 10 + c * 7) ** 2 * Math.min(140, room * 0.8);
      const side = (hash(i, seed + 14 + c) - 0.5) * 16;
      const ex = s.ix - s.nx * back - s.ny * side;
      const ey = s.iy - s.ny * back + s.nx * side;
      if (ex < FRAME.x0 || ex > FRAME.x1 || ey < FRAME.y0 || ey > FRAME.y1) continue;
      const blink = Math.sin(t * 0.9 + i * 2.7 + c) > 0.94;
      const r = 1.8 + hash(i, seed + 11 + c) * 1.6;
      if (!blink) {
        d.dot(ex, ey, r, PAPER);
        d.dot(ex - s.ny * r * 2.8, ey + s.nx * r * 2.8, r * 0.9, PAPER);
      }
      if ((i + c) % 11 === 2)
        for (let tooth = 0; tooth < 4; tooth++) {
          const tx = ex - 4 + tooth * 5;
          d.fill([tx, ey + 7, tx + 4, ey + 7, tx + 2, ey + 13], PAPER);
        }
    }
  }
  d.strength = strength;
  return bodies;
}

// ---------------------------------------------------------------- tags

/**
 * A name tag is 20 px at every camera and however many are out, and a called tag 24 px
 * (docs/art.md, section 11). `tagSize` is the one place a tag's size is chosen.
 */
export const TAG_SIZE = 20;
export const TAG_CALLED = 24;
/** The paper halo round a tag and a den's letters, in pixels. */
export const HALO = 3;
/** Resting ink for ordinary crew rows and quiet ground tags. */
export const TAG_QUIET = 0.6;
/** How far over its owner's hat a tag's own spot is, to its baseline (docs/art.md, section 11). */
export const TAG_LIFT = 6;

/** A blow's number by what it was (docs/art.md, section 10). */
export const NUMBER = { blow: 20, kill: 24, crit: 32, top: 48 } as const;
/** The paper halo for lettering of a size: 3 px at 20 and 24, 4 at 32, 6 at 48. */
export const haloFor = (size: number): number => (size >= 48 ? 6 : size >= 32 ? 4 : 3);

/**
 * The spots beside the figure, right then left: worked out from the owner's feet and size, so the
 * tag's near end is 6 px from the figure and its baseline level with the head. Without the feet they
 * stand where these offsets say.
 */
const BESIDE_RIGHT = [96, 14] as const;
const BESIDE_LEFT = [-96, 14] as const;
const DECK_NAME_GAP = 40;

/**
 * Where a tag may go, as offsets from its spot over the hat: over it first, then beside its owner
 * at the height of its head, then the nearest of a fixed set up to 100 px away.
 */
export const SPOTS: (readonly [number, number])[] = [[0, 0], BESIDE_RIGHT, BESIDE_LEFT];
for (const r of [22, 44, 66, 88])
  for (const ox of [0, 40, -40, 80, -80, 20, -20, 60, -60])
    if (Math.hypot(ox, r) <= 100) SPOTS.push([ox, -r]);
for (const oy of [-10, 14, 38]) for (const ox of [96, -96, 70, -70]) SPOTS.push([ox, oy]);
for (const [ox, oy] of [
  [0, 60],
  [50, 54],
  [-50, 54],
  [0, 84],
  [64, 74],
  [-64, 74],
] as const)
  SPOTS.push([ox, oy]);

// Leave a route to clear paper when the deck or a pack fills the spots by a ground citizen.
const GROUND_SPOTS = [...SPOTS];
for (const r of [115, 145, 180, 220]) {
  GROUND_SPOTS.push([0, r], [0, -r], [r, 0], [-r, 0]);
  const diagonal = Math.round(r * Math.SQRT1_2);
  for (const x of [-diagonal, diagonal])
    for (const y of [-diagonal, diagonal]) GROUND_SPOTS.push([x, y]);
}

// A half-line step above the hat and a pair of last-resort spots for the crowded deck.
const DECK_SPOTS: (readonly [number, number])[] = [...SPOTS, [0, -12], [0, -110], [0, 110]];

export interface TagWant {
  /** Who it belongs to; a tag keeps its spot by this. */
  key: number;
  /** The top of its owner's hat, in frame pixels. */
  x: number;
  y: number;
  name: string;
  rgb: number;
  /** Its size in pixels; TAG_SIZE if not said. */
  size?: number;
  /** Called by its chatter: drawn with a ring round its owner's feet. */
  called?: boolean;
  /** The owner's feet and height, for the ring and the spots beside the figure. */
  feet?: [number, number, number];
  /** In transit, the visible head box if the figure is behind cover. */
  deck?: { coveredHead: readonly [number, number, number, number] | undefined };
  /**
   * Whether the tag is at full ink now: its owner is in a fight, near a drop, in the log or called,
   * or 20 or fewer are out. A tag not loud eases to TAG_QUIET. Loud if not said.
   */
  loud?: boolean;
  /** Laid out before tags of a higher rank, after called ones; 0 if not said. */
  rank?: number;
  /** Lift directly to a free spot if the slide there would hide the tag. */
  keepVisible?: boolean;
  /** The citizen was just named in a column. Keep its ink visible at the first free spot. */
  fromColumn?: boolean;
  /** Ground names keep their entire lettering and rule outside these bounds. */
  clearance?: Boxes;
}

export interface PlacedTag {
  key: number;
  name: string;
  rgb: number;
  /** The owner's hat. */
  x: number;
  y: number;
  /** Where the tag is drawn: the middle of its baseline. */
  cx: number;
  base: number;
  w: number;
  alpha: number;
  /** Its ink, TAG_QUIET to 1: the letters and the leader are set this strong, the rule always full. */
  ink: number;
  size: number;
  called: boolean;
  feet: [number, number, number] | null;
  deck?: TagWant["deck"];
  /** Aboard names share a leader, with an individual leader and head ring when called. */
  column?: boolean;
}

/** A tag's box, from the middle of its baseline, the halo included. */
export const tagBox = (
  cx: number,
  base: number,
  w: number,
  size = TAG_SIZE,
): [number, number, number, number] => [
  cx - w / 2 - HALO,
  base - size * 0.78 - HALO,
  cx + w / 2 + HALO,
  base + size * 0.12 + HALO,
];

export function nameBox(tag: Pick<PlacedTag, "cx" | "base" | "w" | "size" | "called">) {
  const box = tagBox(tag.cx, tag.base, tag.w, tag.size);
  box[3] = Math.max(box[3], tag.base + (tag.called ? 8 : 6.5));
  return box;
}

/** Whether two segments cross. */
export function crosses(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): boolean {
  const d1 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  const d2 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  const d3 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d4 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** Whether a segment passes through a box. */
function throughBox(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  box: readonly [number, number, number, number],
): boolean {
  const [x0, y0, x1, y1] = box;
  for (let k = 0; k <= 12; k++) {
    const x = lerp(ax, bx, k / 12);
    const y = lerp(ay, by, k / 12);
    if (x > x0 && x < x1 && y > y0 && y < y1) return true;
  }
  return false;
}

/**
 * A tag's leader: from the nearest point under its name to its owner's hat, or null while the tag
 * is within 10 px of its owner. With the owner's feet and size that is 10 px from its figure, so a
 * tag beside the figure needs none; without them, 10 px from its own spot over the hat.
 */
export const leaderOf = (
  cx: number,
  base: number,
  size: number,
  x: number,
  y: number,
  w: number,
  feet: readonly [number, number, number] | null = null,
  coveredHead?: NonNullable<TagWant["deck"]>["coveredHead"],
): [number, number, number, number] | null => {
  const sx = clamp(x, cx - w / 2 + 6, cx + w / 2 - 6);
  if (coveredHead && base - size * 0.78 >= coveredHead[3]) {
    const hx = (coveredHead[0] + coveredHead[2]) / 2;
    const hy = (coveredHead[1] + coveredHead[3]) / 2;
    const nearEnd = cx + (hx < cx ? -1 : 1) * Math.max(0, w / 2 - 3);
    const cheek = lerp(coveredHead[0], coveredHead[2], nearEnd < hx ? 0.25 : 0.75);
    return [nearEnd, base - size * 0.78 - HALO, cheek, hy];
  }
  let off: number;
  if (feet) {
    // The figure from its hat to its feet, and the letters without their halo.
    const half = feet[2] * 0.32;
    const dx = Math.max(feet[0] - half - (cx + w / 2), 0, cx - w / 2 - (feet[0] + half));
    const dy = Math.max(y - (base + size * 0.12), 0, base - size * 0.78 - feet[1]);
    off = Math.hypot(dx, dy);
  } else off = Math.hypot(sx - x, base + TAG_LIFT - y);
  return off > 10 ? [sx, base + size * 0.12 + 2, x, y + 4] : null;
};

/** A tag may sit centred over its spot, or with one end over its owner: by this much of its width. */
const SHIFTS = [0, 1, -1] as const;

/** A grid of rectangles for asking quickly whether a new one meets any. */
export class Boxes {
  private readonly cells = new Map<number, number[]>();
  /** Every rectangle added, x0, y0, x1, y1, … in the order added. */
  readonly all: number[] = [];

  /** The rectangles in a flat list x0, y0, x1, y1, … */
  static of(list: readonly number[]): Boxes {
    const boxes = new Boxes();
    for (let k = 0; k + 3 < list.length; k += 4)
      boxes.add(
        list[k] as number,
        list[k + 1] as number,
        list[k + 2] as number,
        list[k + 3] as number,
      );
    return boxes;
  }

  /** Whether `test` holds for any rectangle that may meet this one, by its place in `all`. */
  some(x0: number, y0: number, x1: number, y1: number, test: (at: number) => boolean): boolean {
    for (let gx = Math.floor(x0 / 96); gx <= Math.floor(x1 / 96); gx++)
      for (let gy = Math.floor(y0 / 96); gy <= Math.floor(y1 / 96); gy++) {
        const cell = this.cells.get(gx * 1000 + gy);
        if (cell) for (const i of cell) if (test(i)) return true;
      }
    return false;
  }
  add(x0: number, y0: number, x1: number, y1: number): void {
    const i = this.all.length;
    this.all.push(x0, y0, x1, y1);
    for (let gx = Math.floor(x0 / 96); gx <= Math.floor(x1 / 96); gx++)
      for (let gy = Math.floor(y0 / 96); gy <= Math.floor(y1 / 96); gy++) {
        const key = gx * 1000 + gy;
        let cell = this.cells.get(key);
        if (!cell) {
          cell = [];
          this.cells.set(key, cell);
        }
        cell.push(i);
      }
  }
  meets(x0: number, y0: number, x1: number, y1: number): boolean {
    const a = this.all;
    for (let gx = Math.floor(x0 / 96); gx <= Math.floor(x1 / 96); gx++)
      for (let gy = Math.floor(y0 / 96); gy <= Math.floor(y1 / 96); gy++) {
        const cell = this.cells.get(gx * 1000 + gy);
        if (!cell) continue;
        for (const i of cell)
          if (
            x0 < (a[i + 2] as number) &&
            x1 > (a[i] as number) &&
            y0 < (a[i + 3] as number) &&
            y1 > (a[i + 1] as number)
          )
            return true;
      }
    return false;
  }
}

/**
 * How far a tag may move against its owner in a sixtieth of a second, in pixels: 22.8 px in a
 * tenth of a second, however often it is stepped.
 */
export const TAG_STEP = 3.8;

/** After a figure comes over a tag and it is lifted whole, it holds its new spot this long. */
const TAG_HOLD = 3;
/**
 * A tag finding a new spot keeps off where a figure moving against its owner will be over the
 * longest of these it can, in seconds.
 */
const LOOK_AHEAD = [TAG_HOLD, TAG_HOLD / 2, TAG_HOLD / 4, TAG_HOLD / 8, TAG_HOLD / 16] as const;
/** Slower than this against a tag's owner, in pixels a second, a figure counts as standing. */
const STILL = 12;
/** A tag off its owner's hat keeps this far from another figure's head where it can. */
const FLANK = 10;

interface Held {
  spot: number;
  ox: number;
  oy: number;
  since: number;
  alpha: number;
  ink: number;
  /** When it was last loud. */
  loud: number;
  /** When a figure last came over it and it was lifted to a new spot. */
  lifted: number;
}

/** A tag's ink comes up over 0.2 s, holds 2 s after the reason has gone, and eases back over 0.5 s. */
const INK_UP = 0.2;
const INK_HOLD = 2;
const INK_DOWN = 0.5;

/** A tag's ink after `dt` seconds from `ink`, last loud at `loud`, at `t`. */
export function tagInk(ink: number, loud: number, t: number, dt: number): number {
  const span = 1 - TAG_QUIET;
  if (t - loud <= INK_HOLD) return Math.min(1, ink + (span * dt) / INK_UP);
  return Math.max(TAG_QUIET, ink - (span * dt) / INK_DOWN);
}

/**
 * Name tags that hold their spots. Stepped from the start of a scene, a sixtieth of a second at a
 * time or once a drawn frame: a tag keeps its spot while the spot is free, takes the nearest free
 * one of a fixed set when it is not, and slides there no faster than TAG_STEP a sixtieth of a
 * second. With `heads`, a tag a figure comes over is lifted whole to its new spot and holds it for
 * TAG_HOLD unless covered again.
 */
export class TagLayout {
  private readonly held = new Map<number, Held>();
  private last = Number.NaN;
  /** Each figure's middle at the last step and its velocity, x, y, vx, vy, by key. */
  private readonly going = new Map<number, [number, number, number, number]>();

  /**
   * One step. `taken` is what no tag may lie over (heads, numbers, corners).
   * `show` tags are laid out in their order; with `mustShow` a tag that finds
   * no free spot is still drawn at its nearest, otherwise it fades out.
   */
  step(
    t: number,
    wants: readonly TagWant[],
    taken: readonly number[],
    mustShow: boolean,
    lines: readonly number[] = [],
    /** What a tag keeps off if it can (numbers, labels), but may lie over rather than not be shown. */
    soft: readonly number[] = [],
    /** Whether a tag moved off its own spot keeps off the other owners' spots where it can. */
    keepHomes = false,
    /**
     * Only the spot over the hat and the two beside the figure: a tag that has none of them free
     * is not shown, and no leader is drawn (the widened frame, docs/art.md, section 12).
     */
    near = false,
    /**
     * The top of every hat nearby, x, y, … With these, a tag off its own spot goes only where it is
     * nearer its owner's hat than any of them, unless it must be shown and has nowhere else, so a
     * name never reads as a neighbour's (docs/art.md, section 11).
     */
    heads: readonly number[] = [],
    /**
     * Every figure's box by its key, key, x0, y0, x1, y1, … With these, a tag finding a new spot
     * keeps off where a moving figure is going, and a tag off its owner's hat keeps FLANK clear of
     * another figure's head, where it can.
     */
    figures: readonly number[] = [],
    /** A crossing pole lifts a tag to its next free spot in one drawing. */
    poles: readonly number[] = [],
  ): PlacedTag[] {
    const dt = Number.isNaN(this.last) ? 0 : clamp(t - this.last, 0, 0.25);
    this.last = t;
    // How many sixtieths of a second this step is, to a millionth, so a step of 1/60 s is exactly 1.
    const f = Math.round(dt * 60e6) / 1e6;
    // Each figure's box, velocity and the strip by its head where another's tag does not start.
    const figs: { key: number; box: number[]; vx: number; vy: number }[] = [];
    const flanks = new Boxes();
    const flankKeys: number[] = [];
    const going = new Map<number, [number, number, number, number]>();
    for (let k = 0; k + 4 < figures.length; k += 5) {
      const key = figures[k] as number;
      const box = figures.slice(k + 1, k + 5);
      const [x0, y0, x1, y1] = box as [number, number, number, number];
      const mx = (x0 + x1) / 2;
      const my = (y0 + y1) / 2;
      const was = this.going.get(key);
      const vx = was ? (dt > 0 ? (mx - was[0]) / dt : was[2]) : 0;
      const vy = was ? (dt > 0 ? (my - was[1]) / dt : was[3]) : 0;
      going.set(key, [mx, my, vx, vy]);
      figs.push({ key, box, vx, vy });
      flanks.add(x0 - FLANK, y0, x1 + FLANK, y0 + (y1 - y0) * 0.3);
      flankKeys.push(key);
    }
    this.going.clear();
    for (const [key, v] of going) this.going.set(key, v);
    const poleBoxes = poles.length > 0 ? Boxes.of(poles) : null;
    const boxes = Boxes.of(poleBoxes ? [...taken, ...poles] : taken);
    // What was taken before any tag was laid this step.
    const hard = heads.length > 0 ? Boxes.of(taken) : boxes;
    const softBoxes = new Boxes();
    for (let k = 0; k < soft.length; k += 4)
      softBoxes.add(
        soft[k] as number,
        soft[k + 1] as number,
        soft[k + 2] as number,
        soft[k + 3] as number,
      );
    const out: PlacedTag[] = [];
    const seen = new Set<number>();
    // Leaders already laid this step, and lines drawn on the plate that no leader may cross.
    const leaders: number[] = [...lines];
    const placed: [number, number, number, number][] = [];
    const inFrame = (x0: number, y0: number, x1: number, y1: number): boolean =>
      x0 >= FRAME.x0 + 6 && x1 <= FRAME.x1 - 6 && y0 >= FRAME.y0 + 6 && y1 <= FRAME.y1 - 6;
    // Tier 0 keeps leaders off the plate's lines and each other; tier 1 lets them cross the plate's
    // lines; tier 2 lets them cross other leaders; tier 3, for a tag that must be shown, lets it
    // lie over a number or a label. With `heads`, tier 4 lets it sit nearer another's hat than its
    // owner's where it has a leader to its owner, and tier 5 anywhere. A tag never lies on another
    // tag or a head.
    let tier = 0;
    const tiers = heads.length > 0 ? 6 : 4;
    let ignoreSoft = false;
    // A new spot must have room to spare, so a head moving a little does not send the tag on again.
    let spare = 0;
    // Each owner's own spot over its hat. Another tag keeps off it where it can, so a tag moved out
    // of its way does not take a third tag's place in turn.
    const homes = (keepHomes ? wants : []).map((want) => {
      const size = want.size ?? TAG_SIZE;
      return {
        key: want.key,
        box: tagBox(want.x, want.y - TAG_LIFT, measure("roman", size, want.name), size),
      };
    });
    let self = -1;
    let home = false;
    const onHome = (x0: number, y0: number, x1: number, y1: number): boolean =>
      homes.some(
        (q) => q.key !== self && x0 < q.box[2] && x1 > q.box[0] && y0 < q.box[3] && y1 > q.box[1],
      );
    const others = new Boxes();
    for (let k = 0; k + 1 < heads.length; k += 2)
      others.add(
        heads[k] as number,
        heads[k + 1] as number,
        heads[k] as number,
        heads[k + 1] as number,
      );
    let own: readonly [number, number] | null = null;
    /** Whether a tag's middle is nearer its owner's hat than any other, its own spot aside. */
    const nearestOwn = (x0: number, y0: number, x1: number, y1: number): boolean => {
      if (!own || home || tier >= 4) return true;
      const mx = (x0 + x1) / 2;
      const my = (y0 + y1) / 2;
      const mine = Math.hypot(own[0] - mx, own[1] - my);
      const a = others.all;
      return !others.some(
        mx - mine,
        my - mine,
        mx + mine,
        my + mine,
        (at) => Math.hypot((a[at] as number) - mx, (a[at + 1] as number) - my) < mine - 0.5,
      );
    };
    /** How far a tag's middle is from its owner's hat against the nearest other hat's: under 1 is its owner's. */
    const blur = (x0: number, y0: number, x1: number, y1: number): number => {
      if (!own) return 0;
      const mx = (x0 + x1) / 2;
      const my = (y0 + y1) / 2;
      const mine = Math.hypot(own[0] - mx, own[1] - my);
      let other = Number.POSITIVE_INFINITY;
      for (let k = 0; k + 1 < heads.length; k += 2) {
        const hx = heads[k] as number;
        const hy = heads[k + 1] as number;
        if (Math.abs(hx - own[0]) < 0.5 && Math.abs(hy - own[1]) < 0.5) continue;
        other = Math.min(other, Math.hypot(hx - mx, hy - my));
      }
      return mine / Math.max(other, 1);
    };
    // While a tag looks for a new spot: it keeps off other figures' heads unless over its own hat,
    // and, with `avoid`, off where a figure moving against its owner will be over that many seconds.
    let searching = false;
    let avoid = 0;
    // Each figure moving against the tag's owner: its box and its velocity against the owner.
    let paths: number[] | null = null;
    const onFlank = (x0: number, y0: number, x1: number, y1: number): boolean => {
      const a = flanks.all;
      return flanks.some(
        x0,
        y0,
        x1,
        y1,
        (at) =>
          flankKeys[at / 4] !== self &&
          x0 < (a[at + 2] as number) &&
          x1 > (a[at] as number) &&
          y0 < (a[at + 3] as number) &&
          y1 > (a[at + 1] as number),
      );
    };
    const onPath = (x0: number, y0: number, x1: number, y1: number): boolean => {
      if (!paths) {
        paths = [];
        const mine = this.going.get(self);
        for (const g of figs) {
          if (g.key === self) continue;
          const vx = g.vx - (mine ? mine[2] : 0);
          const vy = g.vy - (mine ? mine[3] : 0);
          if (Math.hypot(vx, vy) >= STILL) paths.push(...g.box, vx, vy);
        }
      }
      // The ground each sweeps over in the next `avoid` seconds, as the tag sees it.
      for (let k = 0; k + 5 < paths.length; k += 6) {
        const vx = (paths[k + 4] as number) * avoid;
        const vy = (paths[k + 5] as number) * avoid;
        const b0 = paths[k] as number;
        const b1 = paths[k + 1] as number;
        const b2 = paths[k + 2] as number;
        const b3 = paths[k + 3] as number;
        if (
          x0 < Math.max(b2, b2 + vx) &&
          x1 > Math.min(b0, b0 + vx) &&
          y0 < Math.max(b3, b3 + vy) &&
          y1 > Math.min(b1, b1 + vy)
        )
          return true;
      }
      return false;
    };
    const fits = (x0: number, y0: number, x1: number, y1: number): boolean =>
      inFrame(x0, y0, x1, y1) &&
      !boxes.meets(x0 - spare, y0 - spare, x1 + spare, y1 + spare) &&
      (ignoreSoft || tier >= 3 || !softBoxes.meets(x0, y0, x1, y1)) &&
      (home || tier >= 2 || !onHome(x0, y0, x1, y1)) &&
      (!searching || home || tier >= 2 || !onFlank(x0, y0, x1, y1)) &&
      (avoid <= 0 || !onPath(x0, y0, x1, y1)) &&
      nearestOwn(x0, y0, x1, y1);
    const leaderFree = (leader: [number, number, number, number] | null): boolean => {
      if (!leader || tier >= 2) return true;
      const [ax, ay, bx, by] = leader;
      for (let k = tier >= 1 ? lines.length : 0; k < leaders.length; k += 4)
        if (
          crosses(
            ax,
            ay,
            bx,
            by,
            leaders[k] as number,
            leaders[k + 1] as number,
            leaders[k + 2] as number,
            leaders[k + 3] as number,
          )
        )
          return false;
      return !placed.some((b) => throughBox(ax, ay, bx, by, b));
    };
    // Called tags first, then by rank, then those that already hold a spot, so a newcomer moves
    // round them; among newcomers the longest names first, as they are the hardest to fit.
    const order = [...wants].sort(
      (a, b) =>
        Number(b.called ?? false) - Number(a.called ?? false) ||
        (a.rank ?? 0) - (b.rank ?? 0) ||
        (this.held.has(a.key) ? 0 : 1) - (this.held.has(b.key) ? 0 : 1) ||
        b.name.length - a.name.length ||
        a.key - b.key,
    );
    for (const want of order) {
      seen.add(want.key);
      self = want.key;
      own = heads.length > 0 ? [want.x, want.y] : null;
      ignoreSoft = false;
      searching = false;
      avoid = 0;
      paths = null;
      tier = 0;
      const size = want.size ?? TAG_SIZE;
      const w = measure("roman", size, want.name);
      const h = this.held.get(want.key);
      const feet = want.feet ?? null;
      const boxAt = (cx: number, base: number): ReturnType<typeof tagBox> =>
        want.clearance
          ? nameBox({ cx, base, w, size, called: want.called ?? false })
          : tagBox(cx, base, w, size);
      const clearOfGround = (box: ReturnType<typeof tagBox>): boolean =>
        !want.clearance?.meets(...box);
      const spaced = ([left, top, right]: ReturnType<typeof tagBox>): boolean => {
        if (!want.deck) return true;
        const cx = (left + right) / 2;
        const base = top + size * 0.78 + HALO;
        return out.every(
          (tag) =>
            Math.abs(tag.base - base) >= Math.max(size, tag.size) / 2 ||
            Math.abs(tag.cx - cx) - (tag.w + w) / 2 >= DECK_NAME_GAP,
        );
      };
      // A spot is one of SPOTS, the tag centred on it or shifted so one end is over its owner. The
      // two beside the figure are not shifted.
      // With `heads` and the owner's feet, one more spot: just under its feet.
      const spots = want.deck ? DECK_SPOTS : want.clearance ? GROUND_SPOTS : SPOTS;
      const under = !near && own && feet ? spots.length : -1;
      const count = (near ? 3 : under >= 0 ? spots.length + 1 : spots.length) * SHIFTS.length;
      const spotXY = (id: number): [number, number] => {
        const k = Math.floor(id / SHIFTS.length);
        const shift = SHIFTS[id % SHIFTS.length] as number;
        const head = want.deck?.coveredHead;
        if (k === under && feet) {
          // With boots behind furniture, leave room to see the leader alongside the figure.
          const offset = head
            ? (shift || -1) * (w / 2 + feet[2] * 0.32)
            : shift * Math.max(0, w / 2 - 18);
          return [feet[0] - want.x + offset, feet[1] + 4 + HALO + size * 0.78 - want.y + TAG_LIFT];
        }
        if ((k === 1 || k === 2) && feet) {
          const side = k === 1 ? 1 : -1;
          // Near end 6 px from the figure, baseline level with the head: with `heads`, a fifth of
          // the figure under its hat's top, where the face is on the deck's figures.
          const headBase = head ? (head[1] + head[3]) / 2 + size * 0.27 - want.y : feet[2] * 0.2;
          return [
            side * (feet[2] * 0.32 + 6 + w / 2) + (feet[0] - want.x),
            (own ? headBase : feet[1] - feet[2] * 0.66 - want.y) + TAG_LIFT,
          ];
        }
        const [ox, oy] = spots[k] as readonly [number, number];
        return [ox + (k === 1 || k === 2 ? 0 : shift * Math.max(0, w / 2 - 18)), oy];
      };
      const at = (id: number): [number, number, number, number] => {
        const [ox, oy] = spotXY(id);
        return boxAt(want.x + ox, want.y + oy - TAG_LIFT);
      };
      const leaderFor = (cx: number, base: number) =>
        leaderOf(cx, base, size, want.x, want.y, w, feet, want.deck?.coveredHead);
      const leaderAt = (id: number) => {
        const [ox, oy] = spotXY(id);
        return leaderFor(want.x + ox, want.y + oy - TAG_LIFT);
      };
      const ok = (id: number): boolean => {
        const box = at(id);
        if (!fits(...box) || !clearOfGround(box) || !spaced(box)) return false;
        const leader = leaderAt(id);
        // Nearer another's hat, it is tied to its owner by its leader or stands at its feet.
        if (tier === 4 && own && !leader && Math.floor(id / SHIFTS.length) !== under) return false;
        return leaderFree(leader);
      };
      const must = mustShow || want.called === true;
      let target = -1;
      // Lifted off a figure less than TAG_HOLD ago, it keeps the spot it was lifted to while that
      // is free, rather than go back because the spot it left came free.
      const holding = own !== null && h !== undefined && h.spot !== 0 && t - h.lifted < TAG_HOLD;
      // A tag's own spot is 8 px over its owner's hat. It goes back there whenever that is free and
      // the way there is clear, so it is never seen sliding over something to get home; with
      // `figures`, only if no figure is on its way there.
      tier = 0;
      home = true;
      avoid = h !== undefined && h.spot !== 0 ? (LOOK_AHEAD[1] as number) : 0;
      if (!holding && ok(0)) {
        let clear = true;
        if (h && h.spot !== 0)
          for (let k = 1; k < 8 && clear; k++) {
            const box = tagBox(
              want.x + h.ox * (1 - k / 8),
              want.y + h.oy * (1 - k / 8) - TAG_LIFT,
              w,
              size,
            );
            clear = fits(...box) && spaced(box);
          }
        if (clear) target = 0;
      }
      home = false;
      avoid = 0;
      // Otherwise it keeps the spot it holds while only a label passes over it. Holding after a
      // lift, it keeps it too when another owner's spot or a leader comes to cross it.
      let keptAt = -1;
      if (target < 0 && h && h.spot < count) {
        tier = holding ? 2 : 0;
        ignoreSoft = true;
        if (ok(h.spot)) {
          target = h.spot;
          keptAt = tier;
        } else ignoreSoft = false;
      }
      // What each spot costs: worked out once for the tag, and only if it has to look.
      let costs: Float64Array | null = null;
      let unclear: Float64Array | null = null;
      for (tier = 0; tier < (must ? tiers : 3) && target < 0; tier++) {
        if (h && h.spot < count && ok(h.spot)) target = h.spot;
        else {
          // The spot with the shortest leader near where the tag is now, so a move is short; first
          // with room to spare.
          if (!costs) {
            costs = new Float64Array(count);
            const fromX = h ? h.ox : 0;
            const fromY = h ? h.oy : 0;
            for (let id = 0; id < count; id++) {
              const [ox, oy] = spotXY(id);
              const l = leaderAt(id);
              const length = l ? Math.hypot(l[2] - l[0], l[3] - l[1]) : 0;
              const k = Math.floor(id / SHIFTS.length);
              // Beside the figure, right then left, comes before any spot further off. With
              // `heads`, over the hat with one end over it comes before those.
              costs[id] =
                own && k === 0
                  ? -10
                  : feet && (k === 1 || k === 2)
                    ? k - 3
                    : Math.hypot(ox - fromX, oy - fromY) * 0.5 + length + Math.abs(oy) * 0.2;
            }
          }
          // Once it may sit nearer another's hat, the spot that reads most clearly as its owner's.
          if (tier >= 4 && own && !unclear) {
            unclear = new Float64Array(count);
            for (let id = 0; id < count; id++) unclear[id] = blur(...at(id));
          }
          const rank = tier >= 4 && unclear ? unclear : costs;
          // Off where figures moving against its owner are going for as long ahead as it can,
          // then anywhere; each first with room to spare.
          searching = true;
          for (const ahead of figures.length > 0 ? [...LOOK_AHEAD, 0] : [0]) {
            avoid = ahead;
            for (spare = h ? 8 : 0; spare >= 0 && target < 0; spare -= 8) {
              let best = Number.POSITIVE_INFINITY;
              for (let id = 0; id < count; id++) {
                const cost = rank[id] as number;
                if (cost >= best) continue;
                if (ok(id)) {
                  best = cost;
                  target = id;
                }
              }
            }
            if (target >= 0) break;
          }
          searching = false;
          avoid = 0;
          spare = 0;
        }
      }
      tier = keptAt >= 0 ? keptAt : Math.max(0, tier - 1);
      let alpha = h ? h.alpha : mustShow || want.fromColumn ? 1 : 0;
      let spot = target;
      if (spot < 0) {
        if (!mustShow && (!h || alpha <= 1 / 12)) {
          this.held.delete(want.key);
          continue;
        }
        spot = h ? h.spot : 0;
      }
      const [tx, ty] = spotXY(spot);
      // A tag that has faded right out is not seen moving: it goes straight to its free spot. With
      // `heads`, so does one that a figure has come over where it stands, rather than fade while it
      // slides out from under it.
      const previous =
        h && target >= 0 ? tagBox(want.x + h.ox, want.y + h.oy - TAG_LIFT, w, size) : null;
      const crossedPole = previous !== null && poleBoxes?.meets(...previous);
      const covered = crossedPole || (own !== null && previous !== null && hard.meets(...previous));
      const gone = !h || (h.alpha <= 0 && target >= 0) || covered;
      let ox = gone ? tx : h.ox;
      let oy = gone ? ty : h.oy;
      const dx = tx - ox;
      const dy = ty - oy;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.01 && f > 0) {
        // Eased in, and never more than TAG_STEP a sixtieth of a second, however long the step.
        const ease = f === 1 ? 0.28 : 1 - 0.72 ** f;
        const move = Math.min(dist, TAG_STEP * f, Math.max(1.2 * f, dist * ease));
        ox += (dx / dist) * move;
        oy += (dy / dist) * move;
      }
      let cx = want.x + ox;
      let base = want.y + oy - TAG_LIFT;
      let box = boxAt(cx, base);
      let leader = leaderFor(cx, base);
      // A tag that lies over something on its way, or has nowhere free to go, fades until it is clear.
      home = spot === 0;
      let clear =
        target >= 0 && clearOfGround(box) && fits(...box) && spaced(box) && leaderFree(leader);
      const lift = !clear && want.keepVisible && target >= 0 && ok(target);
      if (lift) {
        ox = tx;
        oy = ty;
        cx = want.x + tx;
        base = want.y + ty - TAG_LIFT;
        box = at(target);
        leader = leaderAt(target);
        clear = true;
      }
      // Lifted whole off a figure to somewhere else: it holds there for TAG_HOLD.
      const lifted =
        lift || (covered && h && Math.hypot(tx - h.ox, ty - h.oy) > 0.01) ? t : (h?.lifted ?? -99);
      home = false;
      alpha = clear
        ? crossedPole && must
          ? 1
          : Math.min(1, alpha + (mustShow ? 0.25 : 0.15))
        : Math.max(0, Math.min(alpha - 0.25, 0.45));
      const since = !h || h.spot !== spot ? t : h.since;
      // A tag comes in at the ink its owner's state asks for, and changes ink only gradually after.
      const loud = (want.loud ?? true) || want.called === true ? t : (h?.loud ?? -99);
      const ink = h ? tagInk(h.ink, loud, t, dt) : t - loud <= INK_HOLD ? 1 : TAG_QUIET;
      this.held.set(want.key, { spot, ox, oy, since, alpha, ink, loud, lifted });
      boxes.add(...box);
      placed.push(box);
      if (leader && alpha > 0.45) leaders.push(...leader);
      // The spot it is going to is kept clear for it too.
      if (!lift && dist > 0.01) boxes.add(...at(spot));
      out.push({
        key: want.key,
        name: want.name,
        rgb: want.rgb,
        x: want.x,
        y: want.y,
        cx,
        base,
        w,
        alpha,
        ink,
        size,
        called: want.called ?? false,
        feet,
        deck: want.deck,
      });
    }
    for (const key of [...this.held.keys()]) if (!seen.has(key)) this.held.delete(key);
    return out;
  }
}

/** What a moment asks of the tags: who wants one, what they keep off, and whether all must show. */
export interface TagAsk {
  wants: TagWant[];
  taken: number[];
  must: boolean;
  lines?: number[];
  soft?: number[];
  /** A tag moved off its own spot keeps off the other owners' spots where it can. */
  homes?: boolean;
  /** Only the spot over the hat and the two beside the figure, with no leader. */
  near?: boolean;
  /** The top of every hat, x, y, …: a tag moved off its spot stays nearer its owner's than any. */
  heads?: number[];
  /** Every figure's box by its key, key, x0, y0, x1, y1, …: see TagLayout.step. */
  figures?: number[];
  poles?: number[];
}

/**
 * A tag's size: 20 px at every camera and however many are out, 24 px for a called tag. The one
 * place a tag's size is chosen, for every scene and the live viewer.
 */
export function tagSize(called = false): number {
  return called ? TAG_CALLED : TAG_SIZE;
}

/** Whether tags are quiet when their owners are: only with more than 20 citizens out. */
export const tagsQuiet = (out: number): boolean => out > 20;

/** Name tags as a landing lays them out over time. */
export interface TagTrack {
  /** Lays the tags out for a frame drawn at `t`, before anything asks for them. */
  advance(t: number): void;
  /** The tags as they stand at `t`. */
  get(t: number): PlacedTag[];
}

/**
 * Tags laid out once per sixtieth of a second from the start, and read back by time: a scripted
 * scene's tags are a function of time, whatever order its moments are drawn in.
 */
export class TagTimeline implements TagTrack {
  private readonly frames: PlacedTag[][] = [];
  private readonly layout = new TagLayout();
  private readonly at: (t: number) => TagAsk;
  constructor(at: (t: number) => TagAsk) {
    this.at = at;
  }

  advance(): void {}

  /** The tags as they stand `t` seconds in. */
  get(t: number): PlacedTag[] {
    const want = Math.max(0, Math.floor(t * 60 + 1e-6));
    while (this.frames.length <= want) {
      const s = this.frames.length / 60;
      const { wants, taken, must, lines, soft, homes, near, heads, figures, poles } = this.at(s);
      this.frames.push(
        this.layout.step(s, wants, taken, must, lines, soft, homes, near, heads, figures, poles),
      );
    }
    return this.frames[want] as PlacedTag[];
  }
}

/**
 * Tags for a live landing: laid out once a drawn frame with that frame's wants, each tag carrying
 * its spot forward from the last. Only the newest layout is kept, so asking for another moment
 * gets the tags as they stand now.
 */
export class LiveTags implements TagTrack {
  private readonly layout = new TagLayout();
  private readonly at: (t: number) => TagAsk;
  private placed: PlacedTag[] = [];
  private stepped = Number.NEGATIVE_INFINITY;
  constructor(at: (t: number) => TagAsk) {
    this.at = at;
  }

  advance(t: number): void {
    if (!(t > this.stepped)) return;
    const { wants, taken, must, lines, soft, homes, near, heads, figures, poles } = this.at(t);
    this.placed = this.layout.step(
      t,
      wants,
      taken,
      must,
      lines,
      soft,
      homes,
      near,
      heads,
      figures,
      poles,
    );
    this.stepped = t;
  }

  get(): PlacedTag[] {
    return this.placed;
  }
}

/** How strongly a placed tag is drawn: one held back to under half is not drawn at all. */
export const tagSeen = (tag: PlacedTag): number => clamp((tag.alpha - 0.45) / 0.55);

/**
 * Draws tags: a called tag's ring round its owner's feet, leaders to owners, then each name with
 * its paper halo, ruled under in its owner's colour. The letters and the leader are set at the
 * tag's ink; the halo and the rule at full strength, since the colour ties a tag to its owner.
 * `rings` are boxes, four numbers each, round the monsters' red rings drawn under the tags. A tag
 * over one has its halo laid solid and reaching a ring's weight further, so no red shows in it.
 * On the parked deck, `crew` names use resting ink except during a call. Their leaders stay quiet.
 */
export function drawPlacedTags(
  d: Draw,
  tags: readonly PlacedTag[],
  alpha = 1,
  rings: readonly number[] = [],
  crew?: ReadonlyMap<number, string>,
): void {
  const seen = (tag: PlacedTag): number => tagSeen(tag) * alpha;
  const aboard = (tag: PlacedTag): boolean => crew?.get(tag.key) === tag.name;
  for (const tag of tags) {
    if (!tag.called || seen(tag) <= 0.01) continue;
    if (tag.column && !tag.feet) {
      const ink = d.ink;
      d.ink = tag.rgb;
      d.curve(d.round(tag.x, tag.y, 10, 10, 18), CONTOUR, 7, true, seen(tag));
      d.ink = ink;
      continue;
    }
    if (!tag.feet) continue;
    // A ring at contour weight round the feet, as wide as the citizen is tall.
    const [fx, fy, h] = tag.feet;
    const ink = d.ink;
    d.ink = tag.rgb;
    d.curve(
      d.round(fx, fy, h * 0.5, h * 0.5 * BACK * 0.6, 18).slice(),
      CONTOUR,
      7,
      true,
      seen(tag),
    );
    d.ink = ink;
  }
  tags.forEach((tag, i) => {
    const a = seen(tag) * (aboard(tag) ? TAG_QUIET : tag.ink);
    if (a <= 0.01) return;
    if (tag.column) {
      if (tag.called) {
        const x = tag.cx + Math.sign(tag.x - tag.cx) * (tag.w / 2 + HALO + 2);
        d.line(x, tag.base - tag.size * 0.27, tag.x, tag.y, HAIR, i + 5, a);
      }
      return;
    }
    const leader = leaderOf(
      tag.cx,
      tag.base,
      tag.size,
      tag.x,
      tag.y,
      tag.w,
      tag.feet,
      tag.deck?.coveredHead,
    );
    if (leader) d.line(...leader, HAIR, i + 5, a);
  });
  for (const tag of tags) {
    const a = seen(tag);
    if (a <= 0.01) continue;
    const { cx, base, w, size } = tag;
    const ink = aboard(tag) ? (tag.called ? 1 : TAG_QUIET) : tag.ink;
    // The rule: form weight, or contour weight for a called tag, with a sliver of paper round it.
    const rule = tag.called ? CONTOUR : FORM;
    const top = base + 4;
    d.fill(d.box(cx - w / 2 - 1, top - 1, cx + w / 2 + 1, top + rule + 1), d.ground, a);
    d.fill(d.box(cx - w / 2, top, cx + w / 2, top + rule), tag.rgb, a);
    const [x0, y0, x1, y1] = tagBox(cx, base, w, size);
    let solid = false;
    for (let k = 0; k + 3 < rings.length && !solid; k += 4)
      solid =
        (rings[k] as number) < x1 &&
        (rings[k + 2] as number) > x0 &&
        (rings[k + 1] as number) < y1 &&
        (rings[k + 3] as number) > y0;
    d.text(tag.name, cx, base, {
      size,
      align: 0.5,
      halo: 1 / ink,
      reach: solid ? HALO + FORM : HALO,
      alpha: a * ink,
      solid,
    });
  }
}

/**
 * How far above its feet a citizen's hat reaches, for keeping things off it: a little under
 * the tallest hat, so a tag in its own spot over the hat clears it.
 */
const HAT_CLEAR = 1.42;

/**
 * A citizen's head and hat, for a citizen `size` px tall with its feet at (x, y); `hat` as for
 * figureBox.
 */
export const hatBox = (
  x: number,
  y: number,
  size: number,
  hat = HAT_CLEAR,
): [number, number, number, number] => [
  x - size * 0.24,
  y - size * hat,
  x + size * 0.24,
  y - size * 0.62,
];

/**
 * A citizen's whole figure, hat to feet, with what it holds out. `hat` is how high its hat reaches
 * as a multiple of its height, where that is known (`hatTopOf`), so its own tag can sit over it.
 */
export const figureBox = (
  x: number,
  y: number,
  size: number,
  hat = HAT_CLEAR,
): [number, number, number, number] => [x - size * 0.32, y - size * hat, x + size * 0.32, y];

/** A head's box for a citizen `size` px tall with its feet at (x, y). */
export const headBox = (x: number, y: number, size: number): [number, number, number, number] => [
  x - size * 0.2,
  y - size * 1.02,
  x + size * 0.2,
  y - size * 0.64,
];
