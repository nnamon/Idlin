// Model sheets: bodies that are composed once, looked at and stored, rather
// than computed from pose numbers (#543, #550). A drawing is a short list of
// closed shapes in path data, feet at the origin and facing right, in sheet
// units: a unit is a pixel when the sheet is drawn at its full 240 px. Each
// shape has a role. Every pose of a kind has the same shapes with the same
// point counts, so an in-between can be made from two of them offline
// (inbetween.ts), corrected and stored like any other drawing.
//
// Drawings go through the surface the pen uses, so both renderers draw them
// and no image is loaded. Under 60 px on screen a drawing is fills first,
// then one contour 2 px wide round the whole silhouette, made by growing
// every filled shape in ink before any fill is laid; nothing wobbles and no
// wash sits off its line. From 100 px the contour is 3 px and laid with the
// pen's pressure and wander, seeded by who is drawn and the pose's name, so
// a body holding a pose is drawn the same way every frame. Between the two
// sizes the width, the pressure and the wander go by the straight line.

import { type Draw, INK } from "./draw.ts";
import { area2, clamp, hash, len, lerp, mix, noise1, smooth } from "./geom.ts";

/**
 * What a shape is: `fill` a flat colour inside the contour; `spot` solid ink, not grown; `eye` a
 * spot that turns red on an alert monster; `form` an open line inside the silhouette; `shadow` a
 * hard-edged shadow on the ground; `bridge` closes a gap for a monster's ring and is not drawn.
 */
export type Role = "fill" | "spot" | "eye" | "form" | "shadow" | "bridge";

export interface Shape {
  readonly name: string;
  readonly role: Role;
  /** The colour slot, filled from the palette the drawing is given. */
  readonly slot: string;
  /** x, y pairs in sheet units. */
  readonly pts: readonly number[];
  /** A sharp corner at each point marked true; the curve is rounded through the rest. */
  readonly corners: readonly boolean[];
  /** Its own ink line, for a part that lies over another of its colour. */
  readonly line?: boolean;
  /** Drawn only in this facing, as a shade that has to stay on the lower right. */
  readonly face?: 1 | -1;
}

/** Where an attached part goes: a point, a turn in radians, and the shape it is drawn after. */
export interface Anchor {
  readonly x: number;
  readonly y: number;
  readonly turn: number;
  readonly after: string;
  /** Which of the part's own drawings to use, as a bow's string drawn back. */
  readonly drawing?: string;
}

export interface Pose {
  readonly shapes: readonly Shape[];
  readonly anchors: Readonly<Record<string, Anchor>>;
}

/** Below this many pixels tall a drawing is flat: no pressure, no wander, a 2 px contour. */
export const SMALL = 60;
/** From this many pixels tall the pen's pressure and wander are whole and the contour is 3 px. */
export const LARGE = 100;
/** A form line's width, the floor for anything on a small body. */
export const FORM_LINE = 2;

/** How much of the pen's roughness a drawing this many pixels tall gets, 0 to 1. */
export const roughFor = (px: number): number => clamp((px - SMALL) / (LARGE - SMALL));
/** The contour's width for a drawing this many pixels tall. */
export const contourFor = (px: number): number => lerp(2, 3, roughFor(px));

/**
 * A path as written on a sheet: points as "x y" separated by commas, and a point ending in "!"
 * is a sharp corner. "c x y r n [ry]" is an ellipse of n points starting at its top.
 */
export function path(src: string): { pts: number[]; corners: boolean[] } {
  const pts: number[] = [];
  const corners: boolean[] = [];
  for (const raw of src.split(",")) {
    const s = raw.trim();
    if (s === "") continue;
    if (s.startsWith("c ")) {
      const [cx = 0, cy = 0, r = 0, n = 12, ry = r] = s.slice(2).trim().split(/\s+/).map(Number);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        pts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * ry);
        corners.push(false);
      }
      continue;
    }
    const sharp = s.endsWith("!");
    const [x = 0, y = 0] = (sharp ? s.slice(0, -1) : s).trim().split(/\s+/).map(Number);
    pts.push(x, y);
    corners.push(sharp);
  }
  return { pts, corners };
}

