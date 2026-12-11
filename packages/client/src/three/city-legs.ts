// The city's legs (#950), from legsOf in landing/city.ts: a bearing at the hip, a plated thigh
// with a piston along it, a knee with a brass hub and the knee lamp, a shin with a plate down its
// front, the ankle, a post and a hex pad that sits into the ground in a ring of pressed earth.
// Far legs are a tone darker.

import type { CitySize } from "@idlin/sim";
import * as THREE from "three";
import { type Leg, legsOf, PAD } from "../landing/city.ts";
import { SHEAR } from "../landing/project.ts";
import { beam, C, GLOW, type Kit, pipe, type V } from "./city-kit.ts";
import { hash2 } from "./look.ts";

export function buildLegs(k: Kit, size: CitySize): void {
  for (const [i, l] of legsOf(size).entries()) leg(k, l, i);
}

/** The leg's across axis in three's axes: square to the line from hip to foot, turned to the viewer. */
function across(l: Leg): V {
  const hx = l.foot[0] - l.hip[0];
  const hy = l.foot[1] - l.hip[1];
  let sx = hy;
  let sy = -hx;
  const len = Math.hypot(sx, sy) || 1;
  sx /= len;
  sy /= len;
  if (sx * SHEAR + sy <= 0) {
    sx = -sx;
    sy = -sy;
  }
  return new THREE.Vector3(sx, 0, sy);
}

