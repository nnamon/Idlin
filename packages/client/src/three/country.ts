// Stand-ins for the country on the 3D landing, from the M1 mockup (#945): woods as clumps of
// round-crowned and pine trees, rock as boulders and crags, and the places the sim lays. Issue 6
// of the #945 plan replaces this module.

import * as THREE from "three";
import type { Stand3 } from "./frame.ts";
import { type Field, groundZ } from "./ground.ts";
import {
  at3,
  box,
  col,
  fbm,
  glowing,
  hash2,
  LOOK,
  merge,
  painted,
  rng,
  rod,
  smooth,
  tint,
} from "./look.ts";

function tree(
  x: number,
  y: number,
  z: number,
  size: number,
  dark: boolean,
  seed: number,
): THREE.BufferGeometry[] {
  const rnd = rng(seed);
  const out: THREE.BufferGeometry[] = [];
  const lean = new THREE.Vector3((rnd() - 0.5) * 0.35, 1, (rnd() - 0.5) * 0.35).normalize();
  const tall = size * (dark ? 2.6 : 1.9);
  const base = at3(x, y, z - 0.1);
  const top = base.clone().addScaledVector(lean, tall * 0.62);
  out.push(tint(rod(base, top, 0.11 * size, 0.06 * size, 8), col(LOOK.trunk)));
  if (dark) {
    const tiers = 3 + Math.floor(rnd() * 2);
    const tone = col(LOOK.pine[Math.floor(rnd() * LOOK.pine.length)] as string);
    for (let i = 0; i < tiers; i++) {
      const k = i / tiers;
      const hgt = size * 0.9;
      const g = new THREE.ConeGeometry(size * (0.85 - k * 0.55), hgt, 12, 1);
      g.rotateY(rnd() * 3);
      const c = base.clone().addScaledVector(lean, tall * (0.32 + k * 0.5) + hgt / 2);
      g.translate(c.x, c.y, c.z);
      out.push(tint(g, tone.clone().multiplyScalar(0.9 + k * 0.2)));
    }
  } else {
    const blobs = 3 + Math.floor(rnd() * 3);
    const tone = col(LOOK.leaf[Math.floor(rnd() * LOOK.leaf.length)] as string);
    for (let i = 0; i < blobs; i++) {
      const r = size * (0.32 + rnd() * 0.26);
      const g = smooth(new THREE.IcosahedronGeometry(r, 2));
      const p = g.getAttribute("position") as THREE.BufferAttribute;
      for (let v = 0; v < p.count; v++) {
        const s = 1 + (hash2(v, i, seed) - 0.5) * 0.25;
        p.setXYZ(v, p.getX(v) * s, p.getY(v) * s * 0.85, p.getZ(v) * s);
      }
      g.computeVertexNormals();
      const ang = rnd() * Math.PI * 2;
      const off = i === 0 ? 0 : size * (0.3 + rnd() * 0.25);
      const c = top
        .clone()
        .add(
          new THREE.Vector3(Math.cos(ang) * off, (rnd() - 0.3) * size * 0.45, Math.sin(ang) * off),
        );
      g.translate(c.x, c.y, c.z);
      out.push(tint(g, tone.clone().multiplyScalar(0.88 + rnd() * 0.24)));
    }
  }
  return out;
}

function rock(
  x: number,
  y: number,
  z: number,
  size: number,
  seed: number,
  flat = 0.7,
): THREE.BufferGeometry {
  const rnd = rng(seed);
  const g = smooth(new THREE.IcosahedronGeometry(size, 1));
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const sx = 0.8 + rnd() * 0.6;
  const sz = 0.8 + rnd() * 0.6;
  for (let v = 0; v < p.count; v++) {
    const k =
      1 + (hash2(Math.round(p.getX(v) * 100), Math.round(p.getZ(v) * 100), seed) - 0.5) * 0.4;
    p.setXYZ(
      v,
      p.getX(v) * sx * k,
      Math.max(-0.3 * size, p.getY(v) * flat * k),
      p.getZ(v) * sz * k,
    );
  }
  g.computeVertexNormals();
  g.rotateY(rnd() * Math.PI);
  g.translate(x, z + size * 0.15, y);
  return tint(g, col(LOOK.rock[Math.floor(rnd() * LOOK.rock.length)] as string));
}