/** One shape from its role, slot and path. */
export function shape(
  name: string,
  role: Role,
  slot: string,
  src: string,
  more: { line?: boolean; face?: 1 | -1 } = {},
): Shape {
  return { name, role, slot, ...path(src), ...more };
}

/** Moves and turns every shape of `parts` onto an anchor. */
export function onAnchor(parts: readonly Shape[], a: Anchor): Shape[] {
  const c = Math.cos(a.turn);
  const s = Math.sin(a.turn);
  return parts.map((p) => {
    const pts: number[] = [];
    for (let i = 0; i < p.pts.length; i += 2) {
      const px = p.pts[i] as number;
      const py = p.pts[i + 1] as number;
      pts.push(a.x + px * c - py * s, a.y + px * s + py * c);
    }
    return { ...p, pts };
  });
}

/**
 * The shapes of a pose with parts put on its anchors, each part after the shape its anchor names
 * (or before everything when that is ""). `parts` maps an anchor's name to the part's shapes.
 */
export function assemble(
  pose: Pose,
  parts: Readonly<Record<string, readonly Shape[] | undefined>>,
  anchors: Readonly<Record<string, Anchor | undefined>> = pose.anchors,
): Shape[] {
  const after = new Map<string, Shape[]>();
  for (const [key, list] of Object.entries(parts)) {
    const a = anchors[key];
    if (!a || !list) continue;
    after.set(a.after, [...(after.get(a.after) ?? []), ...onAnchor(list, a)]);
  }
  const out: Shape[] = [...(after.get("") ?? [])];
  for (const s of pose.shapes) {
    out.push(s);
    for (const t of after.get(s.name) ?? []) out.push(t);
  }
  return out;
}

/** Throws unless every pose of a kind has the same shapes, in order, with the same point counts. */
export function checkKind(kind: string, poses: Readonly<Record<string, Pose>>): void {
  const list = Object.entries(poses);
  const head = list[0];
  if (!head) return;
  const [firstName, first] = head;
  for (const [name, p] of list) {
    if (p.shapes.length !== first.shapes.length)
      throw new Error(
        `${kind}: ${name} has ${p.shapes.length} shapes, ${firstName} has ${first.shapes.length}`,
      );
    p.shapes.forEach((s, i) => {
      const o = first.shapes[i] as Shape;
      if (s.name !== o.name || s.role !== o.role || s.pts.length !== o.pts.length)
        throw new Error(
          `${kind}: ${name}.${s.name} (${s.role}, ${s.pts.length / 2} points) against ${firstName}.${o.name} (${o.role}, ${o.pts.length / 2})`,
        );
    });
    for (const k of Object.keys(first.anchors))
      if (!p.anchors[k]) throw new Error(`${kind}: ${name} has no ${k} anchor`);
  }
}

/** The seed a body's pen is laid with, from who it is and the pose's name. */
export function seedOf(id: number, pose: string): number {
  let h = 0;
  for (let i = 0; i < pose.length; i++) h = Math.imul(h ^ pose.charCodeAt(i), 0x01000193);
  return Math.floor(hash(id, h | 0, 551) * 1e6);
}

// ---------------------------------------------------------------- drawing

export interface Look {
  /** Colour slots to colours. */
  readonly palette: Readonly<Record<string, number>>;
  /** Everything in solid ink: the silhouette test. */
  readonly black?: boolean;
  /**
   * A monster's ink by how awake it is, 0 at rest to 2 awake: its line at 45% and its fills at
   * half at rest, no spot black until it is awake, red eyes once alert. Citizens leave it out.
   */
  readonly wake?: number;
  /** A monster's ring, this strong: 2 px of red outside 1 px of paper, round the silhouette. */
  readonly ring?: number;
  /** The ink's strength where no wake sets it: under 1 for things that sit back with the ground. */
  readonly line?: number;
}

/** How strong a shadow on the ground is laid (docs/art.md, 4). */
export const SHADOW = 0.24;

/** The red that rings a monster that has seen a citizen, and nothing else (docs/art.md, 3). */
export const RED = 0xe0142d;
/** The ring's red band and the paper inside it, in px. */
const RING = 2;
const RING_GAP = 1;

