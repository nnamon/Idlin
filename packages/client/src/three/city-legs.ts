// The Sitter's six legs (#983): each hinged at a hip housing on the drum's waist, a thigh two tiles
// thick to the knee, a plated sleeve from the knee with a ram sliding out of it to the ankle, and
// a pad. Each is built parked, in parts about their own joints, so `city.ts` can pose it: the
// thigh turns about the hip, the sleeve about the knee, the ram about the ankle, and the knee's
// hub and the pad move without turning. Brass is on the knee hubs only.

import * as THREE from "three";
import { beam, C, GLOW, IRON_LIFT, type Kit, pipe, sunLift } from "./city-kit.ts";
import { M } from "./city-parts.ts";
import { col, hash2 } from "./look.ts";
import { KNEE_HUB, type P3, type SitterLeg, TAU } from "./sitter.ts";

/** One leg's kits, one a part that moves about its own joint, and the earth round its pad. */
export interface LegKits {
  readonly thigh: Kit;
  readonly knee: Kit;
  readonly sleeve: Kit;
  readonly ram: Kit;
  readonly foot: Kit;
  readonly earth: Kit;
}

const EARTH = [col("#433a2c"), col("#5e5240"), col("#6c5e44")] as const;
export const PAD = 1.3;
const THIGH_W = 2.0;

/**
 * A parked leg's sleeve, from the knee, and its ram, from the ankle: each as long as the parked
 * shin lets it be without the sleeve reaching the ankle or the ram the knee, so the ram stays in
 * the sleeve as the shin lengthens walking.
 */
export function shinOf(l: SitterLeg): { sleeve: number; ram: number } {
  const shin = Math.hypot(l.ankle[0] - l.knee[0], l.ankle[1] - l.knee[1], l.ankle[2] - l.knee[2]);
  return { sleeve: Math.min(7.2, shin - 0.6), ram: Math.min(7.4, shin - 0.15) };
}

/** Across the leg's plane (round the drum), turned to the viewer: three's axes. */
export function acrossOf(l: SitterLeg): THREE.Vector3 {
  let sx = Math.cos(l.a);
  let sy = -Math.sin(l.a);
  if (sx * 0.18 + sy <= 0) {
    sx = -sx;
    sy = -sy;
  }
  return new THREE.Vector3(sx, 0, sy);
}

/** The drum's part of a leg: the hip's housing on the waist. */
export function hipOn(body: Kit, l: SitterLeg): void {
  const t = l.near ? 1 : 0.84;
  const dark = C.hullDark.clone().multiplyScalar(t);
  const ox = Math.sin(l.a);
  const oy = Math.cos(l.a);
  const h0 = body.P(l.hip[0] - ox * 0.7, l.hip[1] - oy * 0.7, l.hip[2]);
  const h1 = body.P(l.hip[0] + ox * 0.35, l.hip[1] + oy * 0.35, l.hip[2]);
  sunLift(body.add(pipe(h0, h1, 1.15, 1.05, 28), dark), IRON_LIFT);
  body.add(
    pipe(h1, h1.clone().add(new THREE.Vector3(ox * 0.1, 0, oy * 0.1)), 0.7, 0.6, 24),
    C.steel.clone().multiplyScalar(t * 0.7),
  );
}

