// Geometry for the lit citizen (#947): closed solids lofted through cross-sections, with normals
// shared round each solid so it shades smooth through the ramp, and a colour and a glow per
// vertex. Built in the rig's units and frame (x east, y north, z up); `Solids.geometry` turns
// the lot into three's axes at one unit a citizen's height.

import * as THREE from "three";
import { add, cross, dot, len, mul, norm, sub, type V } from "../citizen/vec.ts";

/** A cross-section: its middle, the two axes it spreads along and its half-sizes on them. */
export interface Ring {
  readonly c: V;
  readonly u: V;
  readonly v: V;
  readonly ru: number;
  readonly rv: number;
}

/** A closed outline in the plane of a ring, as (u, v) pairs at half-size one, counter-clockwise. */
export type Outline = readonly (readonly [number, number])[];

/** A superellipse: 2 is an ellipse, higher is squarer, as plate and panel edges are. */
export function superellipse(n: number, p = 2): Outline {
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    out.push([Math.sign(c) * Math.abs(c) ** (2 / p), Math.sign(s) * Math.abs(s) ** (2 / p)]);
  }
  return out;
}

/** A shallow arc of a band, `thick` of the half-width deep, bowed toward −v: a cloak's section. */
export function crescent(n: number, bow: number, thick: number): Outline {
  const out: [number, number][] & { strip?: boolean } = [];
  out.strip = true;
  for (let i = 0; i <= n; i++) {
    const x = -1 + (2 * i) / n;
    out.push([x, -bow * (1 - x * x)]);
  }
  for (let i = n; i >= 0; i--) {
    const x = -1 + (2 * i) / n;
    out.push([x * 0.97, -bow * (1 - x * x) + thick]);
  }
  return out;
}

/** A frame for a ring along `t`, its v axis toward `hint`; u × v = t, so faces wind outward. */
export function frameAlong(t0: V, hint: V): { t: V; u: V; v: V } {
  const t = norm(t0);
  let v = sub(hint, mul(t, dot(hint, t)));
  if (len(v) < 1e-4) v = Math.abs(t[2]) < 0.9 ? cross(t, [0, 0, 1]) : cross(t, [1, 0, 0]);
  v = norm(v);
  return { t, u: cross(v, t), v };
}

export class Solids {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly glow: number[] = [];
  private readonly parts: number[] = [];
  private readonly index: number[] = [];
  /**
   * What the solids added from here on are: 0 the body, 1 the helm and what is held. A citizen
   * seen through a monster is drawn in its first dye, and in its second on the parts marked 1.
   */
  part = 0;
  /** The lowest point and the footprint of the body, without what it holds. */
  low = Number.POSITIVE_INFINITY;
  private readonly foot: [number, number, number, number] = [
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ];