function leg(k: Kit, l: Leg, i: number): void {
  const t = l.near ? 1 : 0.72;
  const iron = C.hull.clone().multiplyScalar(t);
  const dark = C.hullDark.clone().multiplyScalar(t);
  const brass = C.brass.clone().multiplyScalar(t);
  const s = across(l);
  const hip = k.P(...l.hip);
  const knee = k.P(...l.knee);
  const ankle = k.P(...l.ankle);
  const foot = k.P(l.foot[0], l.foot[1], 0);

  // The pad, sitting a little into the ground, and the post from it up to the ankle.
  const pad: [number, number, number][] = [];
  for (let j = 0; j < 6; j++) {
    const a = (Math.PI * 2 * j) / 6 + 0.25;
    pad.push([l.foot[0] + PAD * Math.cos(a), l.foot[1] + PAD * Math.sin(a), -0.06]);
    pad.push([l.foot[0] + PAD * 0.84 * Math.cos(a), l.foot[1] + PAD * 0.84 * Math.sin(a), 0.3]);
  }
  k.add(k.hullOf(pad), dark);
  k.add(k.drum(l.foot[0], l.foot[1], 0.3, 0.4, 0.42, 0.36, 16), iron);
  k.add(beam(foot.clone().setY(0.38), ankle, s, 0.5, 0.5, 0.46, 0.46, 0.08), dark);
  // The ground pressed up round the pad, and cracks running out from it.
  const berm = new THREE.LatheGeometry(
    [
      new THREE.Vector2(PAD * 0.95, -0.04),
      new THREE.Vector2(PAD + 0.06, 0.07),
      new THREE.Vector2(PAD + 0.28, 0.05),
      new THREE.Vector2(PAD + 0.7, -0.005),
    ],
    28,
  );
  berm.translate(foot.x, 0, foot.z);
  k.add(berm, C.earth);
  for (let j = 0; j < 6; j++) {
    const a = (Math.PI * 2 * (j + hash2(i, j, 5) * 0.6)) / 6;
    const r0 = PAD + 0.25;
    const r1 = PAD + 0.7 + hash2(i, j, 6) * 0.6;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const w = 0.05;
    const [fx, fy] = l.foot;
    k.add(
      k.hullOf([
        [fx + ca * r0 - sa * w, fy + sa * r0 + ca * w, 0.004],
        [fx + ca * r0 + sa * w, fy + sa * r0 - ca * w, 0.004],
        [fx + ca * r1, fy + sa * r1, 0.004],
        [fx + ca * r0 - sa * w, fy + sa * r0 + ca * w, 0.02],
        [fx + ca * r0 + sa * w, fy + sa * r0 - ca * w, 0.02],
        [fx + ca * r1, fy + sa * r1, 0.012],
      ]),
      C.crack,
    );
  }

  // The shin, with an armour plate down its front, and the ankle.
  const sw = l.middle ? 0.62 : 0.78;
  k.add(beam(knee, ankle, s, sw, 1.0, sw * 0.85, 0.72, 0.14), iron);
  const axis = new THREE.Vector3().subVectors(ankle, knee).normalize();
  let face = new THREE.Vector3().crossVectors(axis, s).normalize();
  if (face.z < 0) face = face.negate();
  const pa = knee.clone().lerp(ankle, 0.16).addScaledVector(face, 0.44);
  const pb = knee.clone().lerp(ankle, 0.66).addScaledVector(face, 0.34);
  k.add(beam(pa, pb, s, sw * 0.7, 0.12, sw * 0.6, 0.1, 0.04), iron.clone().multiplyScalar(1.12));
  k.add(k.ball(l.ankle[0], l.ankle[1], l.ankle[2], 0.32), dark);

  // The thigh, deep in its plane, with seams of plate across it.
  const [da, db] = l.middle ? [1.25, 0.95] : [1.5, 1.1];
  const wide = l.wide;
  k.add(beam(hip, knee, s, wide, da, wide * 0.9, db, 0.16), iron);
  for (const f of [0.3, 0.55, 0.8]) {
    const c = hip.clone().lerp(knee, f);
    const dir = new THREE.Vector3().subVectors(knee, hip).normalize();
    const w = wide + (wide * 0.9 - wide) * f;
    const d = da + (db - da) * f;
    k.add(
      beam(
        c,
        c.clone().addScaledVector(dir, 0.06),
        s,
        w + 0.04,
        d + 0.04,
        w + 0.04,
        d + 0.04,
        0.16,
      ),
      dark,
    );
  }
  // The piston along the thigh's near side, from a lug under the hip to the knee.
  {
    const dir = new THREE.Vector3().subVectors(knee, hip).normalize();
    let low = new THREE.Vector3().crossVectors(dir, s).normalize();
    if (low.y > 0) low = low.negate();
    const side = s.clone().multiplyScalar(wide / 2 + 0.16);
    const a = hip
      .clone()
      .addScaledVector(low, 0.85)
      .add(side)
      .add(new THREE.Vector3(0, -0.3, 0));
    const b = hip.clone().lerp(knee, 0.82).addScaledVector(low, 0.6).add(side);
    const m = a.clone().lerp(b, 0.5);
    k.add(pipe(a, m, 0.17, 0.17, 14), dark);
    k.add(pipe(m, b, 0.09, 0.09, 12), C.steel.clone().multiplyScalar(t));
    k.add(k.ball(...xyz(k, a), 0.2), dark);
  }
  // The knee: a hub across the leg with a brass cap, and the knee lamp on top.
  const hw = wide / 2 + 0.12;
  k.add(
    pipe(knee.clone().addScaledVector(s, -hw), knee.clone().addScaledVector(s, hw), 0.6, 0.6, 24),
    iron,
  );
  k.add(
    pipe(
      knee.clone().addScaledVector(s, hw),
      knee.clone().addScaledVector(s, hw + 0.08),
      0.36,
      0.3,
      20,
    ),
    brass,
  );
  const lamp = knee.clone().add(new THREE.Vector3(0, 0.82, 0));
  const lp = xyz(k, lamp);
  k.add(
    k.block(lp[0] - 0.2, lp[1] - 0.16, lp[2] - 0.26, lp[0] + 0.2, lp[1] + 0.16, lp[2] + 0.12, 0.03),
    brass,
  );
  k.addGlow(
    k.block(lp[0] - 0.13, lp[1] + 0.16, lp[2] - 0.18, lp[0] + 0.13, lp[1] + 0.175, lp[2] + 0.04),
    GLOW.lamp,
  );
  k.add(
    k.block(
      lp[0] - 0.23,
      lp[1] - 0.19,
      lp[2] + 0.12,
      lp[0] + 0.23,
      lp[1] + 0.19,
      lp[2] + 0.18,
      0.02,
    ),
    dark,
  );
  // The hip's bearing where the leg meets the hull.
  k.add(k.ball(l.hip[0], l.hip[1], l.hip[2], 0.5), dark);
  k.add(
    pipe(hip.clone().addScaledVector(s, 0.3), hip.clone().addScaledVector(s, 0.55), 0.3, 0.26, 18),
    brass,
  );
}

/** A point in three's axes back in hull tiles (x east, y south, z up). */
function xyz(k: Kit, p: V): [number, number, number] {
  return [p.x - k.ox, p.z - k.oy, p.y];
}
