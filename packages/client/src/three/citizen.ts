// The citizen on the 3D landing (#947): the figure in figure.ts, one unit tall, under the scene's
// light, with a soft contact shadow under it. Its dyes give off a little light of their own, so
// in sun or shade they are the lightest saturated thing on the ground. The renderer scales it to
// a citizen's height on screen and stands it where the 2D frame would.

import * as THREE from "three";
import { dressKey } from "../citizen/look.ts";
import { type Built, buildFigure } from "./figure.ts";
import type { Citizen3 } from "./frame.ts";
import { painted } from "./look.ts";

/** Where a citizen is seen, the stencil holds this, so the covered pass leaves those pixels. */
export const SEEN = 1;

/**
 * How far the ramp is read toward the sun on a citizen. The camera looks from the south and the
 * sun is in the west, so the faces the viewer sees would sit on the ramp's half band; lifted,
 * the front and the west are in sun and the east and the back in shade.
 */
const RAMP_LIFT = 0.12;

/**
 * A citizen's material: the ramp read a little toward the sun, a little of every part's own
 * colour in the shade, and more on the parts the figure marks with `glow` (the dyes and a rare
 * weapon's edge).
 */
function glowing(m: THREE.MeshToonMaterial, key: string, extra = ""): THREE.MeshToonMaterial {
  const haze = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    haze(s, r);
    s.fragmentShader = s.fragmentShader.replace(
      "#include <gradientmap_pars_fragment>",
      THREE.ShaderChunk.gradientmap_pars_fragment.replace(
        "dotNL * 0.5 + 0.5",
        `dotNL * 0.5 + ${0.5 + RAMP_LIFT}`,
      ),
    );
    s.vertexShader = s.vertexShader
      .replace(
        "#include <color_pars_vertex>",
        "#include <color_pars_vertex>\nattribute float glow;\nvarying float vGlow;",
      )
      .replace("#include <color_vertex>", "#include <color_vertex>\nvGlow = glow;");
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <color_pars_fragment>",
        "#include <color_pars_fragment>\nvarying float vGlow;",
      )
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * (0.1 + vGlow);",
      )
      .replace("#include <opaque_fragment>", `${extra}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

let material: THREE.MeshToonMaterial | null = null;

/** The citizens' one material. Every pixel of a citizen that passes the depth test marks `SEEN`. */
function citizenMaterial(): THREE.MeshToonMaterial {
  material ??= glowing(
    painted({
      stencilWrite: true,
      stencilRef: SEEN,
      stencilFunc: THREE.AlwaysStencilFunc,
      stencilZPass: THREE.ReplaceStencilOp,
    }),
    "citizen",
  );
  return material;
}

let covered: THREE.MeshToonMaterial | null = null;
/** The covered silhouette's brightness: a share of each part's colour, more on the dyes. */
const COVERED_BASE = 0.26;
const COVERED_DYE = 1.1;

/**
 * What the renderer draws a citizen with where something covers it (#946's review: a citizen is
 * never lost behind something). A flat silhouette darker than the citizen in its own colours,
 * the dyes kept stronger than the steel and leather so they still name it, and only where the
 * stencil isn't `SEEN`, so the part in plain view stays as the scene drew it. Pale, it read as a
 * ghost, and a viewer took the citizen for dead (#963's look pass).
 */
export function coveredMaterial(): THREE.MeshToonMaterial {
  covered ??= glowing(
    painted({
      transparent: true,
      opacity: 0.92,
      stencilWrite: true,
      stencilRef: SEEN,
      stencilFunc: THREE.NotEqualStencilFunc,
      stencilFail: THREE.KeepStencilOp,
      stencilZFail: THREE.KeepStencilOp,
      stencilZPass: THREE.KeepStencilOp,
    }),
    "citizen-covered",
    `outgoingLight = vColor.rgb * (${COVERED_BASE} + ${COVERED_DYE} * vGlow);`,
  );
  return covered;
}

// ---------------------------------------------------------------------------
// The contact shadow: a soft dark pool under the body, sized to what touches the ground.

let shadowGeometry: THREE.PlaneGeometry | null = null;
let shadowMaterial: THREE.MeshBasicMaterial | null = null;

function contactShadow(fp: Built["footprint"]): THREE.Mesh {
  if (!shadowGeometry) {
    shadowGeometry = new THREE.PlaneGeometry(2, 2);
    shadowGeometry.rotateX(-Math.PI / 2);
  }
  if (!shadowMaterial) {
    const n = 64;
    const data = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const d = Math.hypot(x - (n - 1) / 2, y - (n - 1) / 2) / (n / 2);
        const a = Math.max(0, 1 - d) ** 1.6;
        data.set([0, 0, 0, Math.round(a * 255)], (y * n + x) * 4);
      }
    const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    shadowMaterial = new THREE.MeshBasicMaterial({
      map: tex,
      color: 0x000000,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
  }
  const m = new THREE.Mesh(shadowGeometry, shadowMaterial);
  const [x, z, hx, hz] = fp;
  m.position.set(x, 0.004, z);
  m.scale.set(hx + 0.09, 1, hz + 0.07);
  m.renderOrder = 0;
  return m;
}

// ---------------------------------------------------------------------------

/** How far up the shin the water comes on a citizen wading, as a share of its height. */
const WADE = 0.12;

/**
 * Where a citizen's feet go. Raised off the landing (the deck, a ladder, a lift) the 2D frame's
 * `z` stands. On the landing they stand on the ground under them, and where that ground is under
 * the water (at `water`) the body goes down until the water comes to the shin, never under the
 * bed. Heights in tiles, `tall` a citizen's height in tiles.
 */
export function feetZ(z: number, ground: number, water: number, tall: number): number {
  if (z > 0.01) return z;
  if (ground >= water - 0.02) return ground;
  return Math.max(ground + 0.02, water - WADE * tall);
}

const cache = new Map<string, Built>();

/** A citizen as a mesh one unit tall, standing at the origin, with its contact shadow. */
export function citizenMesh(c: Citizen3): THREE.Mesh {
  const key = `${dressKey(c.dress)}|${c.pose}|${c.facing}|${c.load}`;
  let b = cache.get(key);
  if (!b) {
    b = buildFigure(c.dress, c.pose, c.facing, c.load);
    // Poses come and go as people walk; past a few hundred, start again.
    if (cache.size > 600) {
      for (const old of cache.values()) old.geometry.dispose();
      cache.clear();
    }
    cache.set(key, b);
  }
  const m = new THREE.Mesh(b.geometry, citizenMaterial());
  m.castShadow = true;
  m.receiveShadow = true;
  m.add(contactShadow(b.footprint));
  return m;
}
