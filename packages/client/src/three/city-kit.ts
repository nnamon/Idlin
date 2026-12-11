// What the 3D city (#950) is made with: solids laid in the hull's own tiles (x east and y south
// from the hull's north-west corner, z up), a light baked into the rooms from their lamps and
// furnaces, and the one material all of it is drawn with. Every solid is flat-faced where it is
// made of plate and smooth where it is round; nothing round is shaded in facets.

import * as THREE from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { at3, col, painted, smooth, sunDirection } from "./look.ts";

export type V = THREE.Vector3;

/** A lamp or furnace that lights a room's surfaces: where, its colour and how far it reaches. */
export interface Lamp {
  readonly at: V;
  readonly color: THREE.Color;
  readonly reach: number;
}

/**
 * The city's palette. The hull and legs are the #834 blue iron taken darker, so the city is the
 * darkest large mass on the landing; the houses keep #834's walls and roofs.
 */
export const C = {
  hull: col("#22404e"),
  hullDark: col("#16282f"),
  seam: col("#0e171c"),
  bulkhead: col("#1d3340"),
  strake: col("#9c3a22"),
  brass: col("#b08a44"),
  brassDark: col("#7a5a26"),
  steel: col("#8a949a"),
  deck: col("#7d5a3c"),
  plank: col("#8a6644"),
  roomWood: col("#7a4c2e"),
  roomFloor: col("#86593a"),
  darkWood: col("#3e2a1c"),
  soot: col("#26221f"),
  coal: col("#2e2824"),
  stone: col("#d4c19a"),
  towerBand: col("#2e5e72"),
  glass: col("#22323e"),
  trim: col("#d9cfb8"),
  timber: col("#4a3222"),
  crane: col("#c88a26"),
  gold: col("#e8b434"),
  rope: col("#8c7450"),
  cloth: [col("#a83a2c"), col("#2f8a80"), col("#c8962c"), col("#c9bfa4"), col("#5a6aa0")],
  walls: [col("#e2cea6"), col("#b8603e"), col("#9a6e44")],
  roofs: [col("#b8442e"), col("#2f9086"), col("#cc9430")],
};

/**
 * How much the sun-lit faces of the legs and stacks are lifted (`sunLift`): from the hull's
 * iron one step towards #834's blue, about half way to its middle tone.
 */
export const IRON_LIFT = (() => {
  const to = col("#2e5c70");
  return new THREE.Color(to.r / C.hull.r, to.g / C.hull.g, to.b / C.hull.b);
})();

/** Lit surfaces glow, but under the bloom threshold: only blows bloom by day. */
export const GLOW = {
  window: new THREE.Color("#ffb45a").multiplyScalar(0.9),
  lamp: new THREE.Color("#ffc070").multiplyScalar(0.92),
  lantern: new THREE.Color("#ff9a3a").multiplyScalar(0.85),
  furnace: new THREE.Color("#ff7a2a").multiplyScalar(1),
  coals: new THREE.Color("#ff5a1a").multiplyScalar(0.95),
};

/** A room's lamp light and a furnace's, in the units the baked light is added in. */
export const LAMP = new THREE.Color("#ffa75a").multiplyScalar(2.1);
export const FIRE = new THREE.Color("#ff7030").multiplyScalar(2.6);

/** Collects one city's solids and glowing parts, laid in hull tiles. */
export class Kit {
  readonly solid: THREE.BufferGeometry[] = [];
  readonly glow: THREE.BufferGeometry[] = [];
  /** Where the foundation's point lights hang, one a room column and one at the lantern. */
  readonly lights: V[] = [];

  readonly ox: number;
  readonly oy: number;

  constructor(ox: number, oy: number) {
    this.ox = ox;
    this.oy = oy;
  }

  /** A hull point to three's axes. */
  P(x: number, y: number, z: number): V {
    return at3(this.ox + x, this.oy + y, z);
  }

  /** Adds a solid in one colour; with lamps, the light they throw on it is baked in. */
  add(g: THREE.BufferGeometry, c: THREE.Color, lamps?: readonly Lamp[]): THREE.BufferGeometry {
    const out = paint(g, c);
    if (lamps?.length) bake(out, lamps);
    this.solid.push(out);
    return out;
  }

  addGlow(g: THREE.BufferGeometry, c: THREE.Color): void {
    this.glow.push(paint(g, c));
  }

  /** A convex solid round hull points. */
  hullOf(pts: readonly (readonly [number, number, number])[]): THREE.BufferGeometry {
    return new ConvexGeometry(pts.map(([x, y, z]) => this.P(x, y, z)));
  }