export interface Body {
  readonly shapes: readonly Shape[];
  /** The feet, in the drawing's local units under the current transform. */
  readonly x: number;
  readonly y: number;
  /** Local units to a sheet unit. */
  readonly k: number;
  readonly face: 1 | -1;
  /** The pen's seed (seedOf), used from SMALL px up. */
  readonly seed: number;
}

const screen: number[] = [];
const band: number[] = [];
const disc: number[] = [];

/**
 * One shape to screen points in `screen`, rounded through all but its corners, a point about
 * every 2 px. Returns how many points.
 */
function toScreen(d: Draw, s: Shape, b: Body, closed: boolean): number {
  const n = s.pts.length / 2;
  const P = (i: number): [number, number] => {
    const j = closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i));
    const px = b.x + b.face * (s.pts[j * 2] as number) * b.k;
    const py = b.y + (s.pts[j * 2 + 1] as number) * b.k;
    return [d.sx(px, py), d.sy(px, py)];
  };
  const corner = (i: number): boolean => {
    if (!closed && (i <= 0 || i >= n - 1)) return true;
    return s.corners[(i + n) % n] === true;
  };
  let o = 0;
  const spans = closed ? n : n - 1;
  for (let i = 0; i < spans; i++) {
    const p1 = P(i);
    const p2 = P(i + 1);
    const p0 = corner(i) ? p1 : P(i - 1);
    const p3 = corner(i + 1) ? p2 : P(i + 2);
    const parts = Math.max(1, Math.ceil(len(p2[0] - p1[0], p2[1] - p1[1]) / 2));
    for (let q = 0; q < parts; q++) {
      const t = q / parts;
      const t2 = t * t;
      const t3 = t2 * t;
      for (let c = 0; c < 2; c++) {
        const a0 = p0[c] as number;
        const a1 = p1[c] as number;
        const a2 = p2[c] as number;
        const a3 = p3[c] as number;
        screen[o++] =
          0.5 *
          (2 * a1 +
            (a2 - a0) * t +
            (2 * a0 - 5 * a1 + 4 * a2 - a3) * t2 +
            (3 * a1 - a0 - 3 * a2 + a3) * t3);
      }
    }
  }
  if (!closed) {
    const e = P(n - 1);
    screen[o++] = e[0];
    screen[o++] = e[1];
  }
  return o / 2;
}

/** A shape's outline on screen, as it is drawn: the points the fill is laid on. */
export function outline(d: Draw, s: Shape, b: Body, closed = true): number[] {
  return screen.slice(0, toScreen(d, s, b, closed) * 2);
}

function dot(d: Draw, x: number, y: number, r: number, rgb: number, alpha: number): void {
  const k = r < 3 ? 10 : 16;
  for (let i = 0; i < k; i++) {
    const a = (i / k) * Math.PI * 2;
    disc[i * 2] = x + Math.cos(a) * r;
    disc[i * 2 + 1] = y + Math.sin(a) * r;
  }
  d.surface.poly(disc, k, rgb, alpha);
}

/**
 * The polygon in `screen` grown all round in ink: a band `w` px out from its edge (and as far
 * in, where the fill laid after covers it). With `rough` over 0 the band is laid as the pen lays
 * a stroke: entering thin at one point, swelling to its width, leaving in a flick at the same
 * point, its width and its edge wandering by noise seeded with `seed`.
 */
