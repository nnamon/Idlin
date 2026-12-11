import { CITIES, type CitySize, type Edge } from "@idlin/sim";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { legsOf } from "../landing/city.ts";
import { cityOf } from "./city.ts";
import { Kit } from "./city-kit.ts";
import { VENTS } from "./city-lamp.ts";
import { shinOf } from "./city-legs.ts";
import { LIFE, PUFFS, puffsAt } from "./city-sky.ts";
import type { Stand3 } from "./frame.ts";
import { LOOK } from "./look.ts";
import {
  bodyLift,
  CX,
  LEVELS,
  legsAt,
  parkedLegs,
  ROWS,
  rIn,
  rOut,
  shiftOf,
  WALK_LIFT,
  walkIndex,
  winchAt,
  Z,
} from "./sitter.ts";

const stand = (size: CitySize, rampSide: Edge): Stand3 =>
  ({ size, landing: { city: { x: 40, y: 30 }, rampSide } }) as unknown as Stand3;

const lum = (r: number, g: number, b: number): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Every mesh under `o`, with its matrix to the world worked out. */
function meshes(o: THREE.Object3D): THREE.Mesh[] {
  o.updateMatrixWorld(true);
  const out: THREE.Mesh[] = [];
  o.traverse((n) => {
    if (n instanceof THREE.Mesh && n.visible) out.push(n);
  });
  return out;
}

/** Vertex `i` of a mesh where it stands in the world, in three's axes. */
const V = new THREE.Vector3();
function at(m: THREE.Mesh, p: THREE.BufferAttribute, i: number): [number, number, number] {
  V.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(m.matrixWorld);
  return [V.x, V.y, V.z];
}

/** Every solid vertex of a city in hull tiles of the Sitter: x east, y south, z up. */
function* solids(
  city: ReturnType<typeof cityOf>,
  size: CitySize,
): Generator<[number, number, number]> {
  const ox = 40 + shiftOf(size);
  for (const m of meshes(city.group)) {
    if (m.material instanceof THREE.ShaderMaterial) continue;
    if (city.earth.some((e) => e === m.parent)) continue;
    const p = m.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const [x, z, y] = at(m, p, i);
      yield [x - ox, y - 30, z];
    }
  }
}

