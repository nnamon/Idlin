// The city's hull and deck (#950): the belly at 1.5, the deck at 4, plated in the #834 blue iron
// taken dark, with the near side cut open between the end legs on two floors of rooms
// (city-rooms.ts). Heights and the plan are landing/city.ts's, so everyone aboard stands on the
// deck where the 2D city stands them.

import { CITIES, type CitySize, type Edge } from "@idlin/sim";
import * as THREE from "three";
import { BELLY_Z, bellyOf, DECK_Z, OPEN_ROW, planOf, rampOf, roomsOf } from "../landing/city.ts";
import { SHEAR } from "../landing/project.ts";
import { beam, C, type Kit, shade } from "./city-kit.ts";
import { hash2 } from "./look.ts";

/** The rooms' floor, the slab between the two floors, and the deck's underside over them. */
export const FLOOR = 1.68;
export const MID0 = 2.62;
export const MID1 = 2.72;
export const CEIL = 3.74;
/** How deep the rooms are from the near face to their back wall. */
export const ROOM_DEEP = 1.3;

type P2 = readonly [number, number];
type P3 = readonly [number, number, number];

/** A convex outline cut by the half-plane where `side(p)` is not negative. */
function clip(poly: readonly P2[], side: (p: P2) => number): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i] as P2;
    const b = poly[(i + 1) % poly.length] as P2;
    const sa = side(a);
    const sb = side(b);
    if (sa >= 0) out.push(a);
    if (sa >= 0 !== sb >= 0) {
      const t = sa / (sa - sb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

/** A quad of hull points as two triangles facing `out` (three's axes). */
function quad(k: Kit, q: readonly P3[], out: THREE.Vector3): THREE.BufferGeometry {
  const [a, b, c, d] = q.map(([x, y, z]) => k.P(x, y, z)) as [
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
  ];
  const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a));
  const pts = n.dot(out) >= 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
  const g = new THREE.BufferGeometry().setFromPoints(pts);
  g.computeVertexNormals();
  return g;
}

/** Whether a face with this outward normal in plan (x east, y south) is turned to the viewer. */
const seen = (nx: number, ny: number): boolean => nx * SHEAR + ny > 0.01;

/**
 * Lays plate over a flat face given by its four corners (bottom west, bottom east, top east,
 * top west, as the face is seen), in rows about `row` high, each plate a little proud of the face
 * and a little different in tone, with a dark seam left between.
 */
export function plate(
  k: Kit,
  q: readonly P3[],
  out: P3,
  c: THREE.Color,
  row = 0.55,
  seed = 0,
): void {
  const [a, b, cc, d] = q as [P3, P3, P3, P3];
  const lerp = (p: readonly number[], r: readonly number[], t: number): number[] =>
    p.map((v, i) => v + ((r[i] as number) - v) * t);
  const at = (u: number, v: number, lift = 0.02): P3 => {
    const p = lerp(lerp(a, b, u), lerp(d, cc, u), v);
    return [
      (p[0] as number) + out[0] * lift,
      (p[1] as number) + out[1] * lift,
      (p[2] as number) + out[2] * lift,
    ];
  };
  const tall = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
  const wide = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  if (tall < 0.05 || wide < 0.05) return;
  const rows = Math.max(1, Math.round(tall / row));
  const gapV = Math.min(0.025 / tall, 0.08);
  const gapU = Math.min(0.025 / wide, 0.08);
  const o3 = new THREE.Vector3(out[0], out[2], out[1]);
  for (let r = 0; r < rows; r++) {
    let u = r % 2 ? -0.55 / wide : 0;
    let i = 0;
    while (u < 1) {
      const w = (0.9 + hash2(r, i, seed) * 0.5) / wide;
      const u0 = Math.max(0, u);
      const u1 = Math.min(1, u + w);
      if (u1 - u0 > gapU * 2) {
        const v0 = r / rows + (r ? gapV : 0);
        const v1 = (r + 1) / rows;
        const g = quad(
          k,
          [at(u0 + gapU, v0), at(u1 - gapU, v0), at(u1 - gapU, v1), at(u0 + gapU, v1)],
          o3,
        );
        shade(k.add(g, c), 0.88 + hash2(r, i, seed + 7) * 0.24);
        // A darker lap along each plate's foot, where it lies over the row below.
        if (r) {
          const v2 = v0 + 0.1 / rows;
          const lap = quad(
            k,
            [
              at(u0 + gapU, v0, 0.026),
              at(u1 - gapU, v0, 0.026),
              at(u1 - gapU, v2, 0.026),
              at(u0 + gapU, v2, 0.026),
            ],
            o3,
          );
          k.add(lap, c.clone().multiplyScalar(0.68));
        }
      }
      u += w;
      i++;
    }
  }
}

