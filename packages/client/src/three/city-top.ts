// What stands on the far half of the deck (#950): the houses in #834's walls and roofs under
// pitched roofs, the engine house and its three stacks, the lantern tower, and the crane at the
// prow. Every piece is laid from landing/city.ts, so it stands where the 2D city has it.

import type { CitySize } from "@idlin/sim";
import * as THREE from "three";
import {
  craneOf,
  DECK_Z,
  engineHouse,
  HOUSES_TOP,
  type House,
  housesOf,
  stacksOf,
  TALL_TOP,
  towerOf,
} from "../landing/city.ts";
import { beam, C, GLOW, IRON_LIFT, type Kit, pipe, shade, sunLift } from "./city-kit.ts";
import { hash2 } from "./look.ts";

type P3 = readonly [number, number, number];

/** The lantern's height: its gallery, glazing and dome, under the flagpole that ends at 14. */
export const LANTERN = { gallery: 11.0, glass0: 11.15, glass1: 12.2, dome: 12.95 };

export function buildTop(k: Kit, size: CitySize): void {
  for (const [i, h] of housesOf(size).entries()) house(k, h, i);
  engineHouseOf(k, size);
  stacks(k, size);
  tower(k, size);
  crane(k, size);
}

/** A window on a south face at x, from z to z + 0.3: a frame, dark glass and a sill. */
function window(k: Kit, x: number, y: number, z: number, w = 0.12, tall = 0.3): void {
  k.add(k.block(x - w - 0.03, y, z - 0.03, x + w + 0.03, y + 0.015, z + tall + 0.03), C.trim);
  k.add(k.block(x - w, y + 0.015, z, x + w, y + 0.025, z + tall), C.glass);
  k.add(k.block(x - 0.012, y + 0.025, z, x + 0.012, y + 0.03, z + tall), C.trim);
  k.add(k.block(x - w - 0.05, y, z - 0.06, x + w + 0.05, y + 0.06, z - 0.03), C.trim);
}

/** The same on an east face, at y. */
function windowEast(k: Kit, x: number, y: number, z: number): void {
  k.add(k.block(x, y - 0.13, z - 0.03, x + 0.015, y + 0.13, z + 0.31), C.trim);
  k.add(k.block(x + 0.015, y - 0.1, z, x + 0.025, y + 0.1, z + 0.28), C.glass);
}