describe("the 3D city", () => {
  for (const size of [1, 2] as const)
    for (const side of ["south", "east", "west"] as const)
      it(`city ${size} with its ramp ${side} stands round its drum, on the ground and under its mast`, () => {
        const city = cityOf(stand(size, side));
        let n = 0;
        // The ramp's gangway runs out to the sim's ramp, two tiles past the hull's end.
        const [W] = CITIES[size].hull;
        const reach = side === "south" ? 0 : W / 2 + 2.1;
        for (const [x, y, z] of solids(city, size)) {
          expect(Number.isFinite(x + y + z)).toBe(true);
          // Feet 7 out from the wall, the pads round them.
          expect(Math.hypot(x - CX, y - 4)).toBeLessThan(
            Math.max(reach, rOut(Z.waist) + 7 + 1.6 + 0.1),
          );
          expect(z).toBeGreaterThanOrEqual(-0.3);
          expect(z).toBeLessThanOrEqual(Z.mast + 0.01);
          n++;
        }
        expect(n).toBeGreaterThan(10000);
        // A light on each floor, one in the furnace hall and one at the lantern.
        expect(city.lights.length).toBe(5);
      });

  it("keeps the first city under 120 thousand triangles", () => {
    const city = cityOf(stand(1, "east"));
    let tris = 0;
    for (const m of meshes(city.group)) {
      if (m.material instanceof THREE.ShaderMaterial) continue;
      const p = m.geometry.getAttribute("position") as THREE.BufferAttribute;
      tris += (m.geometry.index?.count ?? p.count) / 3;
    }
    expect(tris).toBeLessThan(120_000);
  });

  it("puts nothing on any floor's or the terrace's front two tiles, where citizens aboard stand", () => {
    const city = cityOf(stand(1, "south"));
    for (const [x, y, z] of solids(city, 1))
      for (const [i, f] of LEVELS.entries()) {
        if (z <= f + 0.05 || z >= f + 1.7) continue;
        if (y <= (ROWS[0] as number) - 0.25 || y >= (ROWS[1] as number) + 0.25) continue;
        const r = i === 3 ? rOut(Z.rim) - 0.6 : rIn(f + 1) - 0.6;
        if (Math.hypot(x - CX, y - 4) >= r) continue;
        expect.fail(
          `a solid at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) over level ${i}`,
        );
      }
  });

  it("makes the lantern the highest lit thing, with nothing on the city over its cap but the mast", () => {
    const city = cityOf(stand(1, "south"));
    let glowTop = 0;
    for (const m of meshes(city.group)) {
      if (!(m.material instanceof THREE.MeshBasicMaterial)) continue;
      const p = m.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) glowTop = Math.max(glowTop, at(m, p, i)[1]);
    }
    expect(glowTop).toBeGreaterThan(Z.gallery);
    expect(glowTop).toBeLessThan(Z.cap);
    // Over the gallery's floor there is only the lamp: its rail, lantern, cap, mast and stays.
    for (const [x, y, z] of solids(city, 1))
      if (z > Z.gallery - 0.25)
        expect(Math.hypot(x - 15, y - 3), `(${x}, ${y}, ${z})`).toBeLessThan(2.6);
  });

  it("keeps the light baked into the rooms, and every lamp and window, under the bloom threshold", () => {
    const city = cityOf(stand(1, "south"));
    let baked = 0;
    let glow = 0;
    for (const m of meshes(city.group)) {
      const c = m.geometry.getAttribute("color") as THREE.BufferAttribute | undefined;
      const l = m.geometry.getAttribute("roomLight") as THREE.BufferAttribute | undefined;
      if (!c) continue;
      const glows = m.material instanceof THREE.MeshBasicMaterial;
      for (let i = 0; i < c.count; i++) {
        if (l && !glows)
          baked = Math.max(
            baked,
            lum(l.getX(i) * c.getX(i), l.getY(i) * c.getY(i), l.getZ(i) * c.getZ(i)),
          );
        else if (glows) glow = Math.max(glow, lum(c.getX(i), c.getY(i), c.getZ(i)));
      }
    }
    expect(baked).toBeGreaterThan(0.05);
    expect(baked).toBeLessThan(LOOK.bloom.threshold * 0.6);
    expect(glow).toBeGreaterThan(0.2);
    expect(glow).toBeLessThan(LOOK.bloom.threshold);
  });

  for (const size of [1, 2] as const)
    it(`gives city ${size} broken earth for every leg the walk has, and some only for its own six`, () => {
      const city = cityOf(stand(size, "south"));
      expect(city.earth).toHaveLength(legsOf(size).length);
      const full = city.earth.filter((e) => e.children.length > 0).length;
      expect(full).toBe(6);
      for (const i of walkIndex(size))
        expect((city.earth[i] as THREE.Object3D).children.length).toBeGreaterThan(0);
    });

  for (const size of [1, 2] as const)
    it(`hangs city ${size}'s winch hook where the winch line is drawn to, parked and lifted`, () => {
      const city = cityOf(stand(size, "east"));
      for (const ride of [0, 1.5]) {
        city.pose(null, ride);
        // The point live.ts runs the line to, back into the Sitter's own tiles.
        const [wx, wy, wz] = winchAt(size, bodyLift(ride));
        const hx = wx - shiftOf(size);
        let lowest = Number.POSITIVE_INFINITY;
        let n = 0;
        for (const [x, y, z] of solids(city, size)) {
          if (Math.abs(x - hx) > 0.2 || Math.abs(y - wy) > 0.2) continue;
          if (z < wz - 1.5 || z > wz + 0.4) continue;
          lowest = Math.min(lowest, z);
          n++;
        }
        // The hook block's vertices are there, its foot at the point, and nothing hangs under it.
        expect(n, `ride ${ride}`).toBeGreaterThan(8);
        expect(lowest).toBeCloseTo(wz, 2);
      }
    });
});

describe("the city's smoke", () => {
  it("is the same at the same tick and moves from one tick to the next", () => {
    const a = puffsAt(VENTS, 40, 30, 3600);
    expect(puffsAt(VENTS, 40, 30, 3600)).toEqual(a);
    expect(puffsAt(VENTS, 40, 30, 3601)).not.toEqual(a);
    const c = puffsAt(VENTS, 40, 30, 3600 + LIFE);
    for (const [i, p] of a.entries()) {
      const q = c[i] as (typeof c)[number];
      expect(q.x).toBeCloseTo(p.x, 6);
      expect(q.y).toBeCloseTo(p.y, 6);
      expect(q.z).toBeCloseTo(p.z, 6);
    }
  });

  it("rises from the flues' tops and is laid furthest first", () => {
    const tops = Math.min(...VENTS.map((s) => s.z));
    const puffs = puffsAt(VENTS, 40, 30, 1234);
    expect(puffs).toHaveLength(VENTS.length * PUFFS);
    for (const p of puffs) {
      expect(p.y).toBeGreaterThanOrEqual(tops);
      expect(p.age).toBeGreaterThanOrEqual(0);
      expect(p.age).toBeLessThan(1);
      expect(p.alpha).toBeGreaterThanOrEqual(0);
      expect(p.alpha).toBeLessThanOrEqual(1);
    }
    const depth = puffs.map((p) => 0.179 * p.x + 0.467 * p.y + p.z);
    for (let i = 1; i < depth.length; i++)
      expect(depth[i] as number).toBeGreaterThanOrEqual((depth[i - 1] as number) - 1e-9);
  });
});

