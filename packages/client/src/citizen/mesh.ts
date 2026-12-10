// Small solids and cloth sheets for the citizen, the cabinet projection of
// direction C, and the flat three-value shading under one light at the
// screen's upper left. A part comes out as flat polygons and the ink edges
// round what shows of it.

import type { Tones } from "./look.ts";
import {
  add,
  type Basis,
  cross,
  dot,
  len,
  mul,
  norm,
  rad,
  sub,
  type V,
  at as within,
} from "./vec.ts";

/** North runs up and to the right at 69°, at half depth (the round-3 scratch page, #750). */
export const NORTH = rad(69);
export const SHEAR = Math.cos(NORTH) / 2;
export const DEPTH = Math.sin(NORTH) / 2;

/** Screen position of a world point, y down, in the same units. */
export const project = (p: V): [number, number] => [p[0] + SHEAR * p[1], -(p[2] + DEPTH * p[1])];
/** Distance into the screen: larger is farther. */
export const depthOf = (p: V): number => -SHEAR * p[0] + p[1] - DEPTH * p[2];
/** Toward the viewer. */
export const VIEW: V = norm([SHEAR, -1, DEPTH]);
/** Toward the light: the screen's upper left, a little toward the viewer. */
export const LIGHT: V = norm([-0.62, -0.42, 0.66]);

export interface Mesh {
  readonly verts: V[];
  readonly faces: number[][];
  /** A point on the inside of each face, so its normal can be turned outward. */
  readonly refs: V[];
  /** A tone for each face that faces the viewer, in place of the one the light gives it. */
  readonly tones?: (0 | 1 | 2)[];
}

const empty = (): Mesh => ({ verts: [], faces: [], refs: [] });

function merge(into: Mesh, m: Mesh): Mesh {
  const base = into.verts.length;
  into.verts.push(...m.verts);
  for (const f of m.faces) into.faces.push(f.map((i) => i + base));
  into.refs.push(...m.refs);
  return into;
}

/** A level of a loft: height, the two radii, and an offset of its middle. */
export type Level = readonly [z: number, rx: number, ry: number, cx?: number, cy?: number];

/**
 * Rings stacked up the basis's z axis and joined, closed at both ends. `round` is the rings'
 * superellipse exponent: 2 is an ellipse, higher is squarer.
 */
export function loft(b: Basis, levels: readonly Level[], n = 14, round = 2): Mesh {
  const m = empty();
  const e = 2 / round;
  for (const [z, rx, ry, cx = 0, cy = 0] of levels) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const x = Math.sign(c) * Math.abs(c) ** e * rx + cx;
      const y = Math.sign(s) * Math.abs(s) ** e * ry + cy;
      m.verts.push(within(b, [x, y, z]));
    }
  }
  const mid = mul(
    m.verts.reduce((acc, v) => add(acc, v), [0, 0, 0] as V),
    1 / m.verts.length,
  );
  for (let l = 0; l + 1 < levels.length; l++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      m.faces.push([l * n + i, l * n + j, (l + 1) * n + j, (l + 1) * n + i]);
      m.refs.push(mid);
    }
  }
  m.faces.push(Array.from({ length: n }, (_, i) => i));
  m.refs.push(mid);
  const top = (levels.length - 1) * n;
  m.faces.push(Array.from({ length: n }, (_, i) => top + i));
  m.refs.push(mid);
  return m;
}

/** A basis at `a` whose z axis runs toward `b`. */
export function along(a: V, b: V, hint: V = [0, 0, 1]): Basis {
  const z = norm(sub(b, a));
  let x = cross(hint, z);
  if (len(x) < 1e-3) x = cross([1, 0, 0], z);
  x = norm(x);
  return { o: a, x, y: cross(z, x), z };
}

/** A tapered limb part from `a` to `b` with rounded ends. */
export function segment(a: V, b: V, ra: number, rb: number, n = 12): Mesh {
  const l = len(sub(b, a));
  return loft(
    along(a, b),
    [
      [-ra * 0.8, ra * 0.6, ra * 0.6],
      [-ra * 0.42, ra * 0.91, ra * 0.91],
      [0, ra, ra],
      [l, rb, rb],
      [l + rb * 0.42, rb * 0.91, rb * 0.91],
      [l + rb * 0.8, rb * 0.6, rb * 0.6],
    ],
    n,
  );
}