function house(k: Kit, h: House, i: number): void {
  const wall = (C.walls[h.wall] as THREE.Color).clone();
  const roof = (C.roofs[h.roof] as THREE.Color).clone();
  const timbered = h.wall !== 1;
  for (const [s, st] of h.storeys.entries()) {
    const tone = 0.94 + hash2(i, s, 31) * 0.12;
    shade(k.add(k.block(st.x0, st.y0, st.z0, st.x1, st.y1, st.z1, 0.015), wall), tone);
    // A timber band at each floor and posts at the near corners, on the timbered houses; a
    // plinth on the ground floor of every one.
    if (timbered) {
      k.add(
        k.block(st.x0 - 0.01, st.y1 - 0.02, st.z1 - 0.06, st.x1 + 0.01, st.y1 + 0.02, st.z1),
        C.timber,
      );
      for (const x of [st.x0, st.x1 - 0.06])
        k.add(k.block(x - 0.005, st.y1 - 0.02, st.z0, x + 0.065, st.y1 + 0.02, st.z1), C.timber);
      k.add(k.block(st.x1 - 0.02, st.y0, st.z1 - 0.06, st.x1 + 0.02, st.y1, st.z1), C.timber);
    }
    if (s === 0)
      k.add(
        k.block(st.x0 - 0.02, st.y0, st.z0, st.x1 + 0.02, st.y1 + 0.03, st.z0 + 0.12),
        C.timber,
      );
    // Windows on the south face, and a door on the front row's ground floor; one on the east.
    const wide = st.x1 - st.x0;
    const n = Math.max(1, Math.floor(wide / 0.62));
    const zw = st.z0 + (st.z1 - st.z0) * 0.36;
    for (let j = 0; j < n; j++) {
      const cx = st.x0 + ((j + 0.5) * wide) / n;
      if (h.front && s === 0 && j === Math.floor(n / 2)) {
        k.add(
          k.block(cx - 0.17, st.y1, st.z0 + 0.12, cx + 0.17, st.y1 + 0.02, st.z0 + 0.72),
          C.timber,
        );
        k.add(
          k.block(cx - 0.13, st.y1 + 0.02, st.z0 + 0.12, cx + 0.13, st.y1 + 0.03, st.z0 + 0.66),
          C.darkWood,
        );
      } else window(k, cx, st.y1, zw);
    }
    if (st.y1 - st.y0 > 0.6) windowEast(k, st.x1, (st.y0 + st.y1) / 2, zw);
  }
  const top = h.storeys[h.storeys.length - 1] as House["storeys"][number];
  const { x0, x1, y0, y1, z1 } = top;
  const o = 0.1;
  const t = 0.07;
  const rise = h.roofKind === "flat" ? Math.min(0.32, HOUSES_TOP - z1) : Math.max(0.3, h.rise);
  const z2 = Math.min(HOUSES_TOP, z1 + rise);
  const xm = (x0 + x1) / 2;
  const ym = (y0 + y1) / 2;
  const eave = z1 - 0.04;
  const roofGeo = (pts: P3[]): void => {
    const lo = pts.filter((p) => p[2] <= eave + 1e-6).map(([x, y, z]): P3 => [x, y, z - t]);
    k.add(k.hullOf([...pts, ...lo]), roof);
  };
  const gableWall = (pts: P3[]): void => {
    k.add(k.hullOf(pts), wall.clone().multiplyScalar(0.96));
  };
  if (h.roofKind === "gable") {
    // Ridge north to south, the gable end to the deck.
    roofGeo([
      [x0 - o, y0 - o, eave],
      [x0 - o, y1 + o, eave],
      [x1 + o, y0 - o, eave],
      [x1 + o, y1 + o, eave],
      [xm, y0 - o, z2],
      [xm, y1 + o, z2],
    ]);
    gableWall([
      [x0, y0, z1 - 0.01],
      [x1, y0, z1 - 0.01],
      [x0, y1, z1 - 0.01],
      [x1, y1, z1 - 0.01],
      [xm, y0, z2 - 0.06],
      [xm, y1, z2 - 0.06],
    ]);
    if (y1 - y0 > 0.5 && x1 - x0 > 0.9)
      window(k, xm, y1, z1 + 0.04, 0.08, Math.max(0.1, rise * 0.4));
  } else if (h.roofKind === "ridge") {
    // Ridge east to west, the long slope to the deck.
    roofGeo([
      [x0 - o, y0 - o, eave],
      [x1 + o, y0 - o, eave],
      [x0 - o, y1 + o, eave],
      [x1 + o, y1 + o, eave],
      [x0 - o, ym, z2],
      [x1 + o, ym, z2],
    ]);
    gableWall([
      [x0, y0, z1 - 0.01],
      [x1, y0, z1 - 0.01],
      [x0, y1, z1 - 0.01],
      [x1, y1, z1 - 0.01],
      [x0, ym, z2 - 0.06],
      [x1, ym, z2 - 0.06],
    ]);
    // A dormer on the long slope of the wider ones.
    if (x1 - x0 > 1.4) {
      const dx = xm;
      const dy = (ym + y1) / 2;
      const dz = eave + (z2 - eave) * 0.35;
      k.add(k.block(dx - 0.16, dy - 0.15, dz - 0.1, dx + 0.16, dy + 0.12, dz + 0.22), wall);
      window(k, dx, dy + 0.12, dz - 0.02, 0.07, 0.18);
      k.add(
        k.hullOf([
          [dx - 0.22, dy - 0.2, dz + 0.2],
          [dx + 0.22, dy - 0.2, dz + 0.2],
          [dx - 0.22, dy + 0.18, dz + 0.2],
          [dx + 0.22, dy + 0.18, dz + 0.2],
          [dx, dy - 0.2, dz + 0.38],
          [dx, dy + 0.18, dz + 0.38],
        ]),
        roof,
      );
    }
  } else {
    // A hip, its ridge along the longer side; the flat roofs get a low one.
    const along = x1 - x0 >= y1 - y0;
    const half = along ? (y1 - y0) / 2 + o : (x1 - x0) / 2 + o;
    const r0: P3 = along ? [x0 - o + half * 0.9, ym, z2] : [xm, y0 - o + half * 0.9, z2];
    const r1: P3 = along ? [x1 + o - half * 0.9, ym, z2] : [xm, y1 + o - half * 0.9, z2];
    roofGeo([
      [x0 - o, y0 - o, eave],
      [x1 + o, y0 - o, eave],
      [x0 - o, y1 + o, eave],
      [x1 + o, y1 + o, eave],
      r0,
      r1,
    ]);
  }
  // A ridge cap, a shade darker, on the pitched ones.
  if (h.roofKind === "gable")
    k.add(
      k.block(xm - 0.04, y0 - o, z2 - 0.02, xm + 0.04, y1 + o, z2 + 0.03),
      roof.clone().multiplyScalar(0.7),
    );
  if (h.roofKind === "ridge")
    k.add(
      k.block(x0 - o, ym - 0.04, z2 - 0.02, x1 + o, ym + 0.04, z2 + 0.03),
      roof.clone().multiplyScalar(0.7),
    );
  // A chimney on some, inside the houses' height.
  if ((h.wall + h.roof + i) % 2 === 0 && x1 - x0 > 1.1) {
    const cx = x0 + (x1 - x0) * 0.74;
    const cy = ym - 0.1;
    const ztop = Math.min(HOUSES_TOP, z2 + 0.22);
    k.add(
      k.block(cx - 0.1, cy - 0.1, z1, cx + 0.1, cy + 0.1, ztop, 0.015),
      C.walls[1] as THREE.Color,
    );
    k.add(k.block(cx - 0.12, cy - 0.12, ztop - 0.05, cx + 0.12, cy + 0.12, ztop), C.soot);
  }
}

