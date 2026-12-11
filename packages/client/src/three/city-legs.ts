// The city's legs (#950), from legsOf in landing/city.ts: a bearing at the hip, a plated thigh
// with a piston along it, a knee with a brass hub and the knee lamp, a shin with a plate down its
// front, the ankle, a post and a hex pad that sits into the ground in a ring of pressed earth,
// broken into slabs round it. Far legs are a tone darker. The iron's sun-lit faces are lifted a
// step towards #834's blue (#966), so the plates, the piston and the hubs show at full size.

import { CITIES, type CitySize } from "@idlin/sim";
import * as THREE from "three";
import { type Leg, legsOf, PAD } from "../landing/city.ts";
import { SHEAR } from "../landing/project.ts";
import { beam, C, GLOW, IRON_LIFT, type Kit, pipe, sunLift, type V } from "./city-kit.ts";
import { col, hash2 } from "./look.ts";

/**
 * One leg's parts, each in a kit of its own so the leg can be posed (city.ts): the thigh turns
 * at the hip, the shin and the knee at the knee, the ankle, post and pad move with the ankle,
 * and the broken earth stays on the ground. The hip's bearing stays with the hull.
 */
export interface LegParts {
  readonly thigh: Kit;
  readonly shin: Kit;
  readonly foot: Kit;
  readonly earth: Kit;
}

/** The legs into `k`, or with `parts` each leg's moving parts into its own kits (`LegParts`). */
export function buildLegs(k: Kit, size: CitySize, parts?: readonly LegParts[]): void {
  const H = CITIES[size].hull[1];
  for (const [i, l] of legsOf(size).entries()) leg(k, l, i, H, parts?.[i]);
}

/** The earth round a pad, in three tones: pressed dark, the ground's own, and dry on top. */
const EARTH = [col("#433a2c"), col("#5e5240"), col("#6c5e44")] as const;

/**
 * A hub facing the viewer at `at` (hull tiles): an iron boss standing `out` tiles south of it,
 * a brass cap on its face and a pin in the middle. The cabinet projection shows a south face at
 * its true shape, so on every leg the hub reads round, whichever way the leg's plane runs.
 */
function hub(
  k: Kit,
  at: readonly [number, number, number],
  y0: number,
  out: number,
  r: number,
  iron: THREE.Color,
  brass: THREE.Color,
): void {
  const [x, , z] = at;
  const y1 = y0 + out;
  sunLift(k.add(pipe(k.P(x, y0, z), k.P(x, y1, z), r, r, 24), iron), IRON_LIFT);
  k.add(pipe(k.P(x, y1, z), k.P(x, y1 + 0.07, z), r * 0.68, r * 0.6, 22), brass);
  k.add(
    pipe(k.P(x, y1 + 0.07, z), k.P(x, y1 + 0.13, z), r * 0.24, r * 0.2, 14),
    brass.clone().multiplyScalar(1.25),
  );
}

/**
 * The ground round a pad: the pad pressed it down and heaved it up round its rim, and the heave
 * broke into slabs tipped up against the pad, packed close, with the darker pressed earth
 * showing in the breaks between them, and a few clods thrown further out. Each slab is a solid
 * with its own sun side and shade.
 */
