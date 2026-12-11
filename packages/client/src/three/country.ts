// The country on the 3D landing and the places the sim lays on it. The country (#951): woods,
// outcrops of rock, boulders and grass, laid by layout.ts and built by woods.ts and rock.ts.

import * as THREE from "three";
import { denObject } from "./den.ts";
import type { Stand3 } from "./frame.ts";
import { type Field, groundZ } from "./ground.ts";
import { type Boulder, layCountry } from "./layout.ts";
import {
  at3,
  box,
  col,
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
import { rockOf } from "./rock.ts";
import { grassOf, woodsOf } from "./woods.ts";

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

function mesh(geoms: THREE.BufferGeometry[], mat: THREE.Material): THREE.Mesh | null {
  if (!geoms.length) return null;
  const m = new THREE.Mesh(merge(geoms), mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** The woods, the rock and the grass, which hold still for the whole landing. */
export function countryOf(stand: Stand3, f: Field): THREE.Group {
  const group = new THREE.Group();
  const laid = layCountry(f, stand.places);
  // The stepping stones at the fords, where the 2D frame lays them.
  const fords: Boulder[] = stand.scenery
    .filter((s) => s.kind === "stone")
    .map((s, k) => ({
      x: s.x,
      y: s.y,
      size: 0.16 + (s.build % 3) * 0.03,
      seed: 9000 + k,
      group: -1 - k,
    }));
  group.add(woodsOf(f, laid.trees), grassOf(f, laid.tufts));
  const rocks = rockOf(f, laid.bodies, laid.pieces, [...laid.boulders, ...fords]);
  if (rocks) group.add(rocks);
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
        // Its own model (den.ts), scaled to a citizen's height by the landing each frame.
        const d = denObject(seed);
        d.position.copy(at3(p.x, p.y, z));
        group.add(d);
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