  /**
   * A solid through `rings`, each the outline placed by the ring, capped at both ends. `body`
   * marks it as part of the figure itself, which the ground is measured against.
   */
  loft(rings: readonly Ring[], shape: Outline, colour: THREE.Color, glow = 0, body = true): void {
    if (rings.length < 2) return;
    const n = shape.length;
    const verts: V[] = [];
    for (const r of rings)
      for (const [a, b] of shape) verts.push(add(r.c, add(mul(r.u, a * r.ru), mul(r.v, b * r.rv))));
    const first = rings[0] as Ring;
    const last = rings[rings.length - 1] as Ring;
    const index: number[] = [];
    for (let i = 0; i + 1 < rings.length; i++)
      for (let k = 0; k < n; k++) {
        const a = i * n + k;
        const b = i * n + ((k + 1) % n);
        const c = (i + 1) * n + k;
        const d = (i + 1) * n + ((k + 1) % n);
        index.push(a, b, c, b, d, c);
      }
    // Which way the rings run decides the winding; a loft running against u × v is turned.
    const along = sub(last.c, first.c);
    if (dot(cross(first.u, first.v), along) < 0)
      for (let i = 0; i < index.length; i += 3) {
        const t = index[i + 1] as number;
        index[i + 1] = index[i + 2] as number;
        index[i + 2] = t;
      }
    // The caps, each turned to face out of its end. A strip outline (a cloak's band) pairs its
    // points across; any other is fanned from its middle.
    const strip = shape.length % 2 === 0 && (shape as { strip?: boolean }).strip === true;
    for (const [ring, out] of [
      [0, mul(along, -1)],
      [rings.length - 1, along],
    ] as const) {
      const o = ring * n;
      const tris: [number, number, number][] = [];
      if (strip) {
        const m = n / 2;
        for (let j = 0; j + 1 < m; j++) {
          tris.push([o + j, o + j + 1, o + n - 1 - j]);
          tris.push([o + j + 1, o + n - 2 - j, o + n - 1 - j]);
        }
      } else {
        let mid: V = [0, 0, 0];
        for (let k = 0; k < n; k++) mid = add(mid, verts[o + k] as V);
        verts.push(mul(mid, 1 / n));
        const c = verts.length - 1;
        for (let k = 0; k < n; k++) tris.push([c, o + k, o + ((k + 1) % n)]);
      }
      for (const [a, b, c] of tris) {
        const nrm = cross(sub(verts[b] as V, verts[a] as V), sub(verts[c] as V, verts[a] as V));
        if (dot(nrm, out) < 0) index.push(a, c, b);
        else index.push(a, b, c);
      }
    }
    this.indexed(verts, index, colour, glow, body);
  }