/** The engine house at the stern: plated walls, a red roof, vents lit by the fire inside. */
function engineHouseOf(k: Kit, size: CitySize): void {
  const e = engineHouse(size);
  k.add(k.block(e.x0, e.y0, DECK_Z, e.x1, e.y1, e.z1 - 0.3, 0.04), C.hullDark);
  // A band of plate round its top and a low red roof over it.
  k.add(
    k.block(e.x0 - 0.04, e.y0 - 0.04, e.z1 - 0.42, e.x1 + 0.04, e.y1 + 0.04, e.z1 - 0.3),
    C.brassDark,
  );
  const o = 0.08;
  const ym = (e.y0 + e.y1) / 2;
  const lo: P3[] = [
    [e.x0 - o, e.y0 - o, e.z1 - 0.3],
    [e.x1 + o, e.y0 - o, e.z1 - 0.3],
    [e.x0 - o, e.y1 + o, e.z1 - 0.3],
    [e.x1 + o, e.y1 + o, e.z1 - 0.3],
  ];
  k.add(k.hullOf([...lo, [e.x0 - o, ym, e.z1 + 0.1], [e.x1 + o, ym, e.z1 + 0.1]]), C.strake);
  // Doors and vents on the south face.
  const y = e.y1;
  const w = e.x1 - e.x0;
  k.add(
    k.block(e.x0 + w * 0.12, y, DECK_Z, e.x0 + w * 0.12 + 0.5, y + 0.03, DECK_Z + 0.85),
    C.darkWood,
  );
  for (let j = 0; j < 3; j++) {
    const vx = e.x0 + w * (0.45 + j * 0.16);
    k.add(k.block(vx - 0.16, y, DECK_Z + 1.0, vx + 0.16, y + 0.02, DECK_Z + 1.36), C.soot);
    k.addGlow(
      k.block(vx - 0.12, y + 0.02, DECK_Z + 1.04, vx + 0.12, y + 0.03, DECK_Z + 1.32),
      GLOW.window,
    );
    for (let b = 0; b < 3; b++)
      k.add(
        k.block(
          vx - 0.13,
          y + 0.03,
          DECK_Z + 1.09 + b * 0.09,
          vx + 0.13,
          y + 0.045,
          DECK_Z + 1.12 + b * 0.09,
        ),
        C.soot,
      );
  }
  // Plate seams on the south face.
  for (let x = e.x0 + 0.6; x < e.x1 - 0.2; x += 0.65)
    k.add(k.block(x, y, DECK_Z, x + 0.025, y + 0.012, e.z1 - 0.42), C.seam);
}