  /** A box between two hull corners, its edges cut back by `ch` so they catch the light. */
  block(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    ch = 0,
  ): THREE.BufferGeometry {
    if (ch <= 0) return this.hullOf(corners(x0, y0, z0, x1, y1, z1));
    const c = Math.min(ch, (x1 - x0) / 3, (y1 - y0) / 3, (z1 - z0) / 3);
    const pts: [number, number, number][] = [];
    for (const [x, y, z] of corners(x0, y0, z0, x1, y1, z1)) {
      const dx = x === x0 ? c : -c;
      const dy = y === y0 ? c : -c;
      const dz = z === z0 ? c : -c;
      pts.push([x + dx, y, z], [x, y + dy, z], [x, y, z + dz]);
    }
    return this.hullOf(pts);
  }

  /** A round solid standing from z0 to z1, radius r0 at its foot and r1 at its head. */
  drum(
    x: number,
    y: number,
    z0: number,
    z1: number,
    r0: number,
    r1 = r0,
    seg = 20,
  ): THREE.BufferGeometry {
    const g = new THREE.CylinderGeometry(r1, r0, z1 - z0, seg, 1);
    const p = this.P(x, y, (z0 + z1) / 2);
    g.translate(p.x, p.y, p.z);
    return roundSides(g);
  }

  /** A ball, smooth. */
  ball(x: number, y: number, z: number, r: number, sx = 1, sy = 1, sz = 1): THREE.BufferGeometry {
    const g = new THREE.IcosahedronGeometry(r, 3);
    g.scale(sx, sz, sy);
    const p = this.P(x, y, z);
    g.translate(p.x, p.y, p.z);
    return smooth(g);
  }
}

/** The eight corners of a box. */
export function corners(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
): [number, number, number][] {
  return [
    [x0, y0, z0],
    [x1, y0, z0],
    [x1, y1, z0],
    [x0, y1, z0],
    [x0, y0, z1],
    [x1, y0, z1],
    [x1, y1, z1],
    [x0, y1, z1],
  ];
}

/**
 * A beam from a to b (three's axes), its section a rectangle `w` across the `s` axis and `d`
 * deep square to it, tapering from (w0, d0) to (w1, d1), with its four long edges cut back.
 */
export function beam(
  a: V,
  b: V,
  s: V,
  w0: number,
  d0: number,
  w1: number,
  d1: number,
  ch = 0.1,
): THREE.BufferGeometry {
  const axis = new THREE.Vector3().subVectors(b, a).normalize();
  const u = s
    .clone()
    .sub(axis.clone().multiplyScalar(s.dot(axis)))
    .normalize();
  const n = new THREE.Vector3().crossVectors(axis, u).normalize();
  const ring = (c: V, w: number, d: number): V[] => {
    const hw = w / 2;
    const hd = d / 2;
    const k = Math.min(ch, hw * 0.45, hd * 0.45);
    const pts: [number, number][] = [
      [hw, hd - k],
      [hw - k, hd],
      [-hw + k, hd],
      [-hw, hd - k],
      [-hw, -hd + k],
      [-hw + k, -hd],
      [hw - k, -hd],
      [hw, -hd + k],
    ];
    return pts.map(([p, q]) => c.clone().addScaledVector(u, p).addScaledVector(n, q));
  };
  return new ConvexGeometry([...ring(a, w0, d0), ...ring(b, w1, d1)]);
}

/** A rod from a to b, round and smooth along its length. */
export function pipe(a: V, b: V, r0: number, r1 = r0, seg = 12): THREE.BufferGeometry {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1);
  g.translate(0, len / 2, 0);
  g.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()),
  );
  g.translate(a.x, a.y, a.z);
  return roundSides(g);
}

/** A cylinder's round side shaded smooth, its caps kept flat. */
function roundSides(g: THREE.BufferGeometry): THREE.BufferGeometry {
  // three's cylinder already has smooth side normals and flat caps, in separate vertices.
  g.deleteAttribute("uv");
  return g.index ? g.toNonIndexed() : g;
}