/** A leg's moving parts, parked, each in its own kit. */
export function buildLeg(l: SitterLeg, i: number, kits: LegKits): void {
  const t = l.near ? 1 : 0.84;
  const iron = C.hull.clone().multiplyScalar(t);
  const dark = C.hullDark.clone().multiplyScalar(t);
  const brass = C.brass.clone().multiplyScalar(t);
  const steel = C.steel.clone().multiplyScalar(t * 0.9);
  const plated = (k: Kit, g: THREE.BufferGeometry, c: THREE.Color): void => {
    sunLift(k.add(g, c), IRON_LIFT);
  };
  const s = acrossOf(l);
  const { thigh: th, knee: kn, sleeve: sl, ram: rm, foot: ft } = kits;
  const hip = th.P(...l.hip);
  const knee = th.P(...l.knee);
  const ankle = th.P(...l.ankle);

  // The thigh, deep in its plane, two tiles thick, with seams across it and the piston under it.
  const dir = new THREE.Vector3().subVectors(knee, hip).normalize();
  const [da, db] = [2.0, 1.5];
  plated(th, beam(hip, knee, s, THIGH_W, da, THIGH_W * 0.85, db, 0.2), iron);
  for (const f of [0.26, 0.5, 0.74]) {
    const c = hip.clone().lerp(knee, f);
    const w = THIGH_W * (1 - 0.15 * f);
    const d = da + (db - da) * f;
    plated(
      th,
      beam(c, c.clone().addScaledVector(dir, 0.07), s, w + 0.05, d + 0.05, w + 0.05, d + 0.05, 0.2),
      dark,
    );
  }
  let up = new THREE.Vector3().crossVectors(dir, s).normalize();
  if (up.y < 0) up = up.negate();
  if (i % 3 === 1) {
    const c = hip.clone().lerp(knee, 0.4);
    th.add(
      beam(
        c.clone().addScaledVector(up, da / 2 - 0.05),
        c
          .clone()
          .addScaledVector(dir, 1.1)
          .addScaledVector(up, da / 2 - 0.1),
        s,
        THIGH_W * 0.7,
        0.08,
        THIGH_W * 0.7,
        0.08,
        0.02,
      ),
      M.patch,
    );
  }
  {
    const side = s.clone().multiplyScalar(THIGH_W / 2 + 0.15);
    const a = hip.clone().addScaledVector(up, -1.2).add(side);
    const b = hip.clone().lerp(knee, 0.68).addScaledVector(up, -0.8).add(side);
    const m = a.clone().lerp(b, 0.55);
    plated(th, pipe(a, m, 0.22, 0.22, 14), dark);
    th.add(pipe(m, b, 0.12, 0.12, 12), steel);
    plated(
      th,
      pipe(a.clone().addScaledVector(s, -0.2), a.clone().addScaledVector(s, 0.25), 0.3, 0.3, 14),
      dark,
    );
  }

  // The knee: a pin across, a hub to the viewer with its brass cap, and the knee's lamp on it.
  const hw = THIGH_W / 2 + 0.12;
  const pin = KNEE_HUB - 0.03;
  plated(
    kn,
    pipe(knee.clone().addScaledVector(s, -hw), knee.clone().addScaledVector(s, hw), pin, pin, 28),
    iron,
  );
  const face = knee.clone().addScaledVector(s, hw);
  kn.add(pipe(face, face.clone().addScaledVector(s, 0.12), 0.58, 0.5, 24), brass);
  kn.add(
    pipe(
      face.clone().addScaledVector(s, 0.12),
      face.clone().addScaledVector(s, 0.2),
      0.24,
      0.2,
      14,
    ),
    brass.clone().multiplyScalar(1.2),
  );
  {
    const g = new THREE.CylinderGeometry(0.13, 0.13, 0.08, 12);
    g.rotateX(Math.PI / 2);
    g.lookAt(s);
    const p = face.clone().addScaledVector(s, 0.22);
    g.translate(p.x, p.y, p.z);
    kn.addGlow(g, GLOW.lamp);
  }

  // The sleeve from the knee: plated, a band at its mouth, a face plate down its front.
  const axis = new THREE.Vector3().subVectors(ankle, knee).normalize();
  const { sleeve, ram } = shinOf(l);
  const mouth = knee.clone().addScaledVector(axis, sleeve);
  const sw = 1.0;
  plated(sl, beam(knee, mouth, s, sw, 1.15, sw * 0.86, 0.92, 0.15), iron);
  plated(
    sl,
    beam(
      mouth.clone().addScaledVector(axis, -0.18),
      mouth.clone().addScaledVector(axis, 0.12),
      s,
      sw * 0.95,
      1.02,
      sw * 0.95,
      1.02,
      0.06,
    ),
    dark,
  );
  let front = new THREE.Vector3().crossVectors(axis, s).normalize();
  if (front.z < 0) front = front.negate();
  plated(
    sl,
    beam(
      knee.clone().lerp(mouth, 0.14).addScaledVector(front, 0.52),
      knee.clone().lerp(mouth, 0.72).addScaledVector(front, 0.42),
      s,
      sw * 0.72,
      0.13,
      sw * 0.6,
      0.11,
      0.04,
    ),
    iron.clone().multiplyScalar(1.12),
  );

  // The ram, from the ankle up into the sleeve, and the ankle's ball.
  rm.add(pipe(ankle, ankle.clone().addScaledVector(axis, -ram), 0.28, 0.28, 16), steel);
  plated(rm, rm.ball(l.ankle[0], l.ankle[1], l.ankle[2], 0.42), dark);

  // The pad and the post up to the ankle, with three toes.
  const z0 = l.lift;
  const pad: P3[] = [];
  for (let j = 0; j < 6; j++) {
    const a = (TAU * j) / 6 + 0.25;
    pad.push([l.foot[0] + PAD * Math.cos(a), l.foot[1] + PAD * Math.sin(a), z0 - 0.06]);
    pad.push([l.foot[0] + PAD * 0.8 * Math.cos(a), l.foot[1] + PAD * 0.8 * Math.sin(a), z0 + 0.4]);
  }
  plated(ft, ft.hullOf(pad), dark);
  plated(ft, ft.drum(l.foot[0], l.foot[1], z0 + 0.4, z0 + 0.52, 0.58, 0.48, 18), iron);
  for (let j = 0; j < 3; j++) {
    const a = (TAU * j) / 3 + l.a;
    ft.add(
      beam(
        ft.P(l.foot[0] + Math.cos(a) * 0.5, l.foot[1] + Math.sin(a) * 0.5, z0 + 0.45),
        ft.P(l.foot[0] + Math.cos(a) * (PAD + 0.2), l.foot[1] + Math.sin(a) * (PAD + 0.2), z0),
        new THREE.Vector3(0, 1, 0),
        0.22,
        0.14,
        0.12,
        0.1,
        0.03,
      ),
      dark,
    );
  }
  plated(
    ft,
    beam(ft.P(l.foot[0], l.foot[1], z0 + 0.5), ankle, s, 0.6, 0.6, 0.54, 0.54, 0.08),
    dark,
  );

  brokenEarth(kits.earth, l, i);
}

