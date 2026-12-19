import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  DUST_TICKS,
  type Fallen,
  LEAN,
  MARKED,
  MARKER_TALL,
  PLATE_AT,
  plantedAt,
  plateOf,
  takenSince,
} from "../landing/drops.ts";
import { Markers, markerGeometry } from "./drops.ts";
import type { Drop3 } from "./frame.ts";

const fallen = (id: number, kind: string, tick: number, extra: Partial<Fallen> = {}): Fallen => ({
  id,
  x: 10 + id,
  y: 20,
  tick,
  kind,
  ...extra,
});

describe("the markers on the tick", () => {
  it("marks rares, uniques, Adds and Acids, and no bundle, magic or salvage", () => {
    const drops = [
      fallen(1, "rare", 0),
      fallen(2, "unique", 0),
      fallen(3, "add", 0),
      fallen(4, "acid", 0),
      fallen(5, "magic", 0),
      fallen(6, "salvage", 0),
      fallen(7, "reroll", 0),
      fallen(8, "rare", 0, { bundle: { id: 8, by: 3, count: 2 } }),
    ];
    expect(plantedAt(drops, 10).map((p) => p.drop.id)).toEqual([1, 2, 3, 4]);
  });

  it("leans with dust on the tick a drop falls, stands with dust on the next, then stands bare", () => {
    const d = [fallen(1, "rare", 100), fallen(2, "unique", 100)];
    const [a, b] = plantedAt(d, 100);
    expect(Math.abs(a?.lean ?? 0)).toBe(LEAN);
    expect(Math.abs(b?.lean ?? 0)).toBe(LEAN);
    // Odd and even ids lean opposite ways.
    expect(Math.sign(a?.lean ?? 0)).toBe(-Math.sign(b?.lean ?? 0));
    expect(a?.dust).toBe(0);
    const next = plantedAt(d, 101)[0];
    expect(next?.lean).toBe(0);
    expect(next?.dust).toBe(1);
    const later = plantedAt(d, 100 + DUST_TICKS)[0];
    expect(later?.lean).toBe(0);
    expect(later?.dust).toBeNull();
  });

  it("raises dust where a marked drop was picked up, for two ticks, and none for one that went otherwise", () => {
    const before = [fallen(1, "rare", 0), fallen(2, "magic", 0), fallen(3, "unique", 0)];
    // Drop 1 picked up; drop 2 picked up but unmarked; drop 3 gone at lift-off, not picked up.
    let taken = takenSince(before, [1, 2], 50, []);
    expect(taken).toEqual([{ x: 11, y: 20, at: 50 }]);
    taken = takenSince([], [], 51, taken);
    expect(taken).toHaveLength(1);
    taken = takenSince([], [], 50 + DUST_TICKS, taken);
    expect(taken).toHaveLength(0);
  });
});

describe("the 3D markers", () => {
  it("stand as tall as the 2D markers, the rare and unique over a citizen", () => {
    for (const kind of MARKED) {
      const g = markerGeometry(kind);
      g.computeBoundingBox();
      const b = g.boundingBox as THREE.Box3;
      expect(b.min.y).toBeCloseTo(0, 3);
      expect(b.max.y).toBeCloseTo(MARKER_TALL[kind], 2);
      expect(b.max.y).toBeGreaterThan(1);
    }
  });

  it("turn the swallowtail's face toward the west and the viewer, so it takes the sun", () => {
    const g = markerGeometry("rare");
    const n = g.getAttribute("normal") as THREE.BufferAttribute;
    let west = 0;
    for (let i = 0; i < n.count; i++)
      if (n.getX(i) < -0.3 && n.getZ(i) > 0.5 && Math.abs(n.getY(i)) < 0.1) west++;
    expect(west).toBeGreaterThan(0);
  });

  it("plant each foot on the ground, lean the top east or west, and size the plate to the name", () => {
    const m = new Markers();
    const meshes = m.group.children.length;
    const tall = 2;
    const plate = plateOf("Last Call", 40);
    const drops: Drop3[] = [
      { id: 1, x: 5, y: 6, z: 0, kind: "rare", lean: 0, plate: [0, 0] },
      { id: 2, x: 9, y: 6, z: 0, kind: "unique", lean: 0, plate },
      { id: 3, x: 12, y: 6, z: 0, kind: "unique", lean: LEAN, plate },
    ];
    const ground = (x: number) => x / 10;
    m.update(drops, [{ x: 5, y: 6, z: 0, age: 0 }], tall, ground);
    const rare = m.group.children[0] as THREE.InstancedMesh;
    const unique = m.group.children[1] as THREE.InstancedMesh;
    const dust = m.group.children[5] as THREE.InstancedMesh;
    expect(rare.count).toBe(1);
    expect(unique.count).toBe(2);
    expect(dust.count).toBe(1);
    expect((m.group.children[2] as THREE.InstancedMesh).visible).toBe(false);
    const at = new THREE.Matrix4();
    const p = new THREE.Vector3();
    rare.getMatrixAt(0, at);
    p.setFromMatrixPosition(at);
    // Three's axes: x east, y up, z south.
    expect([p.x, p.y, p.z]).toEqual([5, 0.5, 6]);
    // The upright unique's plate middle: off the pole's side, at its height on the pole.
    const up = m.plateAt.get(2) as readonly number[];
    expect(up[0]).toBeCloseTo(9 + (PLATE_AT.x + plate[0] / 2) * tall, 5);
    expect(up[1]).toBeCloseTo(6, 5);
    expect(up[2]).toBeCloseTo(0.9 + (PLATE_AT.top - plate[1] / 2) * tall, 5);
    // A leaning unique still draws its plate, leaning east with its pole, but takes no level
    // lettering on that tick.
    expect(m.plateAt.has(3)).toBe(false);
    const plates = m.group.children[4] as THREE.InstancedMesh;
    expect(plates.count).toBe(2);
    const leanAt = new THREE.Vector3(0.5, 0.5, 0);
    plates.getMatrixAt(1, at);
    leanAt.applyMatrix4(at);
    expect(leanAt.x - 12).toBeGreaterThan((up[0] as number) - 9);
    expect(leanAt.y - 1.2).toBeLessThan((up[2] as number) - 0.9);
    // A frame with nothing on the ground hides every mesh and builds none.
    m.update([], [], tall, ground);
    expect(m.group.children.length).toBe(meshes);
    expect(m.group.children.every((c) => !c.visible)).toBe(true);
    expect(m.plateAt.size).toBe(0);
  });

  it("size the plate as the 2D marker does, wider for a longer name", () => {
    const [w, h] = plateOf("Last Call", 40);
    expect(w).toBeGreaterThanOrEqual(160 / 250);
    expect(h).toBeGreaterThan(0);
    expect(plateOf("The Long Name Of A Very Old Blade", 40)[0]).toBeGreaterThan(w);
  });
});
