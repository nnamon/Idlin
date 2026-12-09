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
  /** Its faces may overlap each other, so each is filled on its own. */
  readonly sheet: boolean;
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

/** Projects and shades a part. */
export function render(part: Part3): Part2 | null {
  const { verts, faces, refs } = part.mesh;
  const shown: { f: number[]; tone: 0 | 1 | 2; depth: number }[] = [];
  faces.forEach((f, i) => {
    const pts = f.map((k) => verts[k] as V);
    let n = newell(pts);
    const centre = mul(
      pts.reduce((acc, v) => add(acc, v), [0, 0, 0] as V),
      1 / pts.length,
    );
    if (dot(n, sub(centre, refs[i] as V)) < 0) n = mul(n, -1);
    const facing = dot(n, VIEW);
    if (facing <= 1e-4 && !part.sheet) return;
    const tone = facing > 0 ? toneOf(n) : 0;
    shown.push({ f, tone, depth: depthOf(centre) });
  });
  if (shown.length === 0) return null;
  shown.sort((a, b) => b.depth - a.depth);
  const screen = verts.map(project);
  const polys = shown.map(({ f, tone }) => ({
    pts: f.flatMap((k) => screen[k] as [number, number]),
    tone,
  }));
  // Ink goes on every edge that only one drawn face has: the outline of what shows.
  const count = new Map<string, [number, number, number]>();
  for (const { f } of shown) {
    for (let i = 0; i < f.length; i++) {
      const a = f[i] as number;
      const b = f[(i + 1) % f.length] as number;
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      const seen = count.get(key);
      if (seen) seen[2]++;
      else count.set(key, [a, b, 1]);
    }
  }
  const edges: number[][] = [];
  for (const [a, b, c] of count.values()) {
    if (c !== 1) continue;
    const pa = screen[a] as [number, number];
    const pb = screen[b] as [number, number];
    if (Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) < 1e-6) continue;
    edges.push([pa[0], pa[1], pb[0], pb[1]]);
  }
  const depth = verts.reduce((acc, v) => acc + depthOf(v), 0) / verts.length - (part.bias ?? 0);
  return {
    id: part.id,
    tones: part.tones,
    polys,
    edges,
    depth,
    over: part.over ?? [],
    flecks: part.flecks ?? false,
    dyed: part.dyed ?? false,
    fine: part.fine ?? false,
    sheet: part.sheet ?? false,
  };
}

/**
 * Parts in drawing order: far to near, then each moved after the parts it must cover. Ids
 * match whole or as a prefix ending in "*".
 */
export function order(parts: Part2[]): Part2[] {
  const list = [...parts].sort((a, b) => b.depth - a.depth);
  const matches = (id: string, pattern: string): boolean =>
    pattern.endsWith("*") ? id.startsWith(pattern.slice(0, -1)) : id === pattern;
  let budget = 400;
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (let i = 0; i < list.length && budget > 0; i++) {
      const p = list[i] as Part2;
      if (p.over.length === 0) continue;
      let last = -1;
      list.forEach((q, j) => {
        if (q !== p && p.over.some((o) => matches(q.id, o))) last = Math.max(last, j);
      });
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
