// The cutaway (#950): the near side of the hull is open between the end legs on two floors of
// rooms, each with its floor, a back wall in room wood and two or three fixtures against the
// wall, lit from inside by its lamp or its fire. The engine room at the stern runs through both
// floors round the furnace; a stair joins the floors at each end.

import { CITIES, type CitySize } from "@idlin/sim";
import * as THREE from "three";
import { roomsOf } from "../landing/city.ts";
import { CEIL, FLOOR, MID0, MID1, plate, ROOM_DEEP } from "./city-hull.ts";
import { C, FIRE, GLOW, type Kit, LAMP, type Lamp, shade } from "./city-kit.ts";
import { hash2 } from "./look.ts";

export type Kind =
  | "engine"
  | "forge"
  | "vault"
  | "stores"
  | "armoury"
  | "bunks"
  | "galley"
  | "workshop"
  | "chart";

/** What each room column holds, stern to prow: the lower floor, then the upper. */
const LOWER: readonly Kind[] = ["engine", "forge", "vault", "stores", "armoury"];
const UPPER: readonly Kind[] = ["engine", "bunks", "galley", "workshop", "chart"];

/** One floor of one room, its solids baked with its own lamps. */
export class Room {
  readonly lamps: Lamp[] = [];
  readonly parts: [THREE.BufferGeometry, THREE.Color, number][] = [];
  readonly k: Kit;
  readonly x0: number;
  readonly x1: number;
  /** The back wall's face, the open face, and the floor's and ceiling's heights. */
  readonly yb: number;
  readonly H: number;
  readonly z0: number;
  readonly z1: number;

  constructor(k: Kit, x0: number, x1: number, yb: number, H: number, z0: number, z1: number) {
    this.k = k;
    this.x0 = x0;
    this.x1 = x1;
    this.yb = yb;
    this.H = H;
    this.z0 = z0;
    this.z1 = z1;
  }

  get mx(): number {
    return (this.x0 + this.x1) / 2;
  }

  add(g: THREE.BufferGeometry, c: THREE.Color, tone = 1): void {
    this.parts.push([g, c, tone]);
  }

  lamp(x: number, y: number, z: number, color = LAMP, reach = 2.8): void {
    this.lamps.push({ at: this.k.P(x, y, z), color, reach });
  }

  /** Lays everything, each part lit by this room's lamps. */
  done(): void {
    for (const [g, c, t] of this.parts) shade(this.k.add(g, c, this.lamps), t);
  }

  /** A box standing on the floor against the back wall: x from a to b, d deep, h high. */
  against(a: number, b: number, d: number, h: number, c: THREE.Color, ch = 0.02, lift = 0): void {
    this.add(this.k.block(a, this.yb, this.z0 + lift, b, this.yb + d, this.z0 + lift + h, ch), c);
  }
}

/** The rooms, their walls, floors and slab, and what stands in them. */
export function buildRooms(k: Kit, size: CitySize): void {
  const [, H] = CITIES[size].hull;
  const cols = roomsOf(size);
  const yb = H - ROOM_DEEP;
  for (const [i, col] of cols.entries()) {
    const lower = LOWER[i % LOWER.length] as Kind;
    const upper = UPPER[i % UPPER.length] as Kind;
    const { x0, x1 } = col;
    const floors: Room[] =
      lower === "engine"
        ? [new Room(k, x0, x1, yb, H, FLOOR, CEIL)]
        : [new Room(k, x0, x1, yb, H, FLOOR, MID0), new Room(k, x0, x1, yb, H, MID1, CEIL)];
    for (const r of floors) shell(r);
    if (lower === "engine") engine(floors[0] as Room);
    else {
      // The slab between the floors: a beam along the open face, plated.
      k.add(k.block(x0, yb, MID0, x1, H, MID1), C.bulkhead);
      fill(floors[0] as Room, lower, i === cols.length - 1);
      fill(floors[1] as Room, upper, false);
    }
    for (const r of floors) r.done();
    // The point light the landing hangs in each column, low in its middle, by the back wall.
    k.lights.push(k.P((x0 + x1) / 2, yb + 0.45, (FLOOR + CEIL) / 2));
  }
  // The walls between the rooms, a tile of plated iron each, open to the rooms either side.
  for (let i = 0; i + 1 < cols.length; i++) {
    const a = (cols[i] as (typeof cols)[number]).x1;
    const b = (cols[i + 1] as (typeof cols)[number]).x0;
    k.add(k.block(a, yb - 0.05, FLOOR, b, H, CEIL), C.bulkhead);
    plate(
      k,
      [
        [a, H, FLOOR],
        [b, H, FLOOR],
        [b, H, CEIL],
        [a, H, CEIL],
      ],
      [0, 1, 0],
      C.hull,
      0.52,
      40 + i,
    );
  }
}