/** The hull and deck, and the ramp down on `rampSide`, into `ramp` when it is given. */
export function buildHull(k: Kit, size: CitySize, rampSide: Edge, ramp: Kit = k): void {
  const [W, H] = CITIES[size].hull;
  const rooms = roomsOf(size);
  const cut0 = rooms[0]?.x0 ?? 1;
  const cut1 = rooms[rooms.length - 1]?.x1 ?? W - 1;
  const yb = H - ROOM_DEEP;
  const belly = bellyOf(size);
  const plan = planOf(size);
  const solid = (
    lo: readonly P2[],
    hi: readonly P2[],
    z0: number,
    z1: number,
  ): THREE.BufferGeometry =>
    k.hullOf([...lo.map(([x, y]): P3 => [x, y, z0]), ...hi.map(([x, y]): P3 => [x, y, z1])]);

  // The body behind the rooms, from the belly to the deck's underside, raked at the bow.
  const back = (p: P2): number => yb - p[1];
  k.add(solid(clip(belly, back), clip(plan, back), BELLY_Z, CEIL), C.seam);
  // The two end bays beside the cut, and the sill along the cut under the floor.
  const front = (p: P2): number => p[1] - yb;
  for (const keep of [(p: P2) => cut0 - p[0], (p: P2) => p[0] - cut1])
    k.add(
      solid(clip(clip(belly, front), keep), clip(clip(plan, front), keep), BELLY_Z, CEIL),
      C.seam,
    );
  k.add(k.block(cut0, yb, BELLY_Z, cut1, H, FLOOR), C.seam);
  // The deck slab, and its planking.
  k.add(solid(plan, plan, CEIL, DECK_Z - 0.1), C.seam);
  k.add(solid(plan, plan, DECK_Z - 0.1, DECK_Z - 0.03), C.deck);

  // Plate on what the viewer sees of the hull: the near faces beside and under the cut, the
  // raked bow and the corners, belly to deck; and the deck's rim, which is the red strake.
  const south = (poly: readonly P2[]): P2[] => poly.filter((p) => p[1] === H);
  const [sB, eB] = [
    south(belly).reduce((m, p) => (p[0] < m[0] ? p : m)),
    south(belly).reduce((m, p) => (p[0] > m[0] ? p : m)),
  ];
  const [sP, eP] = [
    south(plan).reduce((m, p) => (p[0] < m[0] ? p : m)),
    south(plan).reduce((m, p) => (p[0] > m[0] ? p : m)),
  ];
  const near: P3 = [0, 1, 0];
  plate(
    k,
    [
      [sB[0], H, BELLY_Z],
      [cut0, H, BELLY_Z],
      [cut0, H, CEIL],
      [sP[0], H, CEIL],
    ],
    near,
    C.hull,
    0.56,
    1,
  );
  plate(
    k,
    [
      [cut1, H, BELLY_Z],
      [eB[0], H, BELLY_Z],
      [eP[0], H, CEIL],
      [cut1, H, CEIL],
    ],
    near,
    C.hull,
    0.56,
    2,
  );
  plate(
    k,
    [
      [cut0, H, BELLY_Z],
      [cut1, H, BELLY_Z],
      [cut1, H, FLOOR],
      [cut0, H, FLOOR],
    ],
    near,
    C.hull,
    0.3,
    3,
  );
  for (let i = 0; i < belly.length; i++) {
    const a0 = belly[i] as P2;
    const a1 = belly[(i + 1) % belly.length] as P2;
    const b0 = plan[i] as P2;
    const b1 = plan[(i + 1) % plan.length] as P2;
    if (a0[1] === H && a1[1] === H) continue;
    // The outlines run east along the north side, so an edge's outward normal is (dy, -dx).
    const nx = a1[1] - a0[1];
    const ny = -(a1[0] - a0[0]);
    if (!seen(nx, ny)) continue;
    const l = Math.hypot(nx, ny);
    plate(
      k,
      [
        [a0[0], a0[1], BELLY_Z],
        [a1[0], a1[1], BELLY_Z],
        [b1[0], b1[1], CEIL],
        [b0[0], b0[1], CEIL],
      ],
      [nx / l, ny / l, 0],
      C.hull,
      0.56,
      10 + i,
    );
  }
  for (let i = 0; i < plan.length; i++) {
    const a = plan[i] as P2;
    const b = plan[(i + 1) % plan.length] as P2;
    const nx = b[1] - a[1];
    const ny = -(b[0] - a[0]);
    if (!seen(nx, ny)) continue;
    const l = Math.hypot(nx, ny);
    plate(
      k,
      [
        [a[0], a[1], CEIL],
        [b[0], b[1], CEIL],
        [b[0], b[1], DECK_Z],
        [a[0], a[1], DECK_Z],
      ],
      [nx / l, ny / l, 0],
      C.strake,
      0.3,
      20 + i,
    );
  }

  // Planks in strakes of varied tone on the open deck, with iron bands across every few tiles.
  for (let y = OPEN_ROW + 0.05; y < H - 0.15; y += 0.42)
    for (let x = 0.3; x < W - 0.4; ) {
      const x1 = Math.min(
        W - 0.3,
        x + 1.6 + hash2(Math.round(x * 10), Math.round(y * 10), 5) * 2.4,
      );
      const t = 0.84 + hash2(Math.round(x * 7), Math.round(y * 7), 9) * 0.26;
      shade(
        k.add(k.block(x + 0.02, y + 0.03, DECK_Z - 0.03, x1 - 0.02, y + 0.39, DECK_Z), C.plank),
        t,
      );
      x = x1;
    }
  for (let x = 2; x < W - 1; x += 4)
    k.add(k.block(x, OPEN_ROW, DECK_Z - 0.02, x + 0.1, H - 0.12, DECK_Z + 0.01), C.hull);
  buildDeck(k, size);
  buildRamp(ramp, size, rampSide);
}