/** The three stacks: iron, banded in brass, with a cap. */
function stacks(k: Kit, size: CitySize): void {
  for (const st of stacksOf(size)) {
    sunLift(
      k.add(k.drum(st.x, st.y, DECK_Z, st.top - 0.3, st.r, st.r * 0.9, 20), C.hullDark),
      IRON_LIFT,
    );
    for (let z = DECK_Z + 2.2; z < st.top - 0.8; z += 1.9)
      k.add(k.drum(st.x, st.y, z, z + 0.14, st.r * 0.98 + 0.03, st.r * 0.98 + 0.03, 20), C.brass);
    k.add(k.drum(st.x, st.y, st.top - 0.4, st.top, st.r * 1.12, st.r * 1.18, 20), C.soot);
    k.add(k.drum(st.x, st.y, st.top - 0.42, st.top - 0.34, st.r * 1.2, st.r * 1.2, 20), C.brass);
  }
}

/** The lantern tower: stone banded in blue iron, a gallery, the glazed lantern, a brass dome, the flagpole. */
function tower(k: Kit, size: CitySize): void {
  const tw = towerOf(size);
  const { x, y, r } = tw;
  k.add(k.drum(x, y, DECK_Z, DECK_Z + 0.3, r * 1.08, r * 1.08, 28), C.towerBand);
  const z0 = DECK_Z + 0.3;
  const radius = (z: number): number => r * (0.98 - ((z - z0) / (LANTERN.gallery - z0)) * 0.14);
  k.add(k.drum(x, y, z0, LANTERN.gallery, radius(z0), radius(LANTERN.gallery), 28), C.stone);
  for (const z of [7.3, 9.9])
    k.add(k.drum(x, y, z, z + 0.26, radius(z) + 0.05, radius(z + 0.26) + 0.05, 28), C.towerBand);
  // Its door and slit windows up the south side, dark by day.
  const face = (z: number): number => y + radius(z);
  k.add(
    k.block(x - 0.2, face(DECK_Z) - 0.05, DECK_Z + 0.3, x + 0.2, face(DECK_Z) + 0.06, DECK_Z + 1.0),
    C.darkWood,
  );
  for (const [z, dx] of [
    [5.6, 0.25],
    [6.7, -0.3],
    [8.4, 0.2],
    [9.2, -0.25],
  ] as const)
    k.add(
      k.block(x + dx - 0.07, face(z) - 0.06, z, x + dx + 0.07, face(z) + 0.03, z + 0.36),
      C.glass,
    );
  // The gallery and its rail.
  k.add(k.drum(x, y, LANTERN.gallery - 0.2, LANTERN.gallery, r * 0.86, r * 1.18, 28), C.towerBand);
  for (let a = 0; a < 16; a++) {
    const t = (a / 16) * Math.PI * 2;
    const px = x + Math.cos(t) * r * 1.12;
    const py = y + Math.sin(t) * r * 1.12;
    k.add(
      k.block(
        px - 0.025,
        py - 0.025,
        LANTERN.gallery,
        px + 0.025,
        py + 0.025,
        LANTERN.gallery + 0.38,
      ),
      C.hullDark,
    );
  }
  const rail = new THREE.TorusGeometry(r * 1.12, 0.035, 6, 40);
  rail.rotateX(Math.PI / 2);
  const rp = k.P(x, y, LANTERN.gallery + 0.38);
  rail.translate(rp.x, rp.y, rp.z);
  k.add(rail, C.brass);
  // The lantern: a lit room behind glazing bars, under a brass dome.
  k.addGlow(k.drum(x, y, LANTERN.glass0, LANTERN.glass1, r * 0.62, r * 0.62, 24), GLOW.lantern);
  for (let a = 0; a < 10; a++) {
    const t = (a / 10) * Math.PI * 2;
    const px = x + Math.cos(t) * r * 0.64;
    const py = y + Math.sin(t) * r * 0.64;
    k.add(
      k.block(px - 0.035, py - 0.035, LANTERN.glass0, px + 0.035, py + 0.035, LANTERN.glass1),
      C.hullDark,
    );
  }
  k.add(k.drum(x, y, LANTERN.glass1, LANTERN.glass1 + 0.1, r * 0.75, r * 0.75, 24), C.brassDark);
  k.add(k.ball(x, y, LANTERN.glass1 + 0.1, r * 0.66, 1, 1, 0.95), C.brass);
  k.add(k.ball(x, y, LANTERN.dome, 0.1), C.brass);
  k.add(pipe(k.P(x, y, LANTERN.dome), k.P(x, y, TALL_TOP), 0.035, 0.025, 8), C.hullDark);
  k.lights.push(k.P(x, y + r * 1.6, (LANTERN.glass0 + LANTERN.glass1) / 2));
}

