// The Sitter's town (#983): the houses, sheds and tanks on the dome, piled against the west of the
// lamp's tower and falling to the west rim; the houses bracketed off the drum's east and west
// sides; and the gallery with its sheds on the north face.

import * as THREE from "three";
import { beam, C, GLOW, type Kit, pipe, shade } from "./city-kit.ts";
import {
  awning,
  balcony,
  clutter,
  domeUnder,
  type HouseSpec,
  house,
  ladderOn,
  M,
  stiltsUnder,
  stovepipe,
  tank,
  washing,
  workshop,
} from "./city-parts.ts";
import { hash2 } from "./look.ts";
import { domeZ, onRing, rOut, TAU, Z } from "./sitter.ts";

const DEG = Math.PI / 180;

/** How high the town's roofs may come at x: 13.5 against the tower, falling to 10.5 at the west rim. */
export function roofLine(x: number): number {
  if (x >= 16.8) return 12.6;
  const t = Math.max(0, Math.min(1, (x - 5.3) / (12.2 - 5.3)));
  return 10.5 + 3 * t;
}

/** A house on the dome: its floor clear of the dome on stilts, its storeys cut to the roof line. */
function onDome(h: HouseSpec): HouseSpec {
  const yaw = h.yaw ?? 0;
  const z = Math.max(h.z, domeUnder(h.x0, h.y0, h.x1, h.y1, yaw) + 0.14);
  const top = roofLine((h.x0 + h.x1) / 2);
  let rise = h.rise ?? 0.8;
  const storeys = [...h.storeys];
  const room = (): number => top - z - rise;
  while (storeys.length > 1 && storeys.reduce((a, b) => a + b, 0) > room()) storeys.pop();
  if ((storeys[0] as number) > room()) {
    rise = Math.min(rise, 0.45);
    storeys[0] = Math.max(0.85, room());
  }
  return { ...h, z, storeys, rise, stilts: true };
}

/** The top of a house's walls. */
const eaves = (h: HouseSpec): number => h.z + h.storeys.reduce((a, b) => a + b, 0);

