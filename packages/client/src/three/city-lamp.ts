// The Sitter's lamp (#983): a banded iron flue tower two tiles east of the drum's middle, its
// gallery at 15 with the winch under the rail, the lantern of brass and glass to a cap at 18, the
// mast to 20, and four flues round the tower's foot. From mockup A, set on mockup C's dome.

import * as THREE from "three";
import { beam, C, GLOW, IRON_LIFT, type Kit, pipe, sunLift } from "./city-kit.ts";
import { domeZ, GALLERY_R, TAU, TOWER, WINCH_HOOK, Z } from "./sitter.ts";

/** The flues round the tower's foot: angle from due south, and the height each stands to. */
export const FLUES: readonly (readonly [number, number])[] = [
  [100 * (Math.PI / 180), 14.0],
  [160 * (Math.PI / 180), 13.6],
  [215 * (Math.PI / 180), 14.2],
  [268 * (Math.PI / 180), 13.8],
];
const FLUE_R = 2.55;

/** Where a flue stands, in hull tiles. */
export const flueAt = (a: number): [number, number] => [
  TOWER.x + Math.sin(a) * FLUE_R,
  TOWER.y + Math.cos(a) * FLUE_R,
];

/** The lantern's radius. */
const LANTERN_R = 1.5;

export function buildLamp(k: Kit): void {
  const { x: tx, y: ty, foot, top } = TOWER;
  const z0 = Z.f3;
  const collar = Z.gallery - 0.55;
  // The tower: plate rings, narrowing, banded, from the terrace's floor through the dome.
  const rings = 7;
  for (let i = 0; i < rings; i++) {
    const za = z0 + ((collar - z0) * i) / rings;
    const zb = z0 + ((collar - z0) * (i + 1)) / rings;
    const ra = foot + ((top - foot) * i) / rings;
    const rb = foot + ((top - foot) * (i + 1)) / rings;
    sunLift(
      k.add(
        k.drum(tx, ty, za, zb, ra, rb, 28),
        i % 2 ? C.hull : C.hull.clone().multiplyScalar(0.9),
      ),
      IRON_LIFT,
    );
    k.add(
      k.drum(tx, ty, zb - 0.05, zb + 0.05, rb + 0.05, rb + 0.05, 28),
      i === 3 ? C.brassDark : C.seam,
    );
  }
  // Hatches on its south face: a door onto the terrace and a lit hatch higher up.
  for (const [z, h, lit] of [
    [z0, 1.25, true],
    [12.6, 0.6, true],
    [13.6, 0.45, false],
  ] as const) {
    const r = foot + ((top - foot) * (z - z0)) / (collar - z0);
    k.add(
      k.block(tx - 0.4, ty + r - 0.12, z, tx + 0.4, ty + r + 0.1, z + h + 0.1, 0.02),
      C.brassDark,
    );
    if (lit)
      k.addGlow(
        k.block(tx - 0.28, ty + r + 0.1, z + 0.05, tx + 0.28, ty + r + 0.12, z + h),
        GLOW.furnace.clone().multiplyScalar(0.8),
      );
    else
      k.add(
        k.block(tx - 0.28, ty + r + 0.1, z + 0.05, tx + 0.28, ty + r + 0.12, z + h),
        C.hullDark,
      );
  }
  // The flues round its foot, banded, soot-capped, stayed to the tower.
  for (const [a, h] of FLUES) {
    const [fx, fy] = flueAt(a);
    const g = domeZ(fx, fy) - 0.1;
    sunLift(k.add(k.drum(fx, fy, g, h, 0.3, 0.26, 14), C.hullDark), IRON_LIFT);
    k.add(k.drum(fx, fy, g, g + 0.3, 0.44, 0.36, 14), C.hullDark);
    for (let z = g + 0.8; z < h - 0.3; z += 0.9)
      k.add(k.drum(fx, fy, z, z + 0.07, 0.32, 0.31, 14), C.brassDark);
    k.add(k.drum(fx, fy, h, h + 0.12, 0.36, 0.38, 14), C.soot);
    const tr = top + 0.1;
    k.add(
      pipe(
        k.P(fx, fy, h - 0.6),
        k.P(tx + Math.sin(a) * tr, ty + Math.cos(a) * tr, h - 1.4),
        0.03,
        0.03,
        4,
      ),
      C.hullDark,
    );
  }
  // The collar under the gallery, flared, and the brackets out to the gallery's edge.
  k.add(k.drum(tx, ty, collar, collar + 0.4, top, 1.75, 28), C.soot);
  k.add(k.drum(tx, ty, Z.gallery - 0.14, Z.gallery, GALLERY_R, GALLERY_R, 36), C.towerBand);
  k.add(
    k.drum(tx, ty, Z.gallery - 0.22, Z.gallery - 0.14, GALLERY_R - 0.05, GALLERY_R, 36),
    C.brassDark,
  );
  for (let a = 0; a < 8; a++) {
    const t = (a / 8) * TAU + 0.2;
    k.add(
      beam(
        k.P(tx + Math.cos(t) * top, ty + Math.sin(t) * top, collar - 0.9),
        k.P(
          tx + Math.cos(t) * (GALLERY_R - 0.2),
          ty + Math.sin(t) * (GALLERY_R - 0.2),
          Z.gallery - 0.16,
        ),
        new THREE.Vector3(-Math.sin(t), 0, Math.cos(t)),
        0.1,
        0.14,
        0.08,
        0.12,
        0.02,
      ),
      C.hullDark,
    );
  }
  // The rail round the gallery.
  for (let a = 0; a < 18; a++) {
    const t = (a / 18) * TAU;
    const px = tx + Math.cos(t) * (GALLERY_R - 0.08);
    const py = ty + Math.sin(t) * (GALLERY_R - 0.08);
    k.add(
      k.block(px - 0.025, py - 0.025, Z.gallery, px + 0.025, py + 0.025, Z.gallery + 0.5),
      C.hullDark,
    );
  }
  const ring = new THREE.TorusGeometry(GALLERY_R - 0.08, 0.04, 6, 40);
  ring.rotateX(Math.PI / 2);
  const rp = k.P(tx, ty, Z.gallery + 0.5);
  ring.translate(rp.x, rp.y, rp.z);
  k.add(ring, C.brass);
  // The winch: a drum on brackets under the gallery's east rail, its line up over a sheave on
  // the rail and down past the drum's east side.
  {
    const wx = tx + 1.55;
    const wz = Z.gallery - 0.75;
    const axis = new THREE.Vector3(0, 0, 1);
    const drum = new THREE.CylinderGeometry(0.42, 0.42, 0.9, 18);
    drum.rotateX(Math.PI / 2);
    const dp = k.P(wx, ty, wz);
    drum.translate(dp.x, dp.y, dp.z);
    sunLift(k.add(drum, C.hullDark), IRON_LIFT);
    for (const s of [-0.5, 0.5]) {
      const cheek = new THREE.CylinderGeometry(0.55, 0.55, 0.06, 18);
      cheek.rotateX(Math.PI / 2);
      const cp = k.P(wx, ty + s, wz);
      cheek.translate(cp.x, cp.y, cp.z);
      k.add(cheek, C.brassDark);
      k.add(
        beam(k.P(tx + top, ty + s, wz - 0.4), k.P(wx, ty + s, wz), axis, 0.1, 0.1, 0.1, 0.1, 0.02),
        C.hullDark,
      );
    }
    // The hook block hangs at WINCH_HOOK, where live.ts draws the line to a winched body.
    const [hx, hy, hz] = WINCH_HOOK;
    const sx = hx - 0.2;
    const sheave = new THREE.TorusGeometry(0.2, 0.05, 6, 14);
    const sp = k.P(sx, hy, Z.gallery + 0.62);
    sheave.translate(sp.x, sp.y, sp.z);
    k.add(sheave, C.brass);
    k.add(pipe(k.P(wx + 0.3, ty, wz + 0.3), k.P(sx, hy, Z.gallery + 0.75), 0.02, 0.02, 4), C.rope);
    k.add(pipe(k.P(hx, hy, Z.gallery + 0.62), k.P(hx, hy, hz + 0.35), 0.02, 0.02, 4), C.rope);
    k.add(k.block(hx - 0.14, hy - 0.14, hz, hx + 0.14, hy + 0.14, hz + 0.35, 0.03), C.steel);
  }
  // The lantern, three across: brass foot, the lit glazing behind its bars, the cap to 18.
  const g0 = Z.gallery + 0.35;
  const g1 = Z.cap - 1.0;
  k.add(k.drum(tx, ty, Z.gallery, g0, LANTERN_R + 0.12, LANTERN_R, 32), C.brassDark);
  k.addGlow(k.drum(tx, ty, g0, g1, LANTERN_R - 0.08, LANTERN_R - 0.08, 32), GLOW.lantern);
  k.addGlow(
    k.ball(tx, ty + 0.3, (g0 + g1) / 2, 0.7),
    new THREE.Color("#ffd27a").multiplyScalar(0.92),
  );
  for (let a = 0; a < 12; a++) {
    const t = (a / 12) * TAU;
    const px = tx + Math.cos(t) * (LANTERN_R - 0.05);
    const py = ty + Math.sin(t) * (LANTERN_R - 0.05);
    k.add(k.block(px - 0.045, py - 0.045, g0, px + 0.045, py + 0.045, g1), C.brassDark);
  }
  k.add(
    k.drum(
      tx,
      ty,
      (g0 + g1) / 2 - 0.03,
      (g0 + g1) / 2 + 0.04,
      LANTERN_R - 0.02,
      LANTERN_R - 0.02,
      32,
    ),
    C.brassDark,
  );
  k.add(k.drum(tx, ty, g1, g1 + 0.15, LANTERN_R + 0.14, LANTERN_R + 0.14, 32), C.brass);
  k.add(
    k.ball(tx, ty, g1 + 0.15, LANTERN_R + 0.04, 1, 1, (Z.cap - g1 - 0.35) / (LANTERN_R + 0.04)),
    C.brass,
  );
  k.add(k.drum(tx, ty, Z.cap - 0.22, Z.cap - 0.04, 0.22, 0.16, 14), C.brassDark);
  k.add(k.ball(tx, ty, Z.cap, 0.13), C.brass);
  // The mast over the cap, thinner than a tile, and its stays to the roofs.
  k.add(pipe(k.P(tx, ty, Z.cap), k.P(tx, ty, Z.mast), 0.05, 0.03, 8), C.hullDark);
  for (const [x, y, z] of [
    [11.4, 2.4, 13.4],
    [18.6, 1.4, 12.4],
    [12.9, -2.0, 13.1],
    [16.0, -3.2, 12.2],
  ] as const)
    k.add(pipe(k.P(tx, ty, Z.mast - 0.6), k.P(x, y, z), 0.014, 0.014, 4), C.rope);
  k.lights.push(k.P(tx, ty + 2.4, Z.gallery + 0.8));
}

/** The vents smoke rises from: the flues' tops. */
export const VENTS: readonly { x: number; y: number; z: number; big: number }[] = FLUES.map(
  ([a, h]) => {
    const [x, y] = flueAt(a);
    return { x, y, z: h + 0.15, big: 0.8 };
  },
);

/** Where the flag flies from: the mast's top. */
export const MAST_TOP: readonly [number, number, number] = [TOWER.x, TOWER.y, Z.mast];