/** The crane at the prow: a post on a turntable with its cab, a lattice jib, the line and hook. */
function crane(k: Kit, size: CitySize): void {
  const cr = craneOf(size);
  const [px, py] = cr.post;
  const [tx, ty, tz] = cr.tip;
  const [hx, hy, hz] = cr.hook;
  k.add(k.drum(px, py, DECK_Z, DECK_Z + 0.18, 0.55, 0.5, 20), C.hullDark);
  k.add(
    k.block(px - 0.45, py - 0.35, DECK_Z + 0.18, px + 0.3, py + 0.35, DECK_Z + 0.85, 0.04),
    C.crane,
  );
  k.add(
    k.block(px - 0.05, py + 0.351, DECK_Z + 0.45, px + 0.25, py + 0.36, DECK_Z + 0.72),
    C.glass,
  );
  k.add(
    k.block(px - 0.47, py - 0.37, DECK_Z + 0.85, px + 0.32, py + 0.37, DECK_Z + 0.93),
    C.hullDark,
  );
  const mastTop = tz + 0.35;
  const s = new THREE.Vector3(0, 0, 1);
  k.add(
    beam(k.P(px, py, DECK_Z + 0.9), k.P(px, py, mastTop), s, 0.24, 0.24, 0.18, 0.18, 0.03),
    C.crane,
  );
  // The jib: two chords from the mast to the tip, braced in a zigzag.
  const top0 = k.P(px, py, mastTop - 0.05);
  const bot0 = k.P(px, py, mastTop - 0.65);
  const tip = k.P(tx, ty, tz);
  const across = new THREE.Vector3(0, 0, 1);
  k.add(beam(top0, tip, across, 0.08, 0.08, 0.06, 0.06, 0.01), C.crane);
  k.add(beam(bot0, tip, across, 0.08, 0.08, 0.06, 0.06, 0.01), C.crane);
  const n = 6;
  for (let j = 0; j < n; j++) {
    const a = top0.clone().lerp(tip, j / n);
    const b = bot0.clone().lerp(tip, (j + 1) / n);
    k.add(beam(a, b, across, 0.04, 0.04, 0.04, 0.04, 0.005), C.crane);
  }
  // The counterweight behind the mast, and the stay from the mast top to it.
  k.add(
    k.block(px - 1.15, py - 0.22, mastTop - 0.85, px - 0.7, py + 0.22, mastTop - 0.45, 0.03),
    C.hullDark,
  );
  k.add(
    beam(
      k.P(px, py, mastTop - 0.65),
      k.P(px - 0.9, py, mastTop - 0.6),
      across,
      0.07,
      0.07,
      0.07,
      0.07,
      0.01,
    ),
    C.crane,
  );
  k.add(
    pipe(k.P(px, py, mastTop), k.P(px - 0.92, py, mastTop - 0.45), 0.012, 0.012, 4),
    C.hullDark,
  );
  // The line and the hook.
  k.add(pipe(tip, k.P(hx, hy, hz + 0.12), 0.012, 0.012, 4), C.hullDark);
  k.add(k.block(hx - 0.06, hy - 0.04, hz, hx + 0.06, hy + 0.04, hz + 0.14), C.brassDark);
  const hook = new THREE.TorusGeometry(0.06, 0.018, 6, 12, Math.PI * 1.3);
  const hp = k.P(hx, hy, hz - 0.05);
  hook.translate(hp.x, hp.y, hp.z);
  k.add(hook, C.hullDark);
}