/** A floor's planks, its back wall with its boards, the lining of its west wall, and its lamp. */
function shell(r: Room): void {
  const { k, x0, x1, yb, H, z0, z1 } = r;
  for (let y = yb, j = 0; y < H - 0.02; y += 0.3, j++)
    r.add(
      k.block(x0, y + 0.015, z0 - 0.03, x1, Math.min(H, y + 0.29), z0),
      C.roomFloor,
      0.86 + hash2(j, Math.round(x0 * 3), 4) * 0.24,
    );
  r.add(k.block(x0, yb - 0.06, z0, x1, yb, z1), C.roomWood);
  for (let x = x0 + 0.42; x < x1 - 0.1; x += 0.42)
    r.add(k.block(x, yb, z0, x + 0.03, yb + 0.012, z1), C.roomWood, 0.7);
  r.add(k.block(x0, yb, z0 + 0.12, x1, yb + 0.02, z0 + 0.16), C.darkWood);
  r.add(k.block(x0, yb, z0, x0 + 0.04, H - 0.03, z1), C.roomWood, 0.85);
  // A hanging lamp near the open face, so it shows under the floor above.
  const lx = r.mx + 0.4;
  const lz = z1 - 0.24;
  r.add(k.block(lx - 0.012, H - 0.5, lz + 0.06, lx + 0.012, H - 0.48, z1), C.hullDark);
  k.addGlow(k.ball(lx, H - 0.49, lz, 0.075), GLOW.lamp);
  r.lamp(lx, H - 0.6, lz - 0.05);
}

/** The engine room through both floors: furnace, boiler, catwalk, stair and coal. */
function engine(r: Room): void {
  const { k, x0, x1, yb, H, z0 } = r;
  // The furnace against the back wall, its mouth lit, a grate across it and a flue to the deck.
  const fx0 = x0 + 1.9;
  const fx1 = Math.min(x1 - 0.5, fx0 + 1.5);
  r.add(k.block(fx0, yb, z0, fx1, yb + 0.6, z0 + 1.2, 0.07), C.soot);
  r.add(k.block(fx0 - 0.06, yb, z0 + 1.2, fx1 + 0.06, yb + 0.66, z0 + 1.3, 0.03), C.brassDark);
  const mx0 = fx0 + 0.35;
  const mx1 = fx1 - 0.35;
  k.addGlow(k.block(mx0, yb + 0.6, z0 + 0.22, mx1, yb + 0.612, z0 + 0.72), GLOW.furnace);
  for (let x = mx0 + 0.12; x < mx1 - 0.05; x += 0.16)
    r.add(k.block(x, yb + 0.6, z0 + 0.22, x + 0.035, yb + 0.64, z0 + 0.72), C.coal);
  r.add(k.drum((fx0 + fx1) / 2, yb + 0.3, z0 + 1.3, CEIL, 0.2, 0.17, 14), C.soot);
  r.lamp((mx0 + mx1) / 2, yb + 1.0, z0 + 0.5, FIRE, 3.6);
  // The boiler, banded in brass, and its pipe into the furnace.
  const bx = x0 + 1.4;
  r.add(k.drum(bx, yb + 0.42, z0, z0 + 1.55, 0.36, 0.36, 20), C.hull);
  for (const z of [z0 + 0.3, z0 + 0.9, z0 + 1.45])
    r.add(k.drum(bx, yb + 0.42, z, z + 0.07, 0.38, 0.38, 20), C.brass);
  r.add(k.ball(bx, yb + 0.42, z0 + 1.55, 0.36, 1, 1, 0.45), C.hull);
  r.add(k.block(bx + 0.3, yb + 0.3, z0 + 1.0, fx0, yb + 0.42, z0 + 1.1), C.brassDark);
  // The catwalk at the upper floor's height along the back, with its rail, and the stair up to it.
  r.add(k.block(x0, yb, MID0, x1, yb + 0.5, MID1), C.hullDark);
  for (let x = x0 + 0.3; x < x1; x += 0.7)
    r.add(k.block(x, yb + 0.46, MID1, x + 0.03, yb + 0.49, MID1 + 0.4), C.hullDark);
  r.add(k.block(x0, yb + 0.45, MID1 + 0.38, x1, yb + 0.5, MID1 + 0.42), C.brass);
  const steps = 6;
  for (let s = 0; s < steps; s++) {
    const sx = x0 + 0.05 + s * 0.2;
    r.add(
      k.block(sx, yb + 0.5, z0, sx + 0.2, yb + 0.95, z0 + ((s + 1) * (MID1 - z0)) / steps),
      C.plank,
      0.85 + (s % 2) * 0.1,
    );
  }
  // Coal heaped in the corner by the furnace.
  for (let j = 0; j < 7; j++)
    r.add(
      k.ball(
        fx1 + 0.12 + hash2(j, 1, 2) * 0.35,
        yb + 0.3 + hash2(j, 2, 2) * 0.5,
        z0 + 0.05,
        0.1 + hash2(j, 3, 2) * 0.08,
      ),
      C.coal,
    );
  // A lamp high up over the catwalk.
  k.addGlow(k.ball(r.mx + 0.4, H - 0.5, CEIL - 0.3, 0.08), GLOW.lamp);
  r.lamp(r.mx + 0.4, H - 0.6, CEIL - 0.35);
}

