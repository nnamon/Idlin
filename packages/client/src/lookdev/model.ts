// Mockup hack for #543 (not for main): model sheets. A drawing is composed
// once as path data, looked at, and stored: each pose of a kind is a short
// list of closed shapes with a role, in a box 240 units tall with the feet at
// the origin, facing right. Every pose of a kind has the same shapes with the
// same point counts, so two poses can be blended.
//
// It is drawn through the surface the pen uses, with no wobble and no wash
// offset: fills first, then one contour round the whole silhouette, made by
// growing every filled shape by the contour's width in ink before any fill
// is laid. A monster's ring is grown the same way, from the same shapes and
// any bridges its sheet adds across gaps too narrow for a ring.

import { INK, PAPER, type Draw } from "./draw.ts";
import { clamp, len, lerp, mix } from "./geom.ts";

/**
 * What a shape is: `fill` a flat colour inside the contour; `spot` solid ink, not grown;
 * `eye` a spot that turns red on an alert monster; `form` an open line inside the silhouette;
 * `shadow` a hard-edged cast shadow under a place; `bridge` closes a gap for the ring only.
 */
export type Role = "fill" | "spot" | "eye" | "form" | "shadow" | "bridge" | "flat";

export interface Shape {
  readonly name: string;
  readonly role: Role;
  /** A colour slot, resolved by the palette the drawing is given, or a literal 0xrrggbb. */
  readonly slot: string | number;
  /** x, y pairs in sheet units. */
  readonly pts: readonly number[];
  /** A sharp corner at each point marked true; the rest are rounded through. */
  readonly corners: readonly boolean[];
  /** Its own ink outline, for a part that lies over another of the same colour. */
  readonly line?: boolean;
  /** Left out of the silhouette and the ring, as a tool's thin haft is. */
  readonly loose?: boolean;
}

export interface Pose {
  readonly shapes: readonly Shape[];
  /** Where attached parts go: x, y, a turn in radians, and the shape they go after. */
  readonly anchors: Readonly<Record<string, readonly [number, number, number, string]>>;
}

/**
 * A path as written on a sheet: points as "x y" separated by commas; a point ending in "!" is a
 * sharp corner. "c x y r n" is a circle of n points.
 */
export function path(src: string): { pts: number[]; corners: boolean[] } {
  const pts: number[] = [];
  const corners: boolean[] = [];
  for (const raw of src.split(",")) {
    const s = raw.trim();
    if (s === "") continue;
    if (s.startsWith("c ")) {
      const [cx, cy, r, n, ry] = s.slice(2).trim().split(/\s+/).map(Number) as number[];
      const count = n ?? 12;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 - Math.PI / 2;
        pts.push((cx as number) + Math.cos(a) * (r as number), (cy as number) + Math.sin(a) * (ry ?? (r as number)));
        corners.push(false);
      }
      continue;
    }
    const sharp = s.endsWith("!");
    const [x, y] = (sharp ? s.slice(0, -1) : s).trim().split(/\s+/).map(Number) as [number, number];
    pts.push(x, y);
    corners.push(sharp);
  }
  return { pts, corners };
}

/** One shape from its role, slot and path. */
export function shape(
  name: string,
  role: Role,
  slot: string | number,
  src: string,
  more: { line?: boolean; loose?: boolean } = {},
): Shape {
  return { name, role, slot, ...path(src), ...more };
}

/** Moves and turns every shape of `parts` onto an anchor, mirrored if `flip`. */
export function onAnchor(
  parts: readonly Shape[],
  x: number,
  y: number,
  turn: number,
  scale = 1,
  flip = false,
): Shape[] {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return parts.map((p) => {
    const pts: number[] = [];
    for (let i = 0; i < p.pts.length; i += 2) {
      const px = (p.pts[i] as number) * scale * (flip ? -1 : 1);
      const py = (p.pts[i + 1] as number) * scale;
      pts.push(x + px * c - py * s, y + px * s + py * c);
    }
    return { ...p, pts };
  });
}

/** The shapes of a pose with its attachments put in after the shapes their anchors name. */
export function assemble(pose: Pose, attach: Readonly<Record<string, readonly Shape[]>>): Shape[] {
  const out: Shape[] = [];
  const after = new Map<string, Shape[]>();
  for (const [key, parts] of Object.entries(attach)) {
    const a = pose.anchors[key];
    if (!a) continue;
    const placed = onAnchor(parts, a[0], a[1], a[2]);
    after.set(a[3], [...(after.get(a[3]) ?? []), ...placed]);
  }
  for (const s of after.get("") ?? []) out.push(s);
  for (const s of pose.shapes) {
    out.push(s);
    for (const t of after.get(s.name) ?? []) out.push(t);
  }
  return out;
}

