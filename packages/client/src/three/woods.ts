// The country's trees and grass on the 3D landing (#951). Each kind of tree has TREE_BUILDS
// builds, drawn as instances turned, leant, sized and toned per tree, so no two neighbours
// stand alike. Crowns are round: a broadleaf is a cluster of soft lumps, a pine a few drooping
// tiers turned on a lathe with enough sides that the ramp's bands follow a round form. Each
// crown is darker underneath, so it holds its volume in shade.

import * as THREE from "three";
import { type Field, groundZ } from "./ground.ts";
import type { TreeSpot, Tuft } from "./layout.ts";
import { TREE_BUILDS, TUFT_BUILDS } from "./layout.ts";
import { col, hash2, LOOK, painted, rng } from "./look.ts";

/**
 * Smooth normals, and straight up where a vertex has none: a vertex no triangle uses, or one
 * that only degenerate triangles touch, keeps a zero normal, which the shader normalises to NaN,
 * and one NaN blacks the whole frame through the bloom.
 */
export function normals(g: THREE.BufferGeometry): void {
  g.computeVertexNormals();
  const n = g.getAttribute("normal") as THREE.BufferAttribute;
  for (let i = 0; i < n.count; i++)
    if (!(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) > 1e-6)) n.setXYZ(i, 0, 1, 0);
}