/** What stands against the back wall of one floor of a room. */
export function fill(r: Room, kind: Kind, stair: boolean): void {
  const { k, x0, x1, yb, z0 } = r;
  let e = x1;
  if (stair) {
    // The stair up to the floor above, at the prow end.
    const steps = 5;
    for (let s = 0; s < steps; s++) {
      const sx = x1 - 0.05 - (steps - s) * 0.19;
      r.add(
        k.block(sx, yb, z0, sx + 0.19, yb + 0.45, z0 + ((s + 1) * (MID1 - z0)) / steps),
        C.plank,
        0.85 + (s % 2) * 0.1,
      );
    }
    e = x1 - 1.05;
  }
  const w = e - x0;
  switch (kind) {
    case "forge": {
      // The hearth with its coals and a hood over it, an anvil, a quench tub and tongs on the wall.
      r.against(x0 + 0.2, x0 + 1.4, 0.45, 0.32, C.walls[1] as THREE.Color, 0.03);
      k.addGlow(
        k.block(x0 + 0.3, yb + 0.06, z0 + 0.32, x0 + 1.3, yb + 0.38, z0 + 0.34),
        GLOW.coals,
      );
      r.add(
        k.hullOf([
          [x0 + 0.15, yb, z0 + 0.62],
          [x0 + 1.45, yb, z0 + 0.62],
          [x0 + 0.15, yb + 0.5, z0 + 0.62],
          [x0 + 1.45, yb + 0.5, z0 + 0.62],
          [x0 + 0.55, yb, r.z1],
          [x0 + 1.05, yb, r.z1],
          [x0 + 0.55, yb + 0.2, r.z1],
          [x0 + 1.05, yb + 0.2, r.z1],
        ]),
        C.soot,
      );
      r.lamp(x0 + 0.8, yb + 0.7, z0 + 0.45, FIRE, 2.6);
      const ax = x0 + 2.1;
      r.add(k.block(ax - 0.1, yb + 0.55, z0, ax + 0.1, yb + 0.75, z0 + 0.22), C.darkWood);
      r.add(
        k.block(ax - 0.24, yb + 0.56, z0 + 0.22, ax + 0.24, yb + 0.74, z0 + 0.33, 0.03),
        C.hullDark,
      );
      r.add(k.drum(x0 + 3.1, yb + 0.35, z0, z0 + 0.3, 0.22, 0.24, 16), C.darkWood);
      for (let j = 0; j < 4; j++)
        r.add(
          k.block(x0 + 2.4 + j * 0.16, yb, z0 + 0.25, x0 + 2.43 + j * 0.16, yb + 0.03, z0 + 0.62),
          C.steel,
        );
      break;
    }
    case "vault": {
      // Gold heaped on the floor, a brass-bound chest and bars on a shelf.
      const heaps = Math.max(2, Math.floor(w / 1.4));
      for (let j = 0; j < heaps; j++) {
        const cx = x0 + 0.7 + (j * (w - 1.4)) / Math.max(1, heaps - 1);
        r.add(k.ball(cx, yb + 0.45, z0, 0.42 + (j % 2) * 0.1, 1.1, 0.9, 0.55), C.gold);
      }
      const cx = r.mx;
      r.add(k.block(cx - 0.32, yb + 0.05, z0, cx + 0.32, yb + 0.4, z0 + 0.3, 0.03), C.darkWood);
      for (const x of [cx - 0.22, cx + 0.18])
        r.add(k.block(x, yb + 0.04, z0, x + 0.05, yb + 0.41, z0 + 0.31), C.brass);
      r.add(k.block(x0 + 0.1, yb, z0 + 0.5, x1 - 0.1, yb + 0.22, z0 + 0.54), C.darkWood);
      for (let x = x0 + 0.2; x < x1 - 0.3; x += 0.22)
        if (hash2(Math.round(x * 9), 1, 6) < 0.6)
          r.add(k.block(x, yb + 0.03, z0 + 0.54, x + 0.16, yb + 0.15, z0 + 0.62), C.gold, 0.85);
      break;
    }
    case "stores": {
      // Crates stacked against the wall, barrels and sacks.
      let x = x0 + 0.15;
      for (let j = 0; x < e - 0.5; j++) {
        const s = 0.32 + hash2(j, 1, 8) * 0.18;
        r.against(x, x + s, s, s, C.plank, 0.025);
        if (hash2(j, 2, 8) < 0.5)
          r.add(
            k.block(x + 0.04, yb, z0 + s, x + s - 0.06, yb + s - 0.08, z0 + s + 0.22, 0.02),
            C.plank,
            0.9,
          );
        x += s + 0.06;
        if (j % 3 === 1) {
          r.add(k.drum(x + 0.18, yb + 0.25, z0, z0 + 0.4, 0.17, 0.17, 14), C.darkWood);
          r.add(k.drum(x + 0.18, yb + 0.25, z0 + 0.16, z0 + 0.2, 0.18, 0.18, 14), C.hullDark);
          x += 0.42;
        }
      }
      for (let j = 0; j < 3; j++)
        r.add(k.ball(x0 + 0.6 + j * 0.9, yb + 0.6, z0 + 0.12, 0.16, 1.2, 1, 0.8), col3(j));
      break;
    }
    case "armoury": {
      // Spears in a rack, shields on the wall in the crews' colours, and a suit on its stand.
      r.add(k.block(x0 + 0.15, yb, z0 + 0.42, x0 + 1.6, yb + 0.12, z0 + 0.46), C.darkWood);
      for (let j = 0; j < 6; j++) {
        const x = x0 + 0.25 + j * 0.25;
        r.add(k.block(x, yb + 0.04, z0, x + 0.025, yb + 0.07, z0 + 0.78), C.darkWood);
        r.add(k.block(x - 0.01, yb + 0.03, z0 + 0.78, x + 0.035, yb + 0.08, z0 + 0.88), C.steel);
      }
      for (let j = 0; j < 3; j++) {
        const sx = x0 + 2.0 + j * 0.42;
        if (sx > e - 0.3) break;
        const g = new THREE.CylinderGeometry(0.17, 0.17, 0.04, 18);
        g.rotateX(Math.PI / 2);
        const p = k.P(sx, yb + 0.03, z0 + 0.5);
        g.translate(p.x, p.y, p.z);
        r.add(g, C.cloth[j] as THREE.Color);
        r.add(k.ball(sx, yb + 0.06, z0 + 0.5, 0.05), C.brass);
      }
      break;
    }
    case "bunks": {
      // Bunks two high along the wall, each with a blanket and a pillow.
      for (let x = x0 + 0.15, j = 0; x + 1.15 < e; x += 1.3, j++) {
        for (const x2 of [x, x + 1.15])
          r.add(k.block(x2, yb + 0.02, z0, x2 + 0.05, yb + 0.5, z0 + 0.8), C.darkWood);
        for (const [b, zb] of [
          [0, z0 + 0.14],
          [1, z0 + 0.52],
        ] as const) {
          r.add(k.block(x, yb, zb, x + 1.2, yb + 0.48, zb + 0.06), C.darkWood);
          r.add(k.block(x + 0.05, yb + 0.02, zb + 0.06, x + 1.15, yb + 0.46, zb + 0.12), C.trim);
          r.add(
            k.block(x + 0.35, yb + 0.01, zb + 0.11, x + 1.13, yb + 0.47, zb + 0.17, 0.02),
            C.cloth[(j * 2 + b) % C.cloth.length] as THREE.Color,
          );
          r.add(
            k.block(x + 0.08, yb + 0.06, zb + 0.12, x + 0.3, yb + 0.36, zb + 0.2, 0.03),
            C.trim,
            1.05,
          );
        }
      }
      break;
    }
    case "galley": {
      // The stove, its firebox lit, pots on it, a table with bowls, and pans on the wall.
      r.against(x0 + 0.2, x0 + 1.1, 0.45, 0.42, C.hullDark, 0.03);
      k.addGlow(
        k.block(x0 + 0.4, yb + 0.452, z0 + 0.08, x0 + 0.9, yb + 0.46, z0 + 0.22),
        GLOW.coals,
      );
      r.add(k.drum(x0 + 0.45, yb + 0.22, z0 + 0.42, z0 + 0.62, 0.13, 0.12, 14), C.brassDark);
      r.add(k.drum(x0 + 0.85, yb + 0.24, z0 + 0.42, z0 + 0.56, 0.11, 0.11, 14), C.steel);
      r.lamp(x0 + 0.65, yb + 0.7, z0 + 0.3, FIRE, 2.0);
      const tx = x0 + 1.6;
      r.add(k.block(tx, yb + 0.1, z0 + 0.36, tx + 1.3, yb + 0.6, z0 + 0.42), C.darkWood);
      for (const x of [tx + 0.05, tx + 1.2])
        r.add(k.block(x, yb + 0.15, z0, x + 0.05, yb + 0.55, z0 + 0.36), C.darkWood);
      for (let j = 0; j < 3; j++)
        r.add(k.ball(tx + 0.3 + j * 0.35, yb + 0.35, z0 + 0.42, 0.07, 1, 1, 0.5), C.trim);
      for (let j = 0; j < 3; j++) {
        const g = new THREE.CylinderGeometry(0.09, 0.09, 0.02, 14);
        g.rotateX(Math.PI / 2);
        const p = k.P(tx + 0.2 + j * 0.3, yb + 0.02, z0 + 0.7);
        g.translate(p.x, p.y, p.z);
        r.add(g, C.brassDark);
      }
      break;
    }
    case "workshop": {
      // A bench with a vice and tools, a wheel on the wall, and spares on a shelf.
      r.add(k.block(x0 + 0.2, yb, z0 + 0.36, x0 + 2.0, yb + 0.45, z0 + 0.42), C.darkWood);
      for (const x of [x0 + 0.25, x0 + 1.9])
        r.add(k.block(x, yb + 0.05, z0, x + 0.05, yb + 0.4, z0 + 0.36), C.darkWood);
      r.add(k.block(x0 + 1.5, yb + 0.15, z0 + 0.42, x0 + 1.7, yb + 0.35, z0 + 0.55), C.hullDark);
      for (let j = 0; j < 5; j++)
        r.add(
          k.block(x0 + 0.35 + j * 0.18, yb, z0 + 0.55, x0 + 0.38 + j * 0.18, yb + 0.03, z0 + 0.8),
          C.steel,
        );
      const g = new THREE.TorusGeometry(0.22, 0.05, 8, 18);
      const p = k.P(x0 + 2.6, yb + 0.05, z0 + 0.55);
      g.translate(p.x, p.y, p.z);
      r.add(g, C.brass);
      r.add(k.ball(x0 + 2.6, yb + 0.05, z0 + 0.55, 0.06), C.brassDark);
      r.add(k.block(x0 + 3.0, yb, z0 + 0.5, e - 0.15, yb + 0.25, z0 + 0.54), C.darkWood);
      for (let x = x0 + 3.05; x < e - 0.3; x += 0.25)
        r.add(k.drum(x + 0.08, yb + 0.12, z0 + 0.54, z0 + 0.66, 0.07, 0.07, 10), C.steel, 0.9);
      break;
    }
    case "chart": {
      // The chart table with a map spread on it, a globe, a chart on the wall and a telescope.
      r.add(k.block(x0 + 0.4, yb + 0.1, z0 + 0.38, x0 + 1.9, yb + 0.65, z0 + 0.44), C.darkWood);
      for (const x of [x0 + 0.45, x0 + 1.8])
        r.add(k.block(x, yb + 0.15, z0, x + 0.05, yb + 0.6, z0 + 0.38), C.darkWood);
      r.add(k.block(x0 + 0.55, yb + 0.15, z0 + 0.44, x0 + 1.7, yb + 0.6, z0 + 0.45), C.trim);
      r.add(k.block(x0 + 0.5, yb, z0 + 0.5, x0 + 1.8, yb + 0.012, z0 + 0.92), C.trim, 0.95);
      r.add(k.block(x0 + 2.4, yb + 0.25, z0, x0 + 2.45, yb + 0.3, z0 + 0.4), C.brassDark);
      r.add(k.ball(x0 + 2.42, yb + 0.28, z0 + 0.52, 0.15), C.cloth[1] as THREE.Color);
      r.add(k.block(x0 + 2.9, yb + 0.1, z0 + 0.45, x0 + 3.5, yb + 0.2, z0 + 0.53, 0.02), C.brass);
      break;
    }
    default:
      break;
  }
}

/** A sack's colour. */
function col3(j: number): THREE.Color {
  return new THREE.Color("#9a845c").multiplyScalar(0.9 + (j % 3) * 0.08);
}