/** An ellipsoid, or the part of one between two heights given as fractions of rz (-1 to 1). */
export function ellipsoid(
  b: Basis,
  rx: number,
  ry: number,
  rz: number,
  from = -1,
  to = 1,
  rings = 6,
  n = 14,
): Mesh {
  const levels: Level[] = [];
  const lo = Math.asin(Math.max(-1, Math.min(1, from)));
  const hi = Math.asin(Math.max(-1, Math.min(1, to)));
  for (let i = 0; i <= rings; i++) {
    const t = lo + ((hi - lo) * i) / rings;
    const k = Math.max(Math.cos(t), 0.08);
    levels.push([Math.sin(t) * rz, rx * k, ry * k]);
  }
  return loft(b, levels, n);
}

/** A tube along a path, `r` thick at each point; closed paths join their ends. */
export function tube(path: readonly V[], r: readonly number[], closed = false, n = 7): Mesh {
  const m = empty();
  const count = path.length;
  for (let i = 0; i < count; i++) {
    const prev = path[closed ? (i - 1 + count) % count : Math.max(0, i - 1)] as V;
    const next = path[closed ? (i + 1) % count : Math.min(count - 1, i + 1)] as V;
    const frame = along(prev, next);
    const p = path[i] as V;
    const ri = r[i] ?? (r[0] as number);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      m.verts.push(add(p, add(mul(frame.x, Math.cos(a) * ri), mul(frame.y, Math.sin(a) * ri))));
    }
  }
  const segs = closed ? count : count - 1;
  for (let i = 0; i < segs; i++) {
    const i2 = (i + 1) % count;
    const ref = mul(add(path[i] as V, path[i2] as V), 0.5);
    for (let k = 0; k < n; k++) {
      const k2 = (k + 1) % n;
      m.faces.push([i * n + k, i * n + k2, i2 * n + k2, i2 * n + k]);
      m.refs.push(ref);
    }
  }
  if (!closed) {
    m.faces.push(Array.from({ length: n }, (_, k) => k));
    m.refs.push(path[1] ?? (path[0] as V));
    m.faces.push(Array.from({ length: n }, (_, k) => (count - 1) * n + k));
    m.refs.push(path[count - 2] ?? (path[0] as V));
  }
  return m;
}

/**
 * A sheet over a grid: `pt(u, v)` for u and v from 0 to 1, `nu` by `nv` cells. `inside(u, v)`
 * is a point the sheet's outer side faces away from.
 */
export function sheet(
  pt: (u: number, v: number) => V,
  nu: number,
  nv: number,
  inside: (u: number, v: number) => V,
): Mesh {
  const m = empty();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) m.verts.push(pt(i / nu, j / nv));
  const w = nu + 1;
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      m.faces.push([j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i]);
      m.refs.push(inside((i + 0.5) / nu, (j + 0.5) / nv));
    }
  }
  return m;
}

/** A slab: a closed outline in a plane, pushed `thick` along `normal` both ways. */
export function slab(outline: readonly V[], normal: V, thick: number): Mesh {
  const m = empty();
  const n = outline.length;
  const off = mul(norm(normal), thick / 2);
  for (const p of outline) m.verts.push(add(p, off));
  for (const p of outline) m.verts.push(sub(p, off));
  const mid = mul(
    outline.reduce((acc, v) => add(acc, v), [0, 0, 0] as V),
    1 / n,
  );
  m.faces.push(Array.from({ length: n }, (_, i) => i));
  m.refs.push(sub(mid, off));
  m.faces.push(Array.from({ length: n }, (_, i) => n + i));
  m.refs.push(add(mid, off));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    m.faces.push([i, j, n + j, n + i]);
    const a = outline[i] as V;
    const c = outline[j] as V;
    // Inward from the edge, toward the outline's middle.
    m.refs.push(add(mul(add(a, c), 0.5), mul(sub(mid, mul(add(a, c), 0.5)), 0.2)));
  }
  return m;
}