/** The town on the dome. */
function town(k: Kit): void {
  const dome: HouseSpec[] = [
    // The west rim, low: a lean-to over the edge and a gabled house behind it.
    {
      x0: 4.7,
      y0: 1.3,
      x1: 6.3,
      y1: 3.2,
      z: 9.7,
      storeys: [0.95],
      walls: [M.bare],
      roof: M.shingle,
      kind: "shed",
      rise: 0.4,
      high: "e",
      yaw: 0.1,
    },
    {
      x0: 5.5,
      y0: -1.2,
      x1: 7.4,
      y1: 0.7,
      z: 9.7,
      storeys: [1.1],
      walls: [M.plasterOld],
      roof: M.roofRed,
      kind: "gable",
      rise: 0.55,
      yaw: -0.32,
      chimney: true,
    },
    {
      x0: 4.5,
      y0: -0.2,
      x1: 5.5,
      y1: 1.1,
      z: 9.6,
      storeys: [0.85],
      walls: [M.timber],
      roof: M.roofTeal,
      kind: "shed",
      rise: 0.35,
      high: "e",
      yaw: 0.2,
      door: false,
    },
    // The middle of the west, stepping up.
    {
      x0: 7.5,
      y0: -2.0,
      x1: 9.5,
      y1: -0.1,
      z: 9.9,
      storeys: [1.25],
      walls: [M.plaster],
      roof: M.roofGold,
      kind: "hip",
      rise: 0.6,
      yaw: 0.22,
    },
    {
      x0: 7.3,
      y0: -4.0,
      x1: 9.1,
      y1: -2.5,
      z: 9.9,
      storeys: [1.05],
      walls: [M.brickSoot],
      roof: M.shingle,
      kind: "shed",
      rise: 0.4,
      high: "s",
      yaw: 0.45,
      door: false,
    },
    {
      x0: 9.5,
      y0: -3.8,
      x1: 11.6,
      y1: -2.0,
      z: 9.9,
      storeys: [1.3, 0.8],
      walls: [M.brick, M.bare],
      roof: M.roofTeal,
      kind: "ridge",
      rise: 0.65,
      yaw: 0.12,
      timber: true,
    },
    {
      x0: 9.8,
      y0: -1.5,
      x1: 11.9,
      y1: 0.5,
      z: 9.9,
      storeys: [1.3, 0.9],
      walls: [M.timber, M.plaster],
      roof: M.roofRed,
      kind: "gable",
      rise: 0.65,
      yaw: -0.08,
      chimney: true,
      jetty: 0.18,
    },
    // Against the tower's west and north.
    {
      x0: 11.9,
      y0: -3.5,
      x1: 13.5,
      y1: -1.8,
      z: 9.9,
      storeys: [1.05, 0.8],
      walls: [M.plasterOld, M.timber],
      roof: M.roofGold,
      kind: "shed",
      rise: 0.5,
      high: "e",
      yaw: -0.05,
      timber: true,
    },
    {
      x0: 11.5,
      y0: 0.6,
      x1: 12.8,
      y1: 1.9,
      z: 9.9,
      storeys: [1.2],
      walls: [M.brick],
      roof: M.shingle,
      kind: "shed",
      rise: 0.45,
      high: "e",
      yaw: 0.04,
      door: false,
    },
    {
      x0: 13.7,
      y0: -3.3,
      x1: 15.3,
      y1: -1.8,
      z: 9.9,
      storeys: [1.1, 0.7],
      walls: [M.bare, M.plaster],
      roof: M.roofRed,
      kind: "gable",
      rise: 0.5,
      yaw: -0.15,
    },
    // East of the tower: the one lean-to.
    {
      x0: 17.5,
      y0: -2.4,
      x1: 19.3,
      y1: -0.9,
      z: 9.9,
      storeys: [1.1],
      walls: [M.timber],
      roof: M.roofTeal,
      kind: "shed",
      rise: 0.4,
      high: "w",
      yaw: -0.3,
    },
  ];
  const placed = dome.map(onDome);
  for (const [i, h] of placed.entries()) house(k, h, 60 + i);
  const at = (i: number): HouseSpec => placed[i] as HouseSpec;
  // An open workshop behind the west terrace house, its roof over theirs.
  {
    const [x0, y0, x1, y1, yaw] = [7.4, 0.3, 9.4, 1.9, 0.08];
    const wz = domeUnder(x0, y0, x1, y1, yaw) + 0.14;
    const wh = Math.min(1.25, roofLine(8.4) - 0.4 - wz);
    workshop(k, x0, y0, x1, y1, wz, wh, 71, yaw);
    stiltsUnder(k, x0, y0, x1, y1, wz - 0.14, yaw, (x0 + x1) / 2, (y0 + y1) / 2);
  }
  // The water tank east of the tower.
  tank(k, 19.1, 1.4, domeUnder(18.4, 0.7, 19.8, 2.1, 0) + 0.05, 0.62, 0.9, domeZ);
  // Stovepipes through the roofs.
  for (const [i, dx] of [
    [3, 0.5],
    [5, 1.4],
    [7, 0.4],
    [9, 1.1],
  ] as const) {
    const h = at(i);
    const x = h.x0 + dx;
    const y = (h.y0 + h.y1) / 2 + 0.2;
    const z = eaves(h);
    stovepipe(k, x, y, z - 0.2, z + (h.rise ?? 0.5) + 0.35);
  }
  // Balconies and awnings off the fronts that face the terrace.
  const mid = at(6);
  balcony(
    k,
    mid.x0 + 0.2,
    mid.y1,
    mid.x1 - 0.4,
    mid.y1 + 0.5,
    mid.z + (mid.storeys[0] as number),
    81,
    mid.y1 - 0.1,
    mid.yaw ?? 0,
  );
  const rim = at(1);
  awning(
    k,
    rim.x0 + 0.2,
    rim.x1 - 0.3,
    rim.y1,
    rim.z + (rim.storeys[0] as number) - 0.1,
    0.45,
    0.2,
    M.canvas,
    M.roofRed,
    rim.yaw ?? 0,
    false,
  );
  const hip = at(3);
  awning(
    k,
    hip.x0 + 0.3,
    hip.x1 - 0.3,
    hip.y1,
    hip.z + (hip.storeys[0] as number) - 0.1,
    0.4,
    0.18,
    M.canvas,
    M.roofTeal,
    hip.yaw ?? 0,
    false,
  );
  // Washing across between the houses, crates and barrels where there is room.
  washing(
    k,
    [hip.x1 - 0.2, hip.y1 - 0.2, hip.z + 0.95],
    [mid.x0 + 0.2, mid.y1 - 0.3, mid.z + 1.05],
    3,
  );
  washing(
    k,
    [rim.x1 - 0.1, rim.y0 + 0.4, rim.z + 0.85],
    [hip.x0 + 0.2, hip.y0 + 0.4, hip.z + 0.9],
    6,
  );
  clutter(k, 6.7, 2.4, domeZ(6.7, 2.4) + 0.02, 11);
  clutter(k, 12.6, -0.6, domeZ(12.6, -0.6) + 0.02, 12);
  clutter(k, 18.0, 0.3, domeZ(18.0, 0.3) + 0.02, 13);
  // Pennants on two roofs.
  for (const [h, c] of [
    [at(5), M.roofRed],
    [at(7), M.roofTeal],
  ] as const) {
    const x = h.x0 + 0.3;
    const y = (h.y0 + h.y1) / 2;
    const z = eaves(h) + (h.rise ?? 0.5) * 0.5;
    k.add(pipe(k.P(x, y, z), k.P(x, y, z + 1.2), 0.03, 0.025, 6), C.timber);
    k.add(
      k.hullOf([
        [x, y, z + 1.15],
        [x, y, z + 0.8],
        [x + 0.8, y + 0.05, z + 0.98],
        [x, y + 0.02, z + 1.15],
        [x, y + 0.02, z + 0.8],
      ]),
      c,
    );
  }
}