function brokenEarth(k: Kit, l: Leg, i: number): void {
  const [fx, fy] = l.foot;
  const n = 11;
  const at = (a: number, r: number, z: number): [number, number, number] => [
    fx + Math.cos(a) * r,
    fy + Math.sin(a) * r,
    z,
  ];
  // Uneven slabs: each break a little off its even place round the pad.
  const cut = Array.from({ length: n }, (_, j) => (Math.PI * 2 * (j + hash2(i, j, 1) * 0.5)) / n);
  for (let j = 0; j < n; j++) {
    const h = (s: number): number => hash2(i, j, s);
    const a0 = (cut[j] as number) + 0.035;
    const a1 = (cut[(j + 1) % n] as number) + (j + 1 === n ? Math.PI * 2 : 0) - 0.035;
    const r0 = PAD + 0.03;
    const r1 = PAD + 0.36 + h(3) * 0.3;
    const up = 0.12 + h(4) * 0.12;
    const mid = (a0 + a1) / 2;
    k.add(
      k.hullOf([
        at(a0, r0, up * (0.8 + h(11) * 0.2)),
        at(a1, r0, up),
        at(a0 + 0.03, r1 * (0.92 + h(12) * 0.08), 0.03),
        at(a1 - 0.03, r1 * (0.92 + h(13) * 0.08), 0.03),
        at(mid, r1 + 0.05, 0.02),
        at(a0, r0, -0.05),
        at(a1, r0, -0.05),
        at(mid, r1, -0.05),
      ]),
      EARTH[1 + Math.floor(h(5) * 2)] as THREE.Color,
    );
    // A clod thrown out past the slabs, on some of them.
    if (h(6) < 0.45) {
      const a = mid + (h(7) - 0.5) * 0.4;
      const r = r1 + 0.25 + h(8) * 0.35;
      const s = 0.05 + h(9) * 0.05;
      const [cx, cy] = at(a, r, 0);
      k.add(
        k.hullOf([
          [cx - s, cy - s * 0.7, -0.01],
          [cx + s, cy - s * 0.5, -0.01],
          [cx + s * 0.6, cy + s * 0.8, -0.01],
          [cx - s * 0.8, cy + s * 0.6, -0.01],
          [cx + s * 0.1, cy, s * 0.9],
        ]),
        EARTH[Math.floor(h(10) * 2)] as THREE.Color,
      );
    }
  }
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

function leg(k: Kit, l: Leg, i: number, H: number, parts?: LegParts): void {
  const t = l.near ? 1 : 0.72;
  const iron = C.hull.clone().multiplyScalar(t);
  const dark = C.hullDark.clone().multiplyScalar(t);
  const brass = C.brass.clone().multiplyScalar(t);
  const {
    thigh: kt,
    shin: ks,
    foot: kf,
    earth: ke,
  } = parts ?? { thigh: k, shin: k, foot: k, earth: k };
  /** The leg's iron, lifted where the sun lights it; brass, steel and earth keep their colours. */
  const plateIn =
    (into: Kit) =>
    (g: THREE.BufferGeometry, c: THREE.Color): void => {
      sunLift(into.add(g, c), IRON_LIFT);
    };
  const plate = plateIn(k);
  const plateT = plateIn(kt);
  const plateS = plateIn(ks);
  const plateF = plateIn(kf);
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
  plateF(k.hullOf(pad), dark);
  plateF(k.drum(l.foot[0], l.foot[1], 0.3, 0.4, 0.42, 0.36, 16), iron);
  plateF(beam(foot.clone().setY(0.38), ankle, s, 0.5, 0.5, 0.46, 0.46, 0.08), dark);
  // The ground pressed up round the pad, and broken into slabs round that.
  const berm = new THREE.LatheGeometry(
    [
      new THREE.Vector2(PAD * 0.95, -0.04),
      new THREE.Vector2(PAD + 0.06, 0.07),
      new THREE.Vector2(PAD + 0.28, 0.05),
      new THREE.Vector2(PAD + 0.7, 0.01),
      new THREE.Vector2(PAD + 0.95, -0.01),
    ],
    28,
  );
  berm.translate(foot.x, 0, foot.z);
  ke.add(berm, EARTH[0]);
  brokenEarth(ke, l, i);

  // The shin, with an armour plate down its front, and the ankle.
  const sw = l.middle ? 0.62 : 0.78;
  plateS(beam(knee, ankle, s, sw, 1.0, sw * 0.85, 0.72, 0.14), iron);
  const axis = new THREE.Vector3().subVectors(ankle, knee).normalize();
  let face = new THREE.Vector3().crossVectors(axis, s).normalize();
  if (face.z < 0) face = face.negate();
  const pa = knee.clone().lerp(ankle, 0.16).addScaledVector(face, 0.44);
  const pb = knee.clone().lerp(ankle, 0.66).addScaledVector(face, 0.34);
  plateS(beam(pa, pb, s, sw * 0.7, 0.12, sw * 0.6, 0.1, 0.04), iron.clone().multiplyScalar(1.12));
  plateF(k.ball(l.ankle[0], l.ankle[1], l.ankle[2], 0.32), dark);

  // The thigh, deep in its plane, with seams of plate across it.
  const [da, db] = l.middle ? [1.25, 0.95] : [1.5, 1.1];
  const wide = l.wide;
  plateT(beam(hip, knee, s, wide, da, wide * 0.9, db, 0.16), iron);
  for (const f of [0.3, 0.55, 0.8]) {
    const c = hip.clone().lerp(knee, f);
    const dir = new THREE.Vector3().subVectors(knee, hip).normalize();
    const w = wide + (wide * 0.9 - wide) * f;
    const d = da + (db - da) * f;
    plateT(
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
    plateT(pipe(a, m, 0.17, 0.17, 14), dark);
    kt.add(pipe(m, b, 0.09, 0.09, 12), C.steel.clone().multiplyScalar(t));
    plateT(k.ball(...xyz(k, a), 0.2), dark);
  }
  // The knee: a pin across the leg with a brass cap, a hub on its front facing the viewer, and
  // the knee lamp on top.
  const hw = wide / 2 + 0.12;
  plateS(
    pipe(knee.clone().addScaledVector(s, -hw), knee.clone().addScaledVector(s, hw), 0.6, 0.6, 24),
    iron,
  );
  ks.add(
    pipe(
      knee.clone().addScaledVector(s, hw),
      knee.clone().addScaledVector(s, hw + 0.08),
      0.36,
      0.3,
      20,
    ),
    brass,
  );
  hub(ks, l.knee, l.knee[1], 0.75, 0.5, iron, brass);
  const lamp = knee.clone().add(new THREE.Vector3(0, 0.82, 0));
  const lp = xyz(k, lamp);
  ks.add(
    k.block(lp[0] - 0.2, lp[1] - 0.16, lp[2] - 0.26, lp[0] + 0.2, lp[1] + 0.16, lp[2] + 0.12, 0.03),
    brass,
  );
  ks.addGlow(
    k.block(lp[0] - 0.13, lp[1] + 0.16, lp[2] - 0.18, lp[0] + 0.13, lp[1] + 0.175, lp[2] + 0.04),
    GLOW.lamp,
  );
  plateS(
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
  // The hip's bearing where the leg meets the hull, and on a near leg a hub on the hull's face
  // in front of it, as the 2D city has.
  plate(k.ball(l.hip[0], l.hip[1], l.hip[2], 0.5), dark);
  k.add(
    pipe(hip.clone().addScaledVector(s, 0.3), hip.clone().addScaledVector(s, 0.55), 0.3, 0.26, 18),
    brass,
  );
  if (l.near) {
    const y0 = Math.max(l.hip[1], H - 0.3);
    hub(k, l.hip, y0, l.hip[1] + 0.8 - y0, 0.42, iron, brass);
  }
}

/** A point in three's axes back in hull tiles (x east, y south, z up). */
function xyz(k: Kit, p: V): [number, number, number] {
  return [p.x - k.ox, p.z - k.oy, p.y];
}