/** What stands on the open deck: rails, hatches, bollards, rope, crates and barrels. */
function buildDeck(k: Kit, size: CitySize): void {
  const [W, H] = CITIES[size].hull;
  // Rail posts along the south edge, and a brass top rail.
  for (let x = 0.6; x < W - 0.5; x += 1.0)
    k.add(k.block(x - 0.03, H - 0.12, DECK_Z, x + 0.03, H - 0.06, DECK_Z + 0.5), C.hullDark);
  k.add(k.block(0.5, H - 0.13, DECK_Z + 0.48, W - 0.6, H - 0.05, DECK_Z + 0.55), C.brass);
  k.add(k.block(0.5, H - 0.12, DECK_Z + 0.24, W - 0.6, H - 0.07, DECK_Z + 0.28), C.hullDark);
  // Two hatches over the rooms, framed in iron, flush with the planks: citizens walk over them.
  for (const hx of [W * 0.3, W * 0.62]) {
    k.add(k.block(hx, 4.6, DECK_Z - 0.03, hx + 1.4, 5.6, DECK_Z + 0.004, 0.02), C.hullDark);
    k.add(k.block(hx + 0.08, 4.68, DECK_Z - 0.02, hx + 1.32, 5.52, DECK_Z + 0.006), C.darkWood);
  }
  // Bollards and coiled rope along the rail.
  for (const bx of [3.2, W * 0.5, W - 4.5]) {
    k.add(k.drum(bx, H - 0.45, DECK_Z, DECK_Z + 0.28, 0.12, 0.1, 12), C.hullDark);
    k.add(k.drum(bx, H - 0.45, DECK_Z + 0.28, DECK_Z + 0.33, 0.15, 0.15, 12), C.hullDark);
    const coil = new THREE.TorusGeometry(0.2, 0.07, 8, 16);
    coil.rotateX(Math.PI / 2);
    const p = k.P(bx + 0.55, H - 0.55, DECK_Z + 0.07);
    coil.translate(p.x, p.y, p.z);
    k.add(coil, C.rope);
  }
  // Crates and barrels in the cargo bay round the crane, north of the open deck: citizens aboard
  // stand anywhere from OPEN_ROW south (live.ts), so nothing stands there.
  for (const [i, [x, y]] of cargoOf(W).entries())
    if (i % 2) {
      k.add(k.drum(x, y, DECK_Z, DECK_Z + 0.46, 0.2, 0.2, 14), C.darkWood);
      k.add(k.drum(x, y, DECK_Z + 0.1, DECK_Z + 0.14, 0.215, 0.215, 14), C.hullDark);
      k.add(k.drum(x, y, DECK_Z + 0.32, DECK_Z + 0.36, 0.215, 0.215, 14), C.hullDark);
    } else {
      const h = (0.34 + hash2(i, 7, 1) * 0.22) / 2;
      shade(
        k.add(k.block(x - h, y - h, DECK_Z, x + h, y + h, DECK_Z + h * 2, 0.03), C.plank),
        1.05,
      );
    }
}