// ---------------------------------------------------------------------------
// The houses on the drum's east and west sides

/** Where a house off the drum at angle a stands, `d` deep from `rIn` inside the wall, `w` across. */
function offDrum(
  a: number,
  z: number,
  w: number,
  d: number,
): { x0: number; y0: number; x1: number; y1: number; cx: number; cy: number; rc: number } {
  const rc = rOut(z) - 0.2 + d / 2;
  const [cx, cy] = onRing(a, rc);
  return { x0: cx - w / 2, y0: cy - d / 2, x1: cx + w / 2, y1: cy + d / 2, cx, cy, rc };
}

interface Jamb {
  a: number;
  z: number;
  w: number;
  d: number;
  drop: number;
  spec: Partial<HouseSpec>;
}

/**
 * Off each side, between the legs' hips and clear of the ramp's door, houses bracketed out from
 * the wall up to 1.5 past it: three on the east, stacked, and two on the west, so the two ends of
 * the body differ and neither is a straight line under the legs.
 */
const JAMBS: readonly Jamb[] = [
  {
    a: 97 * DEG,
    z: 1.0,
    w: 1.6,
    d: 1.3,
    drop: 0.4,
    spec: {
      storeys: [1.2],
      walls: [M.timber],
      roof: M.shingle,
      kind: "shed",
      rise: 0.45,
      high: "n",
      door: true,
    },
  },
  // Its struts stop over the door's lintel when the ramp is on the east.
  {
    a: 87 * DEG,
    z: 3.3,
    w: 2.3,
    d: 1.7,
    drop: 0.25,
    spec: {
      storeys: [1.3, 1.0],
      walls: [M.brickSoot, M.plasterOld],
      roof: M.roofRed,
      kind: "gable",
      rise: 0.6,
      timber: true,
      jetty: 0.15,
      chimney: true,
    },
  },
  {
    a: 90 * DEG,
    z: 7.35,
    w: 1.6,
    d: 1.2,
    drop: 1.1,
    spec: {
      storeys: [1.0],
      walls: [M.bare],
      roof: M.roofTeal,
      kind: "shed",
      rise: 0.45,
      high: "n",
      door: false,
    },
  },
  {
    a: TAU - 97 * DEG,
    z: 1.1,
    w: 1.8,
    d: 1.6,
    drop: 0.5,
    spec: {
      storeys: [1.25, 0.95],
      walls: [M.brick, M.timber],
      roof: M.roofGold,
      kind: "hip",
      rise: 0.5,
    },
  },
  {
    a: TAU - 84 * DEG,
    z: 6.6,
    w: 2.0,
    d: 1.5,
    drop: 1.4,
    spec: {
      storeys: [1.3],
      walls: [M.plaster],
      roof: M.roofRed,
      kind: "ridge",
      rise: 0.5,
      timber: true,
    },
  },
];

function jambs(k: Kit): void {
  for (const [i, j] of JAMBS.entries()) {
    const b = offDrum(j.a, j.z, j.w, j.d);
    const yaw = j.a + (hash2(i, 4, 7) - 0.5) * 0.08;
    const bracket =
      j.drop > 0 ? { wall: b.cy - (b.rc - rOut(j.z - j.drop)), drop: j.drop } : undefined;
    house(
      k,
      {
        ...b,
        z: j.z,
        storeys: [1.2],
        walls: [M.timber],
        roof: M.roofRed,
        kind: "gable",
        door: false,
        ...j.spec,
        yaw,
        ...(bracket ? { bracket } : {}),
      } as HouseSpec,
      30 + i,
    );
  }
  // A ladder up the west side between its two, and washing off the east's middle house.
  ladderOn(k, TAU - 90 * DEG, 3.6, 6.6);
  {
    const [xa, ya] = onRing(80 * DEG, rOut(6.0) + 0.05);
    const [xb, yb] = onRing(86 * DEG, rOut(6.0) + 1.4);
    washing(k, [xa, ya, 6.0], [xb, yb, 5.95], 9);
  }
  // An awning over the west's upper house's door.
  {
    const j = JAMBS[4] as Jamb;
    const b = offDrum(j.a, j.z, j.w, j.d);
    awning(k, b.x0 + 0.3, b.x1 - 0.3, b.y1, j.z + 1.2, 0.4, 0.2, M.canvas, M.roofTeal, j.a, false);
  }
}