/** Vertex colours on an indexed geometry: `base`, darkened toward the bottom of `lo..hi`. */
export function shadeBy(
  g: THREE.BufferGeometry,
  base: THREE.Color,
  lo: number,
  hi: number,
  dark: number,
): void {
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const k = Math.min(1, Math.max(0, (p.getY(i) - lo) / (hi - lo)));
    const s = 1 - dark * (1 - k) ** 1.5;
    a.set([base.r * s, base.g * s, base.b * s], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
}

/** Joins indexed geometries carrying position, normal and colour, keeping the index. */
export function join(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let n = 0;
  let m = 0;
  for (const g of parts) {
    n += (g.getAttribute("position") as THREE.BufferAttribute).count;
    m += (g.index as THREE.BufferAttribute).count;
  }
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const colr = new Float32Array(n * 3);
  const idx = new Uint32Array(m);
  let o = 0;
  let q = 0;
  for (const g of parts) {
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    pos.set(p.array as Float32Array, o * 3);
    nor.set((g.getAttribute("normal") as THREE.BufferAttribute).array as Float32Array, o * 3);
    colr.set((g.getAttribute("color") as THREE.BufferAttribute).array as Float32Array, o * 3);
    const ix = g.index as THREE.BufferAttribute;
    for (let i = 0; i < ix.count; i++) idx[q + i] = ix.getX(i) + o;
    o += p.count;
    q += ix.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.setAttribute("color", new THREE.BufferAttribute(colr, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

/** A tapered trunk from the ground up to `top`, leaning by (lx, lz) over its height. */
function trunk(top: number, r: number, lx: number, lz: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r * 0.6, r, top + 0.15, 7, 2);
  g.translate(0, (top + 0.15) / 2 - 0.15, 0);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const k = Math.max(0, p.getY(i)) / top;
    p.setXYZ(i, p.getX(i) + lx * k, p.getY(i), p.getZ(i) + lz * k);
  }
  g.deleteAttribute("uv");
  normals(g);
  shadeBy(g, col(LOOK.trunk), 0, top, 0.35);
  return g;
}

/** A soft lump: an icosphere pushed about by a smooth wobble, a little flattened below. */
function lump(r: number, seed: number): THREE.BufferGeometry {
  const g0 = new THREE.IcosahedronGeometry(1, 2);
  g0.deleteAttribute("uv");
  g0.deleteAttribute("normal");
  const g = weld(g0);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const rnd = rng(seed);
  const ph = [rnd() * 6, rnd() * 6, rnd() * 6];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const wob =
      1 +
      0.13 * Math.sin(x * 2.3 + (ph[0] as number)) * Math.cos(z * 2.1 + (ph[1] as number)) +
      0.08 * Math.sin(y * 3.1 + (ph[2] as number));
    const flat = y < 0 ? 0.7 : 0.92;
    p.setXYZ(i, x * r * wob, y * r * wob * flat, z * r * wob);
  }
  normals(g);
  return g;
}

/** A geometry's shared corners welded into one indexed vertex each, so it shades round. */
export function weld(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const key = new Map<string, number>();
  const pos: number[] = [];
  const to: number[] = [];
  for (let i = 0; i < p.count; i++) {
    // Rounded so the two sides of a seam meet, and -0 is 0.
    const r = (v: number): string => (Math.round(v * 1e4) + 0).toString();
    const k = `${r(p.getX(i))},${r(p.getY(i))},${r(p.getZ(i))}`;
    let n = key.get(k);
    if (n === undefined) {
      n = pos.length / 3;
      key.set(k, n);
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
    }
    to.push(n);
  }
  // The triangles as the geometry had them, through its index if it has one.
  const ix = g.index;
  const corners = ix ? Array.from({ length: ix.count }, (_, i) => ix.getX(i)) : to.map((_, i) => i);
  const idx: number[] = [];
  for (let t = 0; t + 2 < corners.length; t += 3) {
    const a = to[corners[t] as number] as number;
    const b = to[corners[t + 1] as number] as number;
    const c = to[corners[t + 2] as number] as number;
    // A triangle welded down to a line or a point is dropped.
    if (a !== b && b !== c && a !== c) idx.push(a, b, c);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  out.setIndex(idx);
  return out;
}

/**
 * A broadleaf of unit size: a short trunk and a crown of four to seven lumps, built up round a
 * larger one into a dome that is wider than it is tall, its top uneven.
 */
function broadleaf(build: number): THREE.BufferGeometry {
  const rnd = rng(1000 + build * 7919);
  const parts: THREE.BufferGeometry[] = [];
  const stem = 0.55 + rnd() * 0.35;
  const lx = (rnd() - 0.5) * 0.25;
  const lz = (rnd() - 0.5) * 0.25;
  parts.push(trunk(stem + 0.4, 0.09, lx, lz));
  const leaf = col(LOOK.leaf[build % LOOK.leaf.length] as string);
  const wide = 0.65 + rnd() * 0.3;
  const cy = stem + wide * 0.75;
  const lumps = 4 + Math.floor(rnd() * 4);
  for (let i = 0; i < lumps; i++) {
    const main = i === 0;
    const r = main ? wide : wide * (0.45 + rnd() * 0.3);
    const ang = (i / lumps) * Math.PI * 2 + rnd() * 0.9;
    const off = main ? 0 : wide * (0.55 + rnd() * 0.3);
    const g = lump(r, build * 31 + i);
    const y = cy + (main ? 0 : (rnd() - 0.35) * wide * 0.8);
    g.translate(lx + Math.cos(ang) * off, y, lz + Math.sin(ang) * off * 0.9);
    const tone = leaf.clone().multiplyScalar(0.9 + rnd() * 0.18);
    shadeBy(g, tone, stem, cy + wide, 0.45);
    parts.push(g);
  }
  return join(parts);
}

/**
 * A pine of unit size: three to five tiers, each a skirt that droops from a narrow collar to
 * a wide rounded hem and tucks under to the next, with a blunt top. The hem is uneven round
 * the tree, so its outline isn't a cone.
 */
function pine(build: number): THREE.BufferGeometry {
  const rnd = rng(2000 + build * 104729);
  const parts: THREE.BufferGeometry[] = [];
  const stem = 0.3 + rnd() * 0.2;
  const tall = 2.0 + rnd() * 0.8;
  const lx = (rnd() - 0.5) * 0.2;
  const lz = (rnd() - 0.5) * 0.2;
  parts.push(trunk(stem + 0.3, 0.08, lx * 0.3, lz * 0.3));
  const wide = 0.62 + rnd() * 0.22;
  const tiers = 3 + Math.floor(rnd() * 3);
  // The profile, top to bottom: for each tier a collar, its hem, and the tuck under it.
  const prof: THREE.Vector2[] = [new THREE.Vector2(0, stem + tall)];
  prof.push(new THREE.Vector2(wide * 0.12, stem + tall - 0.04));
  for (let t = 0; t < tiers; t++) {
    const k = (t + 1) / tiers;
    const hemY = stem + tall * (1 - k) + 0.05;
    const hemR = wide * (0.38 + 0.62 * k) * (0.92 + rnd() * 0.16);
    const collarY = hemY + (tall / tiers) * 0.55;
    if (t > 0) prof.push(new THREE.Vector2(hemR * 0.55, collarY));
    prof.push(new THREE.Vector2(hemR * 0.88, hemY + 0.08));
    prof.push(new THREE.Vector2(hemR, hemY));
    prof.push(new THREE.Vector2(hemR * 0.7, hemY - 0.05));
  }
  prof.push(new THREE.Vector2(0.06, stem));
  const g0 = new THREE.LatheGeometry(prof.reverse(), 22);
  g0.deleteAttribute("uv");
  g0.deleteAttribute("normal");
  const g = weld(g0);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const ph = [rnd() * 6, rnd() * 6];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const a = Math.atan2(z, x);
    const w =
      1 +
      0.1 * Math.sin(a * 3 + (ph[0] as number) + y) +
      0.06 * Math.sin(a * 5 + (ph[1] as number));
    const k = (y - stem) / tall;
    p.setXYZ(i, x * w + lx * k, y, z * w + lz * k);
  }
  normals(g);
  const tone = col(LOOK.pine[build % LOOK.pine.length] as string);
  // Darker in each tier's tuck and toward the foot.
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const n = (g.getAttribute("normal") as THREE.BufferAttribute).getY(i);
    const k = (p.getY(i) - stem) / tall;
    const s = (0.72 + 0.28 * Math.min(1, k * 1.6)) * (n < -0.2 ? 0.7 : 1);
    c.set([tone.r * s, tone.g * s, tone.b * s], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  parts.push(g);
  return join(parts);
}

/** A tuft of grass: five to eight thin blades fanned from one root, bent outward. */
function tuft(build: number): THREE.BufferGeometry {
  const rnd = rng(3000 + build * 613);
  const pos: number[] = [];
  const idx: number[] = [];
  const blades = 5 + Math.floor(rnd() * 4);
  for (let b = 0; b < blades; b++) {
    const ang = rnd() * Math.PI * 2;
    const tall = 0.22 + rnd() * 0.2;
    const lean = 0.08 + rnd() * 0.14;
    const w = 0.035;
    const cx = Math.cos(ang);
    const cz = Math.sin(ang);
    const n = pos.length / 3;
    // A blade: two base corners and a tip, its middle bowed.
    pos.push(-cz * w, 0, cx * w, cz * w, 0, -cx * w);
    pos.push(cx * lean * 0.4 - cz * w * 0.6, tall * 0.55, cz * lean * 0.4 + cx * w * 0.6);
    pos.push(cx * lean * 0.4 + cz * w * 0.6, tall * 0.55, cz * lean * 0.4 - cx * w * 0.6);
    pos.push(cx * lean, tall, cz * lean);
    // Both faces wound outward, so neither shades as a surface turned from the sky.
    idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2, n + 2, n + 3, n + 4);
    idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3, n + 2, n + 4, n + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  // Lit like the ground it stands on: normals straight up.
  const nor = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) nor[i * 3 + 1] = 1;
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  shadeBy(g, col(LOOK.grassTuft), 0, 0.4, 0.4);
  return g;
}

/** The instances of one build: placed, turned, leant, sized and toned per spot. */
function instances(
  geom: THREE.BufferGeometry,
  mat: THREE.Material,
  spots: readonly { m: THREE.Matrix4; tone: number }[],
  shadow: boolean,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geom, mat, spots.length);
  const c = new THREE.Color();
  spots.forEach((s, i) => {
    mesh.setMatrixAt(i, s.m);
    mesh.setColorAt(i, c.setScalar(s.tone));
  });
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

function placed(
  x: number,
  y: number,
  z: number,
  turn: number,
  leanX: number,
  leanY: number,
  size: number,
  stretch: number,
): THREE.Matrix4 {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(leanY, turn, -leanX, "YXZ"));
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, z, y),
    q,
    new THREE.Vector3(size, size * stretch, size),
  );
}

