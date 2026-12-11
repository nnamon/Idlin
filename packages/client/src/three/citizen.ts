// A stand-in citizen on the 3D landing, from the M1 mockup (#945): the solids in citizen/ for the
// pose and facing the 2D frame draws, as rigid meshes under the scene's light. Built one unit
// tall; the renderer scales it to a citizen's height on screen. Issue 2 of the #945 plan replaces
// this module with a figure made for the medium.

import * as THREE from "three";
import { partsOf } from "../citizen/figure.ts";
import { dressKey } from "../citizen/look.ts";
import type { Mesh as SolidMesh } from "../citizen/mesh.ts";
import { skeletonOf, TALL, turn } from "../citizen/pose.ts";
import type { Citizen3 } from "./frame.ts";
import { col, merge, painted, tint } from "./look.ts";

type P3 = readonly [number, number, number];

/** A solid's faces as triangles turned outward, in three's axes, one unit a citizen's height. */
function solid(mesh: SolidMesh, sheet: boolean): THREE.BufferGeometry {
  const { verts, faces, refs } = mesh;
  const index: number[] = [];
  faces.forEach((f, fi) => {
    if (f.length < 3) return;
    // Newell's normal, turned outward from the face's inside point.
    let nx = 0;
    let ny = 0;
    let nz = 0;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let i = 0; i < f.length; i++) {
      const a = verts[f[i] as number] as P3;
      const b = verts[f[(i + 1) % f.length] as number] as P3;
      nx += (a[1] - b[1]) * (a[2] + b[2]);
      ny += (a[2] - b[2]) * (a[0] + b[0]);
      nz += (a[0] - b[0]) * (a[1] + b[1]);
      cx += a[0] / f.length;
      cy += a[1] / f.length;
      cz += a[2] / f.length;
    }
    const r = refs[fi] as P3;
    const order =
      nx * (cx - r[0]) + ny * (cy - r[1]) + nz * (cz - r[2]) >= 0 ? f : [...f].reverse();
    // Mesh space has y north; three's z runs south, which mirrors the winding.
    for (let i = 1; i + 1 < order.length; i++)
      index.push(order[0] as number, order[i + 1] as number, order[i] as number);
  });
  const pos = new Float32Array(verts.length * 3);
  for (const [i, p] of verts.entries()) pos.set([p[0] / TALL, p[2] / TALL, -p[1] / TALL], i * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  if (!sheet) return g;
  // A sheet shows both sides: the same triangles again, wound the other way, normals flipped.
  const front = g.toNonIndexed();
  const back = front.clone();
  const p = back.getAttribute("position") as THREE.BufferAttribute;
  const n = back.getAttribute("normal") as THREE.BufferAttribute;
  for (let v = 0; v < p.count; v += 3) {
    for (const a of [p, n]) {
      const [x, y, z] = [a.getX(v + 1), a.getY(v + 1), a.getZ(v + 1)];
      a.setXYZ(v + 1, a.getX(v + 2), a.getY(v + 2), a.getZ(v + 2));
      a.setXYZ(v + 2, x, y, z);
    }
    for (let k = 0; k < 3; k++) n.setXYZ(v + k, -n.getX(v + k), -n.getY(v + k), -n.getZ(v + k));
  }
  return merge([front, back]);
}

let material: THREE.MeshToonMaterial | null = null;

/** Where a citizen is seen, the stencil holds this, so the covered pass leaves those pixels. */
export const SEEN = 1;

/**
 * The citizens' one material: the ramp, with a little of their own colour in the shade. Every
 * pixel of a citizen that passes the depth test marks the stencil with `SEEN`.
 */
function citizenMaterial(): THREE.MeshToonMaterial {
  if (material) return material;
  const m = painted({
    stencilWrite: true,
    stencilRef: SEEN,
    stencilFunc: THREE.AlwaysStencilFunc,
    stencilZPass: THREE.ReplaceStencilOp,
  });
  const haze = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    haze(s, r);
    s.fragmentShader = s.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * 0.12;",
    );
  };
  material = m;
  return m;
}

let covered: THREE.MeshToonMaterial | null = null;

/**
 * What the renderer draws a citizen with where something covers it (#946's review: a citizen is
 * never lost behind something). The same light and shadow as the citizen itself, lifted toward
 * the haze and a little see-through, and only where the stencil isn't `SEEN`, so the part in
 * plain view stays as the scene drew it and the covered part reads as seen through the cover.
 */
export function coveredMaterial(): THREE.MeshToonMaterial {
  if (covered) return covered;
  const m = painted({
    transparent: true,
    opacity: 0.85,
    stencilWrite: true,
    stencilRef: SEEN,
    stencilFunc: THREE.NotEqualStencilFunc,
    stencilFail: THREE.KeepStencilOp,
    stencilZFail: THREE.KeepStencilOp,
    stencilZPass: THREE.KeepStencilOp,
  });
  const haze = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    haze(s, r);
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * 0.12;",
      )
      .replace(
        "#include <opaque_fragment>",
        "outgoingLight = mix(outgoingLight, hazeColour, 0.25);\n#include <opaque_fragment>",
      );
  };
  m.customProgramCacheKey = () => "citizen-covered";
  covered = m;
  return m;
}

const cache = new Map<string, THREE.BufferGeometry>();

/** A citizen as a mesh one unit tall, standing at the origin. */
export function citizenMesh(c: Citizen3): THREE.Mesh {
  const key = `${dressKey(c.dress)}|${c.pose}|${c.facing}|${c.load}`;
  let g = cache.get(key);
  if (!g) {
    const { look, gear } = c.dress;
    const sk = turn(skeletonOf(c.pose, gear.family, c.facing, gear.coat, gear.base), c.facing);
    const parts: THREE.BufferGeometry[] = [];
    for (const p of partsOf(sk, look, gear, c.load)) {
      // As the 2D figure is drawn at landing size: small parts left out.
      if (p.fine || (p.from !== undefined && p.from > 60) || /(^|\.)in$/.test(p.id)) continue;
      const tone = col(p.tones[1]);
      // The solids' base tones were picked for flat fills; under light they read a little hot.
      tone.offsetHSL(0, -0.08, -0.04);
      parts.push(tint(solid(p.mesh, !!p.sheet), tone));
    }
    g = merge(parts);
    // Poses come and go as people walk; past a few hundred, start again.
    if (cache.size > 600) {
      for (const old of cache.values()) old.dispose();
      cache.clear();
    }
    cache.set(key, g);
  }
  const m = new THREE.Mesh(g, citizenMaterial());
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