function grow(
  d: Draw,
  n: number,
  w: number,
  rough: number,
  seed: number,
  rgb: number,
  alpha: number,
): void {
  if (n < 3 || w <= 0) return;
  // Outward is to the left of the way the points run when they run anticlockwise on screen.
  const out = area2(screen, n) >= 0 ? -1 : 1;
  let perimeter = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    perimeter += len(
      (screen[j * 2] as number) - (screen[i * 2] as number),
      (screen[j * 2 + 1] as number) - (screen[i * 2 + 1] as number),
    );
  }
  const start = rough > 0 ? Math.floor(hash(seed, 0, 553) * n) : 0;
  const enter = Math.min(0.2, 16 / Math.max(perimeter, 1));
  const leave = Math.min(0.3, 22 / Math.max(perimeter, 1));
  const wander = Math.min(0.6 * w, 1.6) * rough;
  const swell = w * 4 + 9;
  const drift = w * 6 + 14;
  let run = 0;
  let o = 0;
  for (let q = 0; q <= n; q++) {
    const i = (start + q) % n;
    const h = (i + n - 1) % n;
    const j = (i + 1) % n;
    const x = screen[i * 2] as number;
    const y = screen[i * 2 + 1] as number;
    if (q > 0) {
      const p = (start + q - 1) % n;
      run += len(x - (screen[p * 2] as number), y - (screen[p * 2 + 1] as number));
    }
    let ax = x - (screen[h * 2] as number);
    let ay = y - (screen[h * 2 + 1] as number);
    let bx = (screen[j * 2] as number) - x;
    let by = (screen[j * 2 + 1] as number) - y;
    const al = len(ax, ay) || 1;
    const bl = len(bx, by) || 1;
    ax /= al;
    ay /= al;
    bx /= bl;
    by /= bl;
    let nx = -(ay + by);
    let ny = ax + bx;
    const nl = len(nx, ny);
    const cos = nl / 2;
    if (nl < 1e-6) {
      nx = -ay;
      ny = ax;
    } else {
      nx /= nl;
      ny /= nl;
    }
    nx *= out;
    ny *= out;
    const miter = Math.min(1.6, 1 / Math.max(cos, 0.4));
    let width = w;
    let edge = 0;
    if (rough > 0) {
      const u = run / perimeter;
      const press = (0.4 + 0.6 * smooth(0, enter, u)) * (0.16 + 0.84 * smooth(1, 1 - leave, u));
      width = w * lerp(1, press * (1 + 0.16 * noise1(run / swell, seed + 7)), rough);
      edge = wander * noise1(run / drift, seed);
    }
    const reach = (width + edge) * miter;
    band[o++] = x + nx * reach;
    band[o++] = y + ny * reach;
    band[o++] = x - nx * w * miter;
    band[o++] = y - ny * w * miter;
    if (cos < 0.62 && q < n) dot(d, x, y, Math.max(0.5, width + edge), rgb, alpha);
  }
  d.surface.strip(band, n + 1, rgb, alpha);
}

/** An open line along the points in `screen`, `w` px wide with round ends, pressed if `rough`. */
function stroke(
  d: Draw,
  n: number,
  w: number,
  rough: number,
  seed: number,
  rgb: number,
  alpha: number,
): void {
  if (n < 2) return;
  let length = 0;
  for (let i = 1; i < n; i++)
    length += len(
      (screen[i * 2] as number) - (screen[i * 2 - 2] as number),
      (screen[i * 2 + 1] as number) - (screen[i * 2 - 1] as number),
    );
  const enter = Math.min(0.2, 16 / Math.max(length, 1));
  const leave = Math.min(0.3, 22 / Math.max(length, 1));
  let run = 0;
  let o = 0;
  let first = w;
  let last = w;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    let tx = (screen[b * 2] as number) - (screen[a * 2] as number);
    let ty = (screen[b * 2 + 1] as number) - (screen[a * 2 + 1] as number);
    const tl = len(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    const x = screen[i * 2] as number;
    const y = screen[i * 2 + 1] as number;
    if (i > 0) run += len(x - (screen[i * 2 - 2] as number), y - (screen[i * 2 - 1] as number));
    let width = w;
    let off = 0;
    if (rough > 0) {
      const u = run / (length || 1);
      const press = (0.4 + 0.6 * smooth(0, enter, u)) * (0.16 + 0.84 * smooth(1, 1 - leave, u));
      width = w * lerp(1, press, rough);
      off = Math.min(0.6 * w, 1.6) * rough * noise1(run / (w * 6 + 14), seed);
    }
    if (i === 0) first = width;
    last = width;
    const cx = x - ty * off;
    const cy = y + tx * off;
    band[o++] = cx - ty * (width / 2);
    band[o++] = cy + tx * (width / 2);
    band[o++] = cx + ty * (width / 2);
    band[o++] = cy - tx * (width / 2);
  }
  d.surface.strip(band, n, rgb, alpha);
  if (rough < 1) {
    dot(d, screen[0] as number, screen[1] as number, first / 2, rgb, alpha);
    dot(d, screen[n * 2 - 2] as number, screen[n * 2 - 1] as number, last / 2, rgb, alpha);
  }
}