/** How far past the map's edge trees still cast a shadow, in tiles: the sun's shadow map ends here. */
const SHADOW_MARGIN = 9;

/**
 * The woods: every tree as an instance of its kind's build. Trees well past the map's edge,
 * outside the sun's shadow map, cast no shadow, so the shadow pass draws only the near ones.
 */
export function woodsOf(f: Field, trees: readonly TreeSpot[]): THREE.Group {
  const group = new THREE.Group();
  const mat = painted();
  // The map runs from 0 to its width and height; the field reaches as far past it on each side.
  const mapW = f.w + 2 * f.x0;
  const mapH = f.h + 2 * f.y0;
  const near = (t: TreeSpot): boolean =>
    t.x > -SHADOW_MARGIN &&
    t.y > -SHADOW_MARGIN &&
    t.x < mapW + SHADOW_MARGIN &&
    t.y < mapH + SHADOW_MARGIN;
  for (const isPine of [false, true])
    for (let b = 0; b < TREE_BUILDS; b++) {
      const all = trees.filter((t) => t.pine === isPine && t.build === b);
      if (!all.length) continue;
      const geom = isPine ? pine(b) : broadleaf(b);
      for (const cast of [true, false]) {
        const mine = all.filter((t) => near(t) === cast);
        if (mine.length) group.add(instances(geom, mat, spotsOf(f, mine), cast));
      }
    }
  return group;
}

/** Each tree's placing and tone. */
function spotsOf(f: Field, mine: readonly TreeSpot[]): { m: THREE.Matrix4; tone: number }[] {
  return mine.map((t) => ({
    m: placed(
      t.x,
      t.y,
      groundZ(f, t.x, t.y) - 0.05,
      t.turn,
      t.leanX,
      t.leanY,
      t.size,
      0.9 + hash2(Math.floor(t.x * 10), Math.floor(t.y * 10), 77) * 0.25,
    ),
    tone: t.tone,
  }));
}

/** The grass: every tuft as an instance of one of its builds. */
export function grassOf(f: Field, tufts: readonly Tuft[]): THREE.Group {
  const group = new THREE.Group();
  const mat = painted();
  for (let b = 0; b < TUFT_BUILDS; b++) {
    const mine = tufts.filter((t) => t.build === b);
    if (!mine.length) continue;
    const spots = mine.map((t) => ({
      m: placed(t.x, t.y, groundZ(f, t.x, t.y) - 0.02, t.turn, 0, 0, t.size, 1),
      tone: t.tone,
    }));
    group.add(instances(tuft(b), mat, spots, false));
  }
  return group;
}