/** Two poses of a kind blended: the same shapes, each point on the straight line between them. */
export function blend(a: Pose, b: Pose, t: number): Pose {
  return {
    shapes: a.shapes.map((s, i) => {
      const o = b.shapes[i] as Shape;
      return { ...s, pts: s.pts.map((v, k) => lerp(v, o.pts[k] as number, t)) };
    }),
    anchors: Object.fromEntries(
      Object.entries(a.anchors).map(([k, v]) => {
        const w = b.anchors[k] ?? v;
        return [k, [lerp(v[0], w[0], t), lerp(v[1], w[1], t), lerp(v[2], w[2], t), v[3]] as const];
      }),
    ),
  };
}

/** Throws unless every pose of a kind has the same shapes, in order, with the same point counts. */
export function checkKind(kind: string, poses: Readonly<Record<string, Pose>>): void {
  const list = Object.entries(poses);
  const [firstName, first] = list[0] as [string, Pose];
  for (const [name, p] of list) {
    if (p.shapes.length !== first.shapes.length)
      throw new Error(`${kind}: ${name} has ${p.shapes.length} shapes, ${firstName} ${first.shapes.length}`);
    p.shapes.forEach((s, i) => {
      const o = first.shapes[i] as Shape;
      if (s.name !== o.name || s.pts.length !== o.pts.length)
        throw new Error(`${kind}: ${name}.${s.name} (${s.pts.length / 2}) against ${firstName}.${o.name} (${o.pts.length / 2})`);
    });
  }
}

// ---------------------------------------------------------------- drawing

export interface Look {
  /** Colour slots to colours. */
  readonly palette: Readonly<Record<string, number>>;
  /** Everything in solid ink: the silhouette test. */
  readonly black?: boolean;
  /**
   * A monster's ink by how awake it is, 0 at rest to 2 awake (docs/art.md, section 6): its line
   * at 45% at rest, its fills at half, no black; red eyes once alert; the ring when awake.
   */
  readonly wake?: number;
  /** Draw the ring, as strong as this. */
  readonly ring?: number;
  /** The paper under the drawing. */
  readonly ground?: number;
  /** How strong the ink is, 0 to 1, where no wake says: less for trees that sit back with the ground. */
  readonly line?: number;
}

export const RED = 0xe0142d;

/** The contour by how tall the drawing stands on screen: 2 px under 60, 3 px from 100. */
export const contourFor = (px: number): number => lerp(2, 3, clamp((px - 60) / 40));

const screen: number[] = [];
const band: number[] = [];
const disc: number[] = [];

/** One shape to screen points, rounded through all but its corners, about every 2 px. */
function toScreen(d: Draw, s: Shape, x: number, y: number, k: number, face: number, closed: boolean): number {
  const n = s.pts.length / 2;
  const P = (i: number): [number, number] => {
    const j = closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i));
    const px = x + face * (s.pts[j * 2] as number) * k;
    const py = y + (s.pts[j * 2 + 1] as number) * k;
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
          0.5 * (2 * a1 + (a2 - a0) * t + (2 * a0 - 5 * a1 + 4 * a2 - a3) * t2 + (3 * a1 - a0 - 3 * a2 + a3) * t3);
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

function dot(d: Draw, x: number, y: number, r: number, rgb: number, alpha: number): void {
  const k = r < 3 ? 10 : 16;
  for (let i = 0; i < k; i++) {
    const a = (i / k) * Math.PI * 2;
    disc[i * 2] = x + Math.cos(a) * r;
    disc[i * 2 + 1] = y + Math.sin(a) * r;
  }
  d.surface.poly(disc, k, rgb, alpha);
}

/** The screen polygon in `screen`, filled and grown all round by `w` px. */
function grown(d: Draw, n: number, w: number, rgb: number, alpha: number): void {
  d.surface.poly(screen, n, rgb, alpha);
  if (w <= 0) return;
  let o = 0;
  for (let q = 0; q <= n; q++) {
    const i = q % n;
    const h = (i + n - 1) % n;
    const j = (i + 1) % n;
    const x = screen[i * 2] as number;
    const y = screen[i * 2 + 1] as number;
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
    const m = w * Math.min(1.6, 1 / Math.max(cos, 0.4));
    band[o++] = x + nx * m;
    band[o++] = y + ny * m;
    band[o++] = x - nx * m;
    band[o++] = y - ny * m;
    if (cos < 0.62 && q < n) dot(d, x, y, w, rgb, alpha);
  }
  d.surface.strip(band, n + 1, rgb, alpha);
}