export const meshes = (...ms: Mesh[]): Mesh => ms.reduce((acc, m) => merge(acc, m), empty());

/** A part to draw: a mesh, its material, and how it sorts against the others. */
export interface Part3 {
  readonly id: string;
  readonly tones: Tones;
  readonly mesh: Mesh;
  /** A sheet shows both sides, the inner one in shade; a solid shows only what faces out. */
  readonly sheet?: boolean;
  /** Pulls the part nearer in the sort, in units. */
  readonly bias?: number;
  /** Parts this one is always drawn over. */
  readonly over?: readonly string[];
  /** Short light strokes along its lit edges at full size. */
  readonly flecks?: boolean;
  /** Marks the cloth that carries the dye, for the coverage test. */
  readonly dyed?: boolean;
  /** Left out at small sizes. */
  readonly fine?: boolean;
  /** Drawn at small sizes only. */
  readonly coarse?: boolean;
  /** Drawn only at this height in pixels and over. */
  readonly from?: number;
  /**
   * A thin ink line laid under its fill, which shows only where it crosses a part drawn before it:
   * an arm over a sleeve of the same dye, a weapon over the body (art.md, section 2).
   */
  readonly line?: boolean;
  /** Left out of the outer contour: the bow's string, which ink round it would blot out. */
  readonly bare?: boolean;
}

export interface Poly {
  /** x0, y0, x1, y1, ... in screen units. */
  readonly pts: number[];
  readonly tone: 0 | 1 | 2;
}

/** A part as drawn: polygons far to near, and the ink edges round what shows. */
export interface Part2 {
  readonly id: string;
  readonly tones: Tones;
  readonly polys: Poly[];
  /** Ink segments, x0, y0, x1, y1 each. */
  readonly edges: number[][];
  readonly depth: number;
  readonly over: readonly string[];
  readonly flecks: boolean;
  readonly dyed: boolean;
  readonly fine: boolean;
  readonly coarse: boolean;
  readonly from: number;
  /** Its faces may overlap each other, so each is filled on its own. */
  readonly sheet: boolean;
  readonly line: boolean;
  readonly bare: boolean;
}

function newell(pts: readonly V[]): V {
  let x = 0;
  let y = 0;
  let z = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i] as V;
    const b = pts[(i + 1) % pts.length] as V;
    x += (a[1] - b[1]) * (a[2] + b[2]);
    y += (a[2] - b[2]) * (a[0] + b[0]);
    z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return norm([x, y, z]);
}

const toneOf = (n: V): 0 | 1 | 2 => {
  const lit = dot(n, LIGHT);
  return lit > 0.64 ? 2 : lit > 0.04 ? 1 : 0;
};

function centreOf(pts: readonly V[]): V {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const v of pts) {
    x += v[0];
    y += v[1];
    z += v[2];
  }
  return mul([x, y, z], 1 / pts.length);
}

/** A face's normal turned to its outer side, from its points and their centre. */
const outward = (pts: readonly V[], centre: V, ref: V): V => {
  const n = newell(pts);
  return dot(n, sub(centre, ref)) < 0 ? mul(n, -1) : n;
};

/** A face's normal, turned to its outer side. */
export function normalOf(mesh: Mesh, i: number): V {
  const pts = (mesh.faces[i] as number[]).map((k) => mesh.verts[k] as V);
  return outward(pts, centreOf(pts), mesh.refs[i] as V);
}

/** Whether a face's outer side is toward the viewer. */
export const isNear = (mesh: Mesh, i: number): boolean => dot(normalOf(mesh, i), VIEW) > 1e-4;

/**
 * Projects and shades a part. A sheet that must cover other parts comes back as two: the faces
 * toward the viewer, which keep `over`, and the faces turned away as `<id>.in`, which keep their
 * place by depth. The inner side of cloth on the far side of the body then shows only where it
 * reaches past the body, even when the same sheet wraps round to the near side.
 */
