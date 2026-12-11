import { CITIES, type CitySize, type Edge } from "@idlin/sim";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { DECK_Z, legsOf, OPEN_ROW, PAD, stacksOf, TALL_TOP, walkingLeg } from "../landing/city.ts";
import { cityOf } from "./city.ts";
import { Kit } from "./city-kit.ts";
import { LIFE, PUFFS, puffsAt } from "./city-sky.ts";
import type { Stand3 } from "./frame.ts";
import { LOOK } from "./look.ts";

const stand = (size: CitySize, rampSide: Edge): Stand3 =>
  ({ size, landing: { city: { x: 40, y: 30 }, rampSide } }) as unknown as Stand3;

const lum = (r: number, g: number, b: number): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Every mesh under `o`, with its matrix to the world worked out. */
function meshes(o: THREE.Object3D): THREE.Mesh[] {
  o.updateMatrixWorld(true);
  const out: THREE.Mesh[] = [];
  o.traverse((n) => {
    if (n instanceof THREE.Mesh) out.push(n);
  });
  return out;
}

/** Vertex `i` of a mesh where it stands in the world, in three's axes. */
const V = new THREE.Vector3();
function at(m: THREE.Mesh, p: THREE.BufferAttribute, i: number): [number, number, number] {
  V.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(m.matrixWorld);
  return [V.x, V.y, V.z];
}

describe("the 3D city", () => {
  for (const size of [1, 2] as const)
    for (const side of ["south", "east", "west"] as const)
      it(`city ${size} with its ramp ${side} stands on its yard, inside its feet and under 14`, () => {
        const city = cityOf(stand(size, side));
        const [W, H] = CITIES[size].hull;
        const legs = legsOf(size);
        const xs = legs.map((l) => l.foot[0]);
        const ys = legs.map((l) => l.foot[1]);
        const [x0, x1] = [
          40 + Math.min(...xs, -2) - PAD - 1.4,
          40 + Math.max(...xs, W + 2) + PAD + 1.4,
        ];
        const [y0, y1] = [
          30 + Math.min(...ys, 0) - PAD - 1.4,
          30 + Math.max(...ys, H + 2) + PAD + 1.4,
        ];
        let n = 0;
        for (const m of meshes(city.group)) {
          if (m.material instanceof THREE.ShaderMaterial) continue;
          const p = m.geometry.getAttribute("position") as THREE.BufferAttribute;
          for (let i = 0; i < p.count; i++) {
            const [x, z, y] = at(m, p, i);
            expect(Number.isFinite(x + y + z)).toBe(true);
            expect(x).toBeGreaterThanOrEqual(x0);
            expect(x).toBeLessThanOrEqual(x1);
            expect(y).toBeGreaterThanOrEqual(y0);
            expect(y).toBeLessThanOrEqual(y1);
            // The pads and the ramp's foot sit a little into the ground.
            expect(z).toBeGreaterThanOrEqual(-0.3);
            expect(z).toBeLessThanOrEqual(TALL_TOP + 0.01);
            n++;
          }
        }
        expect(n).toBeGreaterThan(10000);
        // A light in each room column and one at the lantern.
        expect(city.lights.length).toBe(6);
      });

  for (const size of [1, 2] as const)
    it(`city ${size} stands nothing on the open deck's rows, where citizens aboard stand`, () => {
      const city = cityOf(stand(size, "south"));
      const [W, H] = CITIES[size].hull;
      let deck = 0;
      for (const m of meshes(city.group)) {
        if (m.material instanceof THREE.ShaderMaterial) continue;
        const p = m.geometry.getAttribute("position") as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) {
          const [wx, z, wy] = at(m, p, i);
          const [x, y] = [wx - 40, wy - 30];
          // Short of the bollards and rope along the rail.
          if (x < 0.5 || x > W - 0.5 || y < OPEN_ROW + 0.25 || y > H - 0.85) continue;
          if (z > DECK_Z - 0.05 && z <= DECK_Z + 0.01) deck++;
          expect(z > DECK_Z + 0.01 && z < DECK_Z + 2, `(${x}, ${y}, ${z})`).toBe(false);
        }
      }
      expect(deck).toBeGreaterThan(1000);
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
    // The rooms do take a baked light, and it stays well under the threshold, which leaves room
    // for the sun and the sky on top of it.
    expect(baked).toBeGreaterThan(0.05);
    expect(baked).toBeLessThan(LOOK.bloom.threshold * 0.6);
    expect(glow).toBeGreaterThan(0.2);
    expect(glow).toBeLessThan(LOOK.bloom.threshold);
  });
});

describe("the city's smoke", () => {
  it("is the same at the same tick and moves from one tick to the next", () => {
    const a = puffsAt(1, 40, 30, 3600);
    expect(puffsAt(1, 40, 30, 3600)).toEqual(a);
    const b = puffsAt(1, 40, 30, 3601);
    expect(b).not.toEqual(a);
    // A whole life later every puff is back where it was.
    const c = puffsAt(1, 40, 30, 3600 + LIFE);
    for (const [i, p] of a.entries()) {
      const q = c[i] as (typeof c)[number];
      expect(q.x).toBeCloseTo(p.x, 6);
      expect(q.y).toBeCloseTo(p.y, 6);
      expect(q.z).toBeCloseTo(p.z, 6);
    }
  });

  it("rises from the stacks' tops and is laid furthest first", () => {
    const tops = Math.min(...stacksOf(1).map((s) => s.top));
    const puffs = puffsAt(1, 40, 30, 1234);
    expect(puffs).toHaveLength(stacksOf(1).length * PUFFS);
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
  /** The leg part of `city` whose pivot sits at `p`. */
  const partAt = (city: ReturnType<typeof cityOf>, p: THREE.Vector3): THREE.Object3D => {
    const found = city.group.children.find(
      (c) => c !== city.body && !city.earth.includes(c) && c.position.distanceTo(p) < 1e-9,
    );
    if (!found) throw new Error("no part there");
    return found;
  };

  for (const size of [1, 2] as const)
    it(`city ${size}'s legs stay joined at the knee and ankle through a step, and park again`, () => {
      const city = cityOf(stand(size, "south"));
      const k = new Kit(40, 30);
      const legs = legsOf(size);
      const steps = legs.map((l, i) => walkingLeg(l, i % 2 ? 1.5 : -1, i % 2 ? 0.8 : 0, 0.4));
      city.pose(steps, 0.4);
      city.group.updateMatrixWorld(true);
      expect(city.body.position.y).toBe(0.4);
      for (const [i, l] of legs.entries()) {
        const w = steps[i] as (typeof steps)[number];
        const thigh = partAt(city, k.P(...w.hip));
        const shin = partAt(city, k.P(...w.knee));
        partAt(city, k.P(...w.ankle));
        // The parked knee, carried by the thigh, lands on the walking knee; the same for the
        // shin and the ankle.
        const knee = thigh.localToWorld(k.P(...l.knee).sub(k.P(...l.hip)));
        expect(knee.distanceTo(k.P(...w.knee))).toBeLessThan(1e-6);
        const ankle = shin.localToWorld(k.P(...l.ankle).sub(k.P(...l.knee)));
        expect(ankle.distanceTo(k.P(...w.ankle))).toBeLessThan(1e-6);
      }
      city.pose(null, 0);
      expect(city.body.position.y).toBe(0);
      for (const l of legs) {
        expect(partAt(city, k.P(...l.hip)).quaternion.w).toBe(1);
        expect(partAt(city, k.P(...l.knee)).quaternion.w).toBe(1);
        partAt(city, k.P(...l.ankle));
      }
    });
});