describe("the 3D city's legs", () => {
  /** The leg part of `city` whose pivot sits at `p`, other than `not`. */
  const partsAt = (city: ReturnType<typeof cityOf>, p: THREE.Vector3): THREE.Object3D[] =>
    city.group.children.filter(
      (c) => c !== city.body && !city.earth.includes(c) && c.position.distanceTo(p) < 1e-6,
    );

  for (const size of [1, 2] as const)
    it(`city ${size}'s legs stay joined at hip, knee and ankle through a step, and park again`, () => {
      const city = cityOf(stand(size, "south"));
      const k = new Kit(40 + shiftOf(size), 30);
      const P = (p: readonly [number, number, number]): THREE.Vector3 => k.P(p[0], p[1], p[2]);
      const feet = legsOf(size).map((_, i) => ({ dx: i % 2 ? 1.5 : -1, z: i % 3 ? 0 : 0.8 }));
      const ride = 0.4;
      city.pose(feet, ride);
      city.group.updateMatrixWorld(true);
      const lift = bodyLift(ride);
      expect(city.body.position.y).toBeCloseTo(lift, 9);
      const walk = walkIndex(size);
      const legs = legsAt(
        walk.map((i) => feet[i] ?? null),
        lift,
      );
      const rest = parkedLegs();
      for (const [i, l] of legs.entries()) {
        const r = rest[i] as (typeof rest)[number];
        // The thigh at the hip, the knee's hub and sleeve at the knee, the ram and pad at the ankle.
        const [thigh] = partsAt(city, P(l.hip));
        const atKnee = partsAt(city, P(l.knee));
        const atAnkle = partsAt(city, P(l.ankle));
        expect(thigh).toBeDefined();
        expect(atKnee).toHaveLength(2);
        expect(atAnkle).toHaveLength(2);
        // The parked knee, carried by the thigh, lands on the walking knee.
        const knee = (thigh as THREE.Object3D).localToWorld(P(r.knee).sub(P(r.hip)));
        expect(knee.distanceTo(P(l.knee))).toBeLessThan(1e-6);
        // The sleeve points at the ankle and the ram at the knee, and the ram is still in the sleeve.
        const len = P(l.ankle).distanceTo(P(l.knee));
        const { sleeve, ram } = shinOf(r);
        expect(sleeve + ram - len).toBeGreaterThan(0.4);
        const turned = (parts: THREE.Object3D[]): THREE.Object3D => {
          const t = parts.find((p) => Math.abs(p.quaternion.w) < 1 - 1e-12);
          if (!t) throw new Error("no turned part");
          return t;
        };
        const sleeveDir = turned(atKnee)
          .localToWorld(P(r.ankle).sub(P(r.knee)))
          .sub(P(l.knee))
          .normalize();
        expect(sleeveDir.distanceTo(P(l.ankle).sub(P(l.knee)).normalize())).toBeLessThan(1e-6);
        const ramDir = turned(atAnkle)
          .localToWorld(P(r.knee).sub(P(r.ankle)))
          .sub(P(l.ankle))
          .normalize();
        expect(ramDir.distanceTo(P(l.knee).sub(P(l.ankle)).normalize())).toBeLessThan(1e-6);
      }
      city.pose(null, 0);
      city.group.updateMatrixWorld(true);
      expect(city.body.position.y).toBe(0);
      for (const l of rest) {
        for (const part of [
          ...partsAt(city, P(l.hip)),
          ...partsAt(city, P(l.knee)),
          ...partsAt(city, P(l.ankle)),
        ])
          expect(part.quaternion.w).toBeCloseTo(1, 9);
      }
    });

  it("keeps every ram in its sleeve through the longest shins the walk makes", () => {
    const rest = parkedLegs();
    for (let dx = -3; dx <= 3; dx += 0.5)
      for (const z of [0, 1, 2]) {
        const legs = legsAt(
          rest.map(() => ({ dx, z })),
          WALK_LIFT + 0.3,
        );
        for (const [i, l] of legs.entries()) {
          const len = Math.hypot(
            l.ankle[0] - l.knee[0],
            l.ankle[1] - l.knee[1],
            l.ankle[2] - l.knee[2],
          );
          const { sleeve, ram } = shinOf(rest[i] as (typeof rest)[number]);
          expect(sleeve + ram - len, `leg ${i} dx ${dx} z ${z}`).toBeGreaterThan(0.3);
        }
      }
  });
});
