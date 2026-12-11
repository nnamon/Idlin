import { landingFor } from "@idlin/sim";
import * as THREE from "three";
import { expect, it } from "vitest";
import { planGround } from "../landing/ground.ts";
import type { Stand3 } from "./frame.ts";
import { fieldOf, waterMesh } from "./ground.ts";
import { layCountry } from "./layout.ts";
import { rockOf } from "./rock.ts";
import { grassOf, normals, woodsOf } from "./woods.ts";

// One NaN in a position, normal or colour reaches the bloom pass and blacks the whole frame.
it("builds the country's meshes with every number finite and every normal of length one", () => {
  const landing = landingFor(1, { seed: 1, size: "large", biome: "crags", level: 5 });
  const plan = planGround(landing);
  const f = fieldOf({ landing, grid: plan.grid } as unknown as Stand3);
  const c = layCountry(f, plan.places);
  const built: [string, THREE.Object3D][] = [
    ["woods", woodsOf(f, c.trees)],
    ["grass", grassOf(f, c.tufts)],
    ["rock", rockOf(f, c.bodies, c.pieces, c.boulders) as THREE.Mesh],
    ["water", waterMesh(f)],
  ];
  const bad: string[] = [];
  let meshes = 0;
  for (const [name, o] of built)
    o.traverse((n) => {
      if (!(n instanceof THREE.Mesh)) return;
      meshes++;
      const arrays: [string, ArrayLike<number>][] = Object.entries(n.geometry.attributes).map(
        ([k, a]) => [k, (a as THREE.BufferAttribute).array],
      );
      if (n instanceof THREE.InstancedMesh) arrays.push(["matrix", n.instanceMatrix.array]);
      for (const [k, arr] of arrays)
        for (let i = 0; i < arr.length; i++)
          if (!Number.isFinite(arr[i] as number)) {
            bad.push(`${name} ${k}`);
            break;
          }
      const nor = n.geometry.getAttribute("normal") as THREE.BufferAttribute | undefined;
      if (name !== "water" && nor)
        for (let i = 0; i < nor.count; i++)
          if (Math.abs(Math.hypot(nor.getX(i), nor.getY(i), nor.getZ(i)) - 1) > 0.01) {
            bad.push(`${name} normal ${i}`);
            break;
          }
    });
  expect(meshes).toBeGreaterThan(20);
  expect(bad).toEqual([]);
});

it("points a vertex with no triangle of its own, or only flat ones, straight up", () => {
  // Vertex 3 is in no triangle; 4 and 5 only in one with no area. Each would keep a zero normal,
  // which the shader normalises to NaN.
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    "position",
    new THREE.BufferAttribute(
      new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 1, 5, 5, 5, 2, 0, 0, 3, 0, 0]),
      3,
    ),
  );
  g.setIndex([0, 2, 1, 0, 4, 5]);
  normals(g);
  const n = g.getAttribute("normal") as THREE.BufferAttribute;
  for (let i = 0; i < n.count; i++) {
    expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 5);
    expect(n.getY(i)).toBeCloseTo(1, 5);
  }
});