  /**
   * Adds triangles over shared vertices, with normals averaged round each vertex. The vertices
   * stay shared in the geometry, with an index over them.
   */
  private indexed(
    verts: readonly V[],
    index: readonly number[],
    colour: THREE.Color,
    glow: number,
    body: boolean,
  ): void {
    const normals: [number, number, number][] = verts.map(() => [0, 0, 0]);
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i], index[i + 1], index[i + 2]] as [number, number, number];
      const n = cross(sub(verts[b] as V, verts[a] as V), sub(verts[c] as V, verts[a] as V));
      for (const j of [a, b, c]) {
        const m = normals[j] as [number, number, number];
        m[0] += n[0];
        m[1] += n[1];
        m[2] += n[2];
      }
    }
    const base = this.pos.length / 3;
    for (const j of index) this.index.push(base + j);
    for (let j = 0; j < verts.length; j++) {
      const p = verts[j] as V;
      const n = norm(normals[j] as V);
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(n[0], n[1], n[2]);
      this.col.push(colour.r, colour.g, colour.b);
      this.glow.push(glow);
      this.parts.push(this.part * 255);
      if (body) {
        this.low = Math.min(this.low, p[2]);
        this.foot[0] = Math.min(this.foot[0], p[0]);
        this.foot[1] = Math.min(this.foot[1], p[1]);
        this.foot[2] = Math.max(this.foot[2], p[0]);
        this.foot[3] = Math.max(this.foot[3], p[1]);
      }
    }
  }

  /** A tapered round rod from a to b, radii at a, b and any points between, front toward `hint`. */
  rod(
    a: V,
    b: V,
    radii: readonly (readonly [t: number, ru: number, rv?: number])[],
    colour: THREE.Color,
    opts: { hint?: V; n?: number; p?: number; glow?: number; body?: boolean; back?: number } = {},
  ): void {
    const { t, u, v } = frameAlong(sub(b, a), opts.hint ?? [0, 1, 0]);
    void t;
    const d = sub(b, a);
    const rings = radii.map(([k, ru, rv]) => ({
      c: add(add(a, mul(d, k)), mul(v, (opts.back ?? 0) * Math.sin(Math.PI * k))),
      u,
      v,
      ru,
      rv: rv ?? ru,
    }));
    this.loft(rings, superellipse(opts.n ?? 12, opts.p ?? 2), colour, opts.glow, opts.body);
  }

  /** A round tube along a path, its radii across (`hint` side) and along `hint` at each point. */
  tube(
    path: readonly V[],
    radii: readonly (readonly [number, number])[],
    hint: V,
    colour: THREE.Color,
    opts: { n?: number; p?: number; glow?: number; body?: boolean } = {},
  ): void {
    const rings = path.map((c, i) => {
      const a = path[Math.max(0, i - 1)] as V;
      const b = path[Math.min(path.length - 1, i + 1)] as V;
      const { u, v } = frameAlong(sub(b, a), hint);
      const [ru, rv] = radii[i] as [number, number];
      return { c, u, v, ru, rv };
    });
    this.loft(rings, superellipse(opts.n ?? 10, opts.p ?? 2), colour, opts.glow, opts.body);
  }

  /** A solid lofted up a frame's z axis: levels of [z, rx, ry, cx, cy] in the frame. */
  lathe(
    f: { o: V; x: V; y: V; z: V },
    levels: readonly (readonly [number, number, number, number?, number?])[],
    colour: THREE.Color,
    opts: { n?: number; p?: number; glow?: number; body?: boolean } = {},
  ): void {
    const rings = levels.map(([z, rx, ry, cx, cy]) => ({
      c: add(f.o, add(mul(f.z, z), add(mul(f.x, cx ?? 0), mul(f.y, cy ?? 0)))),
      u: f.x,
      v: f.y,
      ru: rx,
      rv: ry,
    }));
    this.loft(rings, superellipse(opts.n ?? 14, opts.p ?? 2), colour, opts.glow, opts.body);
  }

  /** An ellipsoid in a frame, its radii along the frame's axes. */
  blob(
    f: { o: V; x: V; y: V; z: V },
    r: V,
    colour: THREE.Color,
    opts: { glow?: number; body?: boolean; n?: number } = {},
  ): void {
    const steps = 7;
    const levels: [number, number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const a = -Math.PI / 2 + (Math.PI * i) / steps;
      const s = Math.max(Math.cos(a), 0.02);
      levels.push([Math.sin(a) * r[2], r[0] * s, r[1] * s]);
    }
    this.lathe(f, levels, colour, { n: opts.n ?? 10, ...opts });
  }

  /**
   * Lifts everything so the body's lowest point is at `z`. What the body holds or wears that
   * would still go under (a pennon on a dropped spear, a shield edge in a fall) is pressed up
   * onto the ground, so nothing is lost below it.
   */
  ground(z = 0): void {
    const dz = z - this.low;
    for (let i = 2; i < this.pos.length; i += 3)
      this.pos[i] = Math.max(z, (this.pos[i] as number) + dz);
    this.low = z;
  }

  /** The body's footprint on the ground: its middle and half-sizes east and north. */
  footprint(): [number, number, number, number] {
    const [x0, y0, x1, y1] = this.foot;
    return [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2];
  }

  /** The lot in three's axes (X east, Y up, Z south), `tall` units to one. */
  geometry(tall: number): THREE.BufferGeometry {
    const n = this.pos.length / 3;
    const pos = new Float32Array(n * 3);
    const nor = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const [x, y, z] = [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]] as V;
      pos.set([x / tall, z / tall, -y / tall], i * 3);
      const [a, b, c] = [this.nor[i * 3], this.nor[i * 3 + 1], this.nor[i * 3 + 2]] as V;
      nor.set([a, c, -b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(this.col), 3));
    g.setAttribute("glow", new THREE.BufferAttribute(new Float32Array(this.glow), 1));
    // A byte a vertex, read as 0 or 1.
    g.setAttribute("part", new THREE.BufferAttribute(new Uint8Array(this.parts), 1, true));
    g.setIndex(
      new THREE.BufferAttribute(
        n < 65536 ? new Uint16Array(this.index) : new Uint32Array(this.index),
        1,
      ),
    );
    return g;
  }
}