/** A crag: a tapered, leaning stone pillar, its top broken. */
function crag(x: number, y: number, z: number, tall: number, seed: number): THREE.BufferGeometry {
  const rnd = rng(seed);
  const sides = 7 + Math.floor(rnd() * 4);
  const r = 0.35 + rnd() * 0.3 + tall * 0.08;
  const g = new THREE.CylinderGeometry(r * (0.45 + rnd() * 0.25), r, tall, sides, 3);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  for (let v = 0; v < p.count; v++) {
    const k =
      1 +
      (hash2(
        Math.round(p.getX(v) * 50),
        Math.round(p.getY(v) * 50) + Math.round(p.getZ(v) * 50) * 7,
        seed,
      ) -
        0.5) *
        0.3;
    const top = p.getY(v) > tall / 2 - 0.01 ? (hash2(v, seed, 3) - 0.5) * 0.5 : 0;
    p.setXYZ(v, p.getX(v) * k, p.getY(v) + top, p.getZ(v) * k);
  }
  const s = smooth(g);
  s.translate(0, tall / 2 - 0.2, 0);
  s.rotateZ((rnd() - 0.5) * 0.18);
  s.rotateX((rnd() - 0.5) * 0.18);
  s.rotateY(rnd() * Math.PI);
  s.translate(x, z, y);
  return tint(s, col(LOOK.rock[Math.floor(rnd() * LOOK.rock.length)] as string));
}