// ---------------------------------------------------------------------------
// The north gallery

/** An arc of decking round the drum between two angles at a height, boards running out. */
function deckArc(
  k: Kit,
  a0: number,
  a1: number,
  z: number,
  r0: number,
  r1: number,
  seed: number,
): void {
  const n = Math.max(3, Math.round(((a1 - a0) * r1) / 0.36));
  for (let i = 0; i < n; i++) {
    const fa = a0 + ((a1 - a0) * i) / n + 0.004;
    const fb = a0 + ((a1 - a0) * (i + 1)) / n - 0.004;
    const pts: [number, number, number][] = [];
    for (const [f, r] of [
      [fa, r0],
      [fb, r0],
      [fa, r1],
      [fb, r1],
    ] as const) {
      const [x, y] = onRing(f, r);
      pts.push([x, y, z], [x, y, z - 0.07]);
    }
    shade(k.add(k.hullOf(pts), C.plank), 0.82 + hash2(i, seed, 13) * 0.3);
  }
  for (let f = a0 + 0.06; f < a1; f += 0.32) {
    const [xa, ya] = onRing(f, r0 - 0.1);
    const [xb, yb] = onRing(f, r1 - 0.05);
    k.add(
      beam(
        k.P(xa, ya, z - 0.13),
        k.P(xb, yb, z - 0.13),
        new THREE.Vector3(0, 1, 0),
        0.1,
        0.12,
        0.1,
        0.12,
        0.02,
      ),
      C.darkWood,
    );
    const [xw, yw] = onRing(f, rOut(z - 1.2));
    k.add(
      beam(
        k.P(xb, yb, z - 0.18),
        k.P(xw, yw, z - 1.2),
        new THREE.Vector3(0, 1, 0),
        0.08,
        0.1,
        0.08,
        0.1,
        0.02,
      ),
      C.timber,
    );
  }
}

/** A rail round the outer edge of an arc. */
function railArc(k: Kit, a0: number, a1: number, z: number, r: number): void {
  const top: THREE.Vector3[] = [];
  for (let f = a0; f <= a1 + 1e-6; f += Math.min(0.9 / r, (a1 - a0) / 2)) {
    const [x, y] = onRing(f, r);
    k.add(k.block(x - 0.035, y - 0.035, z, x + 0.035, y + 0.035, z + 0.55), C.timber);
    top.push(k.P(x, y, z + 0.55));
  }
  for (let i = 0; i + 1 < top.length; i++)
    k.add(pipe(top[i] as THREE.Vector3, top[i + 1] as THREE.Vector3, 0.03, 0.03, 5), C.timber);
}

/** The gallery on the north face, between the back legs, with two sheds and a lamp. */
function gallery(k: Kit): void {
  const z = 6.6;
  const [a0, a1] = [161 * DEG, 199 * DEG];
  const r0 = rOut(z) - 0.05;
  const r1 = r0 + 1.4;
  deckArc(k, a0, a1, z, r0, r1, 5);
  railArc(k, a0, a1, z, r1 - 0.06);
  for (const [i, [a, w, c, roof]] of (
    [
      [170 * DEG, 1.3, M.bare, M.shingle],
      [190 * DEG, 1.2, M.brick, M.roofTeal],
    ] as const
  ).entries()) {
    const b = offDrum(a, z, w, 0.8);
    house(
      k,
      {
        ...b,
        z,
        storeys: [1.15],
        walls: [c],
        roof,
        kind: "shed",
        rise: 0.4,
        high: "n",
        yaw: a + (hash2(i, 9, 2) - 0.5) * 0.1,
        door: true,
      } as HouseSpec,
      40 + i,
    );
  }
  const [lx, ly] = onRing(180 * DEG, rOut(z + 1.6) + 0.3);
  k.add(k.block(lx - 0.1, ly - 0.1, z + 1.35, lx + 0.1, ly + 0.1, z + 1.65, 0.02), C.brass);
  k.addGlow(k.ball(lx, ly, z + 1.5, 0.08), GLOW.lamp);
  ladderOn(k, 182 * DEG, z, Z.rim);
}

export function buildTown(k: Kit): void {
  town(k);
  jambs(k);
  gallery(k);
}