/**
 * Draws one or more bodies as one drawing: the ring round all of them, one contour round all of
 * them, then each body's shapes in order. `px` is how tall the drawing stands on screen by its
 * kind's measure (a citizen's feet to the top of its head), which sets the contour and how much
 * of the pen's roughness it gets.
 */
export function drawBodies(d: Draw, bodies: readonly Body[], look: Look, px: number): void {
  const ground = d.ground;
  const alpha = d.strength;
  const wake = clamp(look.wake ?? 2, 0, 2);
  const line = look.line ?? (wake <= 1 ? lerp(0.45, 0.7, wake) : lerp(0.7, 1, wake - 1));
  const wash = wake <= 1 ? lerp(0.5, 1, wake) : 1;
  const ink = look.black ? INK : mix(ground, INK, line);
  const spotInk = look.black ? INK : mix(ink, INK, clamp((wake - 1.15) / 0.6));
  const rough = roughFor(px);
  const C = contourFor(px);
  const colour = (slot: string): number =>
    look.black ? INK : mix(ground, look.palette[slot] ?? INK, wash);
  const shown = (s: Shape, b: Body): boolean => s.face === undefined || s.face === b.face;

  // Hard-edged shadows on the ground, under everything.
  if (!look.black)
    for (const b of bodies)
      for (const s of b.shapes) {
        if (s.role !== "shadow" || !shown(s, b)) continue;
        const n = toScreen(d, s, b, true);
        d.surface.poly(screen, n, colour(s.slot), alpha * SHADOW);
      }

  // The ring: every body's silhouette grown in red, then in paper, before the body.
  const ring = look.black ? 0 : (look.ring ?? 0);
  if (ring > 0)
    for (const pass of [0, 1])
      for (const b of bodies)
        for (const s of b.shapes) {
          if (s.role === "form" || s.role === "shadow" || !shown(s, b)) continue;
          const n = toScreen(d, s, b, true);
          const base = s.role === "fill" || s.role === "bridge" ? C : 0;
          const reach = base + RING_GAP + (pass === 0 ? RING : 0);
          d.surface.poly(screen, n, pass === 0 ? mix(ground, RED, ring) : ground, alpha);
          grow(d, n, reach, 0, 0, pass === 0 ? mix(ground, RED, ring) : ground, alpha);
        }

  // One contour round everything.
  for (const b of bodies)
    b.shapes.forEach((s, i) => {
      if (s.role !== "fill" || !shown(s, b)) return;
      const n = toScreen(d, s, b, true);
      d.surface.poly(screen, n, ink, alpha);
      grow(d, n, C, rough, b.seed + i * 101, ink, alpha);
    });

  // The shapes, in order.
  for (const b of bodies)
    b.shapes.forEach((s, i) => {
      if (s.role === "shadow" || s.role === "bridge" || !shown(s, b)) return;
      const seed = b.seed + i * 101 + 50;
      if (s.role === "form") {
        const n = toScreen(d, s, b, false);
        stroke(d, n, FORM_LINE, rough, seed, ink, alpha);
        return;
      }
      const n = toScreen(d, s, b, true);
      if (s.role === "spot") {
        d.surface.poly(screen, n, spotInk, alpha);
        return;
      }
      if (s.role === "eye") {
        const red = !look.black && s.slot === "eye" && wake >= 0.6;
        d.surface.poly(screen, n, red ? RED : spotInk, alpha);
        return;
      }
      if (s.line) {
        d.surface.poly(screen, n, ink, alpha);
        grow(d, n, FORM_LINE, rough, seed, ink, alpha);
      }
      d.surface.poly(screen, n, colour(s.slot), alpha);
    });
}

/**
 * One body, feet at (x, y) in local units, `px` tall on screen for `tall` sheet units, facing
 * right for 1 and left for -1.
 */
export function drawPose(
  d: Draw,
  shapes: readonly Shape[],
  x: number,
  y: number,
  px: number,
  tall: number,
  face: 1 | -1,
  seed: number,
  look: Look,
): void {
  const k = px / tall / (d.zoom || 1);
  drawBodies(d, [{ shapes, x, y, k, face, seed }], look, px);
}