/** The earth broken round a parked pad: a low berm and clods thrown up round it. */
function brokenEarth(k: Kit, l: SitterLeg, i: number): void {
  const foot = k.P(l.foot[0], l.foot[1], 0);
  const berm = new THREE.LatheGeometry(
    [
      new THREE.Vector2(PAD * 0.95, -0.04),
      new THREE.Vector2(PAD + 0.07, 0.08),
      new THREE.Vector2(PAD + 0.3, 0.05),
      new THREE.Vector2(PAD + 0.8, 0.01),
      new THREE.Vector2(PAD + 1.05, -0.01),
    ],
    28,
  );
  berm.translate(foot.x, 0, foot.z);
  k.add(berm, EARTH[0]);
  const n = 11;
  for (let j = 0; j < n; j++) {
    const h = (q: number): number => hash2(i, j, q);
    const a0 = (TAU * (j + h(1) * 0.4)) / n;
    const a1 = (TAU * (j + 0.85 + h(2) * 0.1)) / n;
    const r0 = PAD + 0.04;
    const r1 = PAD + 0.4 + h(3) * 0.35;
    const up = 0.12 + h(4) * 0.12;
    const at = (a: number, r: number, z: number): P3 => [
      l.foot[0] + Math.cos(a) * r,
      l.foot[1] + Math.sin(a) * r,
      z,
    ];
    k.add(
      k.hullOf([
        at(a0, r0, up * 0.85),
        at(a1, r0, up),
        at(a0, r1, 0.03),
        at(a1, r1, 0.03),
        at(a0, r0, -0.05),
        at(a1, r0, -0.05),
        at((a0 + a1) / 2, r1, -0.05),
      ]),
      EARTH[1 + Math.floor(h(5) * 2)] as THREE.Color,
    );
  }
}