/**
 * Where the crates and barrels stand, in hull tiles: between the last house and the crane's
 * turntable, and between the turntable and the raked prow. Every one is at least 0.28 clear of
 * the houses, the turntable and the deck's edge, and north of OPEN_ROW.
 */
export function cargoOf(W: number): [number, number][] {
  return [
    [W - 3.55, 0.7],
    [W - 3.45, 1.4],
    [W - 3.6, 2.1],
    [W - 3.35, 2.65],
    [W - 1.55, 1.3],
    [W - 1.6, 2.0],
    [W - 1.0, 2.4],
    [W - 1.5, 2.65],
  ];
}

/** The ramp from the deck's rim to the ground: two stringers, open treads and a hand rope. */
function buildRamp(k: Kit, size: CitySize, side: Edge): void {
  const ramp = rampOf(size, side);
  if (ramp.length !== 4) return;
  const [a, b, c, d] = ramp.map(([x, y, z]) => k.P(x, y, z)) as [
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
  ];
  // Each side from its top on the deck to its foot.
  const [s0, e0, s1, e1] = side === "south" ? [a, d, b, c] : [a, b, d, c];
  const down = new THREE.Vector3().subVectors(e0, s0).normalize();
  const across = new THREE.Vector3().subVectors(s1, s0).normalize();
  const lo = new THREE.Vector3(0, -0.12, 0);
  for (const [s, e] of [
    [s0, e0],
    [s1, e1],
  ] as const) {
    k.add(
      beam(s.clone().add(lo), e.clone().add(lo), across, 0.14, 0.3, 0.14, 0.3, 0.03),
      C.darkWood,
    );
    const up = new THREE.Vector3(0, 0.75, 0);
    for (const t of [0.1, 0.5, 0.9]) {
      const p = s.clone().lerp(e, t);
      k.add(beam(p, p.clone().add(up), across, 0.06, 0.06, 0.05, 0.05, 0.01), C.brassDark);
    }
    const r0 = s
      .clone()
      .lerp(e, 0.1)
      .add(new THREE.Vector3(0, 0.72, 0));
    const r1 = s
      .clone()
      .lerp(e, 0.9)
      .add(new THREE.Vector3(0, 0.72, 0));
    k.add(beam(r0, r1, across, 0.04, 0.04, 0.04, 0.04, 0.01), C.rope);
  }
  const treads = 9;
  for (let j = 0; j < treads; j++) {
    const t = (j + 0.45) / treads;
    const p0 = s0.clone().lerp(e0, t);
    const p1 = s1.clone().lerp(e1, t);
    const g = beam(p0, p1, down, 0.2, 0.06, 0.2, 0.06, 0.015);
    shade(k.add(g, C.plank), 0.9 + hash2(j, 1, 3) * 0.2);
  }
}