export function render(part: Part3): Part2[] {
  const { verts, faces, tones, refs } = part.mesh;
  const shown: { f: number[]; tone: 0 | 1 | 2; depth: number; near: boolean }[] = [];
  faces.forEach((f, i) => {
    const pts = f.map((k) => verts[k] as V);
    const centre = centreOf(pts);
    const n = outward(pts, centre, refs[i] as V);
    const facing = dot(n, VIEW);
    const near = facing > 1e-4;
    if (!near && !part.sheet) return;
    const tone = facing > 0 ? (tones?.[i] ?? toneOf(n)) : 0;
    shown.push({ f, tone, depth: depthOf(centre), near });
  });
  if (shown.length === 0) return [];
  shown.sort((a, b) => b.depth - a.depth);
  const screen = verts.map(project);
  // Ink goes on every edge that only one drawn face has: the outline of what shows. It is drawn
  // with whichever half of a split sheet holds that face.
  const count = new Map<number, [number, number, number, boolean]>();
  for (const { f, near } of shown) {
    for (let i = 0; i < f.length; i++) {
      const a = f[i] as number;
      const b = f[(i + 1) % f.length] as number;
      const key = a < b ? a * 0x100000 + b : b * 0x100000 + a;
      const seen = count.get(key);
      if (seen) seen[2]++;
      else count.set(key, [a, b, 1, near]);
    }
  }
  const split = part.sheet && (part.over ?? []).length > 0;
  const half = (id: string, near: boolean | null, over: readonly string[]): Part2 | null => {
    const mine = shown.filter((s) => near === null || s.near === near);
    if (mine.length === 0) return null;
    const edges: number[][] = [];
    for (const [a, b, c, n] of count.values()) {
      if (c !== 1 || (near !== null && n !== near)) continue;
      const pa = screen[a] as [number, number];
      const pb = screen[b] as [number, number];
      if (Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) < 1e-6) continue;
      edges.push([pa[0], pa[1], pb[0], pb[1]]);
    }
    const used = near === false ? [...new Set(mine.flatMap((s) => s.f))] : verts.map((_, k) => k);
    const depth =
      used.reduce((acc, k) => acc + depthOf(verts[k] as V), 0) / used.length - (part.bias ?? 0);
    return {
      id,
      tones: part.tones,
      polys: mine.map(({ f, tone }) => ({
        pts: f.flatMap((k) => screen[k] as [number, number]),
        tone,
      })),
      edges,
      depth,
      over,
      flecks: part.flecks ?? false,
      dyed: part.dyed ?? false,
      fine: part.fine ?? false,
      coarse: part.coarse ?? false,
      from: part.from ?? 0,
      sheet: part.sheet ?? false,
      line: part.line ?? false,
      bare: part.bare ?? false,
    };
  };
  if (!split) return [half(part.id, null, part.over ?? []) as Part2];
  return [half(part.id, true, part.over ?? []), half(`${part.id}.in`, false, [])].filter(
    (p): p is Part2 => p !== null,
  );
}

/**
 * Parts in drawing order: far to near, then each moved after the parts it must cover. Ids
 * match whole or as a prefix ending in "*", and a whole id also names its sheet's inner half.
 */
export function order(parts: Part2[]): Part2[] {
  const list = [...parts].sort((a, b) => b.depth - a.depth);
  const matches = (id: string, pattern: string): boolean =>
    pattern.endsWith("*")
      ? id.startsWith(pattern.slice(0, -1))
      : id === pattern || id === `${pattern}.in`;
  // What each part must cover depends only on the ids, so it is found once.
  const covers = new Map<Part2, Part2[]>();
  for (const p of list)
    if (p.over.length > 0)
      covers.set(
        p,
        list.filter((q) => q !== p && p.over.some((o) => matches(q.id, o))),
      );
  let budget = 400;
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (let i = 0; i < list.length && budget > 0; i++) {
      const p = list[i] as Part2;
      const below = covers.get(p);
      if (!below) continue;
      let last = -1;
      for (const q of below) last = Math.max(last, list.indexOf(q));
      if (last > i) {
        list.splice(i, 1);
        list.splice(last, 0, p);
        moved = true;
        budget--;
        i--;
      }
    }
    if (!moved) break;
  }
  return list;
}