function mesh(geoms: THREE.BufferGeometry[], mat: THREE.Material): THREE.Mesh | null {
  if (!geoms.length) return null;
  const m = new THREE.Mesh(merge(geoms), mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** The woods, the rock and the country's trees, which hold still for the whole landing. */
export function countryOf(stand: Stand3, f: Field): THREE.Group {
  const group = new THREE.Group();
  const trees: THREE.BufferGeometry[] = [];
  const rocks: THREE.BufferGeometry[] = [];
  const taken = new Set<string>();
  // Woods: a tree or two a wooded tile, jittered, in clumps of mixed size.
  for (let j = 0; j < f.h; j++)
    for (let i = 0; i < f.w; i++) {
      const t = f.terrain[j * f.w + i];
      if (t !== "tree" && t !== "dark_tree") continue;
      const tx = i + f.x0;
      const ty = j + f.y0;
      const n = hash2(tx, ty, 7) < 0.55 ? 1 : 2;
      for (let k = 0; k < n; k++) {
        const hx = tx + 0.15 + hash2(tx, ty, 11 + k) * 0.7;
        const hy = ty + 0.15 + hash2(tx, ty, 13 + k) * 0.7;
        const size =
          0.7 + hash2(tx, ty, 17 + k) * 0.75 + (fbm(tx * 0.3, ty * 0.3, 9, 2) - 0.5) * 0.6;
        trees.push(
          ...tree(
            hx,
            hy,
            groundZ(f, hx, hy),
            Math.max(0.5, size),
            t === "dark_tree",
            tx * 7919 + ty * 104729 + k,
          ),
        );
      }
      taken.add(`${tx},${ty}`);
    }
  for (const s of [...stand.scenery, ...stand.countryTrees]) {
    const z = groundZ(f, s.x, s.y);
    const seed = Math.floor(s.x * 131 + s.y * 977 + s.build);
    if (s.kind === "tree" || s.kind === "dark_tree") {
      if (taken.has(`${Math.floor(s.x)},${Math.floor(s.y)}`)) continue;
      trees.push(...tree(s.x, s.y, z, 0.8 + (seed % 7) * 0.08, s.kind === "dark_tree", seed));
    } else if (s.kind === "rock") rocks.push(rock(s.x, s.y, z, 0.55 + (seed % 5) * 0.12, seed));
    else if (s.kind === "stone") rocks.push(rock(s.x, s.y, z, 0.22 + (seed % 3) * 0.05, seed));
  }
  // Crags along each rock run, tallest where the run is thickest, with boulders round them.
  for (let j = 2; j < f.h - 2; j++)
    for (let i = 2; i < f.w - 2; i++) {
      if (f.terrain[j * f.w + i] !== "rock") continue;
      const tx = i + f.x0;
      const ty = j + f.y0;
      let deep = 0;
      for (let dj = -2; dj <= 2; dj++)
        for (let di = -2; di <= 2; di++) if (f.terrain[(j + dj) * f.w + i + di] === "rock") deep++;
      const hx = tx + 0.5 + (hash2(tx, ty, 29) - 0.5) * 0.7;
      const hy = ty + 0.5 + (hash2(tx, ty, 31) - 0.5) * 0.7;
      const z = groundZ(f, hx, hy);
      const cl = fbm(tx * 0.35, ty * 0.35, 51, 2);
      if (deep >= 12 && hash2(tx, ty, 23) < 0.16 + cl * 0.2)
        rocks.push(
          crag(hx, hy, z, (0.8 + hash2(tx, ty, 37) * 1.6) * (deep / 25) * 2.2, tx * 31 + ty * 7),
        );
      else if (hash2(tx, ty, 41) < 0.22)
        rocks.push(rock(hx, hy, z, 0.35 + hash2(tx, ty, 43) * 0.45, tx * 17 + ty * 3, 0.6));
    }
  for (const m of [mesh(trees, painted()), mesh(rocks, painted())]) if (m) group.add(m);
  return group;
}

/** The places the sim lays: dens, chests (open or shut), shrines, seams, heaps and wrecks. */
export function placesOf(stand: Stand3, f: Field, opened: ReadonlySet<number>): THREE.Group {
  const group = new THREE.Group();
  const parts: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];
  for (const p of stand.places) {
    const z = groundZ(f, p.x, p.y);
    const seed = Math.floor(p.x * 37 + p.y * 101);
    const rnd = rng(seed);
    switch (p.kind) {
      case "den": {
        // A low mound of dark rock with a black mouth toward the viewer.
        const g = new THREE.SphereGeometry(1.25, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
        g.scale(1.2, 0.7, 1);
        g.translate(p.x, z - 0.05, p.y - 0.4);
        parts.push(tint(g, col("#4c4440")));
        const mouth = new THREE.CircleGeometry(0.5, 12, 0, Math.PI);
        mouth.translate(p.x, z + 0.02, p.y + 0.55);
        parts.push(tint(mouth, col("#0c0a0e")));
        for (let k = 0; k < 4; k++)
          parts.push(
            rock(
              p.x + (rnd() - 0.5) * 2.6,
              p.y + (rnd() - 0.5) * 1.6,
              z,
              0.35 + rnd() * 0.3,
              seed + k,
            ),
          );
        break;
      }
      case "chest":
      case "chest-open": {
        parts.push(
          tint(box(p.x - 0.28, z, p.y - 0.18, p.x + 0.28, z + 0.32, p.y + 0.18), col("#6a4426")),
        );
        parts.push(
          tint(
            box(p.x - 0.3, z + 0.12, p.y - 0.2, p.x + 0.3, z + 0.17, p.y + 0.2),
            col(LOOK.brass),
          ),
        );
        if (p.kind === "chest" && !opened.has(p.chest))
          glow.push(
            tint(box(p.x - 0.06, z + 0.2, p.y + 0.18, p.x + 0.06, z + 0.28, p.y + 0.21), LOOK.lamp),
          );
        break;
      }
      case "shrine": {
        parts.push(
          tint(rod(at3(p.x, p.y, z), at3(p.x, p.y, z + 1.4), 0.32, 0.22, 12), col("#8c867a")),
        );
        const orb = smooth(new THREE.IcosahedronGeometry(0.18, 2));
        orb.translate(p.x, z + 1.6, p.y);
        glow.push(tint(orb, new THREE.Color(0.55, 0.85, 0.95)));
        break;
      }
      case "seam":
        for (let k = 0; k < 3; k++)
          parts.push(rock(p.x + (k - 1) * 0.45, p.y, z, 0.45, seed + k, 0.9));
        break;
      case "heap":
        for (let k = 0; k < 5; k++) {
          const g = box(-0.2, 0, -0.12, 0.2, 0.12, 0.12);
          g.rotateY(rnd() * 3);
          g.rotateZ((rnd() - 0.5) * 0.6);
          g.translate(p.x + (rnd() - 0.5) * 0.7, z + rnd() * 0.2, p.y + (rnd() - 0.5) * 0.5);
          parts.push(tint(g, col(k % 2 ? "#5a5650" : "#6e4e34")));
        }
        break;
      case "wreck":
        for (let k = 0; k < 4; k++) {
          const g = box(-0.6, 0, -0.06, 0.6, 0.08, 0.06);
          g.rotateY(rnd() * 3);
          g.rotateX((rnd() - 0.5) * 0.4);
          g.translate(p.x + (rnd() - 0.5) * 1.2, z + 0.05 + k * 0.05, p.y + (rnd() - 0.5) * 0.8);
          parts.push(tint(g, col("#5e4632")));
        }
        break;
      default:
        break;
    }
  }
  const m = mesh(parts, painted());
  if (m) group.add(m);
  if (glow.length) group.add(new THREE.Mesh(merge(glow), glowing()));
  return group;
}