/** A geometry in one colour, unindexed, with its normals and an empty baked light. */
export function paint(g0: THREE.BufferGeometry, c: THREE.Color): THREE.BufferGeometry {
  let g = g0.index ? g0.toNonIndexed() : g0;
  if (g.getAttribute("uv")) g.deleteAttribute("uv");
  if (!g.getAttribute("normal")) g.computeVertexNormals();
  g = g.clone();
  const n = (g.getAttribute("position") as THREE.BufferAttribute).count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  g.setAttribute("roomLight", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  return g;
}

/** Varies a painted geometry's colour by a factor. */
export function shade(g: THREE.BufferGeometry, k: number): THREE.BufferGeometry {
  const c = g.getAttribute("color") as THREE.BufferAttribute;
  for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  return g;
}

/**
 * Lifts the colour of a painted geometry's faces that the sun lights, by `by` per channel, in
 * the same bands the ramp lights them: none facing away, the half band's share at the turn, all
 * of it past that. Faces in shade keep their colour. The legs and stacks take it, so their plates
 * show at full size while the city stays the darkest mass.
 */
export function sunLift(g: THREE.BufferGeometry, by: THREE.Color): THREE.BufferGeometry {
  const nor = g.getAttribute("normal") as THREE.BufferAttribute;
  const c = g.getAttribute("color") as THREE.BufferAttribute;
  const sun = sunDirection();
  const n = new THREE.Vector3();
  for (let i = 0; i < c.count; i++) {
    const l = n.fromBufferAttribute(nor, i).normalize().dot(sun);
    const f = l <= 0 ? 0 : l < 0.25 ? 0.42 : 1;
    if (f === 0) continue;
    c.setXYZ(
      i,
      c.getX(i) * (1 + (by.r - 1) * f),
      c.getY(i) * (1 + (by.g - 1) * f),
      c.getZ(i) * (1 + (by.b - 1) * f),
    );
  }
  return g;
}

/**
 * Bakes the lamps' light into a painted geometry: each vertex takes the light of every lamp in
 * reach, falling off with distance, and turned down where the surface faces away from the lamp.
 * The surfaces nearest a lamp are also left a little lighter in colour, those far from all of
 * them darker, so a room is lit from its middle and dim in its corners.
 */
export function bake(g: THREE.BufferGeometry, lamps: readonly Lamp[]): void {
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const nor = g.getAttribute("normal") as THREE.BufferAttribute;
  const out = g.getAttribute("roomLight") as THREE.BufferAttribute;
  const colour = g.getAttribute("color") as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const d = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i);
    let r = 0;
    let gg = 0;
    let b = 0;
    let near = 0;
    for (const l of lamps) {
      d.subVectors(l.at, p);
      const dist = d.length();
      if (dist > l.reach) continue;
      const fall = (1 - dist / l.reach) ** 2;
      const face = 0.35 + 0.65 * Math.max(0, n.dot(d.normalize()));
      const k = fall * face;
      r += l.color.r * k;
      gg += l.color.g * k;
      b += l.color.b * k;
      near = Math.max(near, fall);
    }
    out.setXYZ(i, r, gg, b);
    const m = 0.6 + 0.4 * near;
    colour.setXYZ(i, colour.getX(i) * m, colour.getY(i) * m, colour.getZ(i) * m);
  }
}

/** Joins painted geometries: position, normal, colour and baked light. */
export function join(geoms: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const names = ["position", "normal", "color", "roomLight"] as const;
  let n = 0;
  for (const g of geoms) n += (g.getAttribute("position") as THREE.BufferAttribute).count;
  const arrays = names.map(() => new Float32Array(n * 3));
  let o = 0;
  for (const g of geoms) {
    const count = (g.getAttribute("position") as THREE.BufferAttribute).count;
    names.forEach((name, i) => {
      const a = g.getAttribute(name) as THREE.BufferAttribute | undefined;
      if (a) (arrays[i] as Float32Array).set(a.array as Float32Array, o * 3);
    });
    o += count;
  }
  const out = new THREE.BufferGeometry();
  for (const [i, name] of names.entries())
    out.setAttribute(name, new THREE.BufferAttribute(arrays[i] as Float32Array, 3));
  return out;
}

/**
 * The city's material: the landing's painted ramp, and the light baked into the rooms added on
 * top as the surface's own glow, so a room reads lit from inside whatever the sun is doing.
 */
export function cityMaterial(): THREE.MeshToonMaterial {
  const m = painted();
  const hazed = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    hazed.call(m, s, r);
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec3 roomLight;\nvarying vec3 vRoomLight;",
      )
      .replace("#include <color_vertex>", "#include <color_vertex>\nvRoomLight = roomLight;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRoomLight;")
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vRoomLight * diffuseColor.rgb;",
      );
  };
  m.customProgramCacheKey = () => "idlin-city";
  return m;
}