/** An open line along the screen points in `screen`, `w` px wide with round ends. */
function stroke(d: Draw, n: number, w: number, rgb: number, alpha: number): void {
  if (n < 2) return;
  let o = 0;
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
    band[o++] = x - ty * (w / 2);
    band[o++] = y + tx * (w / 2);
    band[o++] = x + ty * (w / 2);
    band[o++] = y - tx * (w / 2);
  }
  d.surface.strip(band, n, rgb, alpha);
  dot(d, screen[0] as number, screen[1] as number, w / 2, rgb, alpha);
  dot(d, screen[n * 2 - 2] as number, screen[n * 2 - 1] as number, w / 2, rgb, alpha);
}

export interface Placed {
  readonly shapes: readonly Shape[];
  /** The feet on screen, in the drawing's local units under the current transform. */
  readonly x: number;
  readonly y: number;
  /** Local units to a sheet unit. */
  readonly k: number;
  readonly face: number;
}

/**
 * Draws one or more bodies as one drawing: the ring round all of them, one contour round all of
 * them, then each body's shapes in order. `px` is how tall the drawing's box stands on screen,
 * which sets the contour's width.
 */
export function drawPlaced(d: Draw, bodies: readonly Placed[], look: Look, px: number): void {
  const ground = look.ground ?? d.ground;
  const alpha = d.strength;
  const wake = clamp(look.wake ?? 2, 0, 2);
  const line = look.line ?? (wake <= 1 ? lerp(0.45, 0.7, wake) : lerp(0.7, 1, wake - 1));
  const wash = wake <= 1 ? lerp(0.5, 1, wake) : 1;
  const black = clamp((wake - 1.15) / 0.6);
  const ink = look.black ? INK : mix(ground, INK, line);
  const spotInk = look.black ? INK : mix(ink, INK, black);
  const C = contourFor(px);
  const F = Math.max(2, C * 0.75);
  const colour = (slot: string | number): number => {
    if (look.black) return INK;
    const c = typeof slot === "number" ? slot : (look.palette[slot] ?? 0xff00ff);
    return mix(ground, c, wash);
  };

  // Hard-edged shadows, under everything.
  if (!look.black)
    for (const b of bodies)
      for (const s of b.shapes) {
        if (s.role !== "shadow") continue;
        const n = toScreen(d, s, b.x, b.y, b.k, b.face, true);
        d.surface.poly(screen, n, colour(s.slot), alpha * 0.22);
      }

  // The ring: every body's silhouette grown in red, then in paper, before the body.
  const ring = look.black ? 0 : (look.ring ?? 0);
  if (ring > 0) {
    const R = 2;
    const gap = 1;
    for (const pass of [0, 1])
      for (const b of bodies)
        for (const s of b.shapes) {
          if (s.loose || s.role === "form" || s.role === "shadow" || s.role === "flat") continue;
          const n = toScreen(d, s, b.x, b.y, b.k, b.face, true);
          const base = s.role === "fill" || s.role === "bridge" ? C : 0;
          grown(d, n, base + gap + (pass === 0 ? R : 0), pass === 0 ? mix(ground, RED, ring) : ground, alpha);
        }
  }

  // One contour round everything.
  for (const b of bodies)
    for (const s of b.shapes) {
      if (s.role !== "fill" || s.loose) continue;
      const n = toScreen(d, s, b.x, b.y, b.k, b.face, true);
      grown(d, n, C, ink, alpha);
    }

  // The shapes, in order.
  for (const b of bodies)
    for (const s of b.shapes) {
      if (s.role === "shadow" || s.role === "bridge") continue;
      if (s.role === "form") {
        const n = toScreen(d, s, b.x, b.y, b.k, b.face, false);
        stroke(d, n, F, ink, alpha);
        continue;
      }
      const n = toScreen(d, s, b.x, b.y, b.k, b.face, true);
      if (s.role === "spot") {
        d.surface.poly(screen, n, spotInk, alpha);
        continue;
      }
      if (s.role === "flat") {
        d.surface.poly(screen, n, colour(s.slot), alpha);
        continue;
      }
      if (s.role === "eye") {
        const red = !look.black && typeof s.slot === "string" && s.slot === "eye" && wake >= 0.6;
        d.surface.poly(screen, n, red ? RED : look.black ? INK : spotInk, alpha);
        continue;
      }
      if (s.line || s.loose) grown(d, n, s.loose ? C : F, ink, alpha);
      d.surface.poly(screen, n, colour(s.slot), alpha);
    }
}

/** One body: `px` tall on screen for the whole box of `box` sheet units, feet at (x, y). */
export function drawShapes(
  d: Draw,
  shapes: readonly Shape[],
  x: number,
  y: number,
  px: number,
  box: number,
  face: number,
  look: Look,
): void {
  const k = px / box / (d.zoom || 1);
  drawPlaced(d, [{ shapes, x, y, k, face }], look, px);
}

export const SHEET_PAPER = PAPER;
