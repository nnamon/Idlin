// Stand-in blows on the 3D landing, from the M1 mockup (#945): for each blow the sim resolved on
// this tick, a lit crescent swept from the striker toward what it struck, or an arrow with a
// trail for a shot, bright enough to bloom. Issue 4 of the #945 plan replaces this module.

import * as THREE from "three";
import type { Blow3 } from "./frame.ts";
import { at3, LOOK, merge, rng } from "./look.ts";

/** A flat ribbon along points, broadside to the camera, `width(t)` wide and `alpha(t)` bright. */
function ribbon(
  pts: THREE.Vector3[],
  width: (t: number) => number,
  colour: THREE.Color,
  alpha: (t: number) => number,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const cols: number[] = [];
  // Toward the viewer, along the cabinet projection.
  const view = new THREE.Vector3(0.18, 0.47, 1).normalize();
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i] as THREE.Vector3;
    const b = pts[i + 1] as THREE.Vector3;
    const t0 = i / (pts.length - 1);
    const t1 = (i + 1) / (pts.length - 1);
    const d = new THREE.Vector3().subVectors(b, a).normalize();
    let s = new THREE.Vector3().crossVectors(d, view);
    if (s.lengthSq() < 1e-6) s = new THREE.Vector3(1, 0, 0);
    s.normalize();
    const a0 = a.clone().addScaledVector(s, width(t0));
    const a1 = a.clone().addScaledVector(s, -width(t0));
    const b0 = b.clone().addScaledVector(s, width(t1));
    const b1 = b.clone().addScaledVector(s, -width(t1));
    for (const p of [a0, a1, b0, b0, a1, b1]) pos.push(p.x, p.y, p.z);
    const c0 = alpha(t0);
    const c1 = alpha(t1);
    for (const c of [c0, c0, c1, c1, c0, c1]) cols.push(colour.r * c, colour.g * c, colour.b * c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(new Array(pos.length).fill(0), 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
  return g;
}

const material = new THREE.MeshBasicMaterial({
  vertexColors: true,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
});

/**
 * This tick's blows as one additive mesh, or null for none, and where each lights the bodies
 * round it from. `tall` is a citizen's height in tiles.
 */
export function blowsOf(
  blows: readonly Blow3[],
  tall: number,
  tick: number,
): { mesh: THREE.Mesh | null; lights: THREE.Vector3[] } {
  const ribbons: THREE.BufferGeometry[] = [];
  const lights: THREE.Vector3[] = [];
  for (const b of blows) {
    const chest = tall * 0.55;
    const from = at3(b.from[0], b.from[1], b.from[2] + chest);
    const to = at3(b.to[0], b.to[1], b.to[2] + chest * 0.8);
    const dir = new THREE.Vector3().subVectors(to, from);
    const dist = dir.length();
    if (dist < 1e-4) continue;
    dir.normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const colour = b.citizen ? (b.shot ? LOOK.arrow : LOOK.blowCitizen) : LOOK.blowMonster;
    if (b.shot) {
      // An arrow most of the way there, its trail back toward the bow.
      const head = from.clone().lerp(to, 0.82);
      const tail = from.clone().lerp(to, 0.25);
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        const p = tail.clone().lerp(head, t);
        p.y += Math.sin(t * Math.PI) * dist * 0.015;
        pts.push(p);
      }
      ribbons.push(
        ribbon(
          pts,
          (t) => tall * (0.01 + t * 0.03),
          colour,
          (t) => t * t,
        ),
      );
      lights.push(head);
      continue;
    }
    // A crescent swept round the striker toward the target.
    const reach = Math.min(dist * 0.85, tall * (b.citizen ? 0.62 : 0.5));
    const centre = from.clone().addScaledVector(dir, reach * 0.35);
    const flip = b.seed % 2 ? 1 : -1;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      const ang = (t - 0.5) * 2.2 * flip;
      pts.push(
        centre
          .clone()
          .addScaledVector(dir, Math.cos(ang) * reach * 0.75)
          .addScaledVector(side, Math.sin(ang) * reach * 0.75)
          .add(new THREE.Vector3(0, (t - 0.5) * 0.3 * tall * flip, 0)),
      );
    }
    ribbons.push(
      ribbon(
        pts,
        (t) => Math.sin(t * Math.PI) * tall * (b.citizen ? 0.08 : 0.06),
        colour,
        (t) => t ** 0.7,
      ),
    );
    // Sparks at the contact.
    const rnd = rng(b.seed * 13 + tick);
    for (let s = 0; s < 7; s++) {
      const d = new THREE.Vector3(rnd() - 0.5, rnd() * 0.8, rnd() - 0.5).normalize();
      const p0 = to.clone().addScaledVector(dir, -0.1 * tall);
      const p1 = p0.clone().addScaledVector(d, tall * (0.1 + rnd() * 0.2));
      ribbons.push(
        ribbon(
          [p0, p1],
          (t) => tall * 0.008 * (1 - t),
          colour.clone().multiplyScalar(0.3),
          (t) => 1 - t,
        ),
      );
    }
    lights.push(
      to
        .clone()
        .addScaledVector(dir, -Math.min(0.5 * tall, dist * 0.5))
        .setY(to.y + 0.2 * tall),
    );
  }
  return { mesh: ribbons.length ? new THREE.Mesh(merge(ribbons), material) : null, lights };
}
