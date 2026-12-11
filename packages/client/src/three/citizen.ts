// The citizen on the 3D landing (#947): the figure in figure.ts, one unit tall, under the scene's
// light, with a soft contact shadow under it. Its dyes give off a little light of their own, so
// in sun or shade they are the lightest saturated thing on the ground. The renderer scales it to
// a citizen's height on screen and stands it where the 2D frame would.

import * as THREE from "three";
import { dressKey, type Look } from "../citizen/look.ts";
import { type Outline, outlineOf, STENCIL, THROUGH_ALPHA } from "./cover.ts";
import { type Built, buildFigure, dyesFor } from "./figure.ts";
import type { Citizen3 } from "./frame.ts";
import { painted } from "./look.ts";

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
function glowing(
  m: THREE.MeshToonMaterial,
  key: string,
  extra = "",
  uniforms: Record<string, THREE.IUniform> = {},
): THREE.MeshToonMaterial {
  const haze = m.onBeforeCompile;
  const names = Object.keys(uniforms);
  m.onBeforeCompile = (s, r) => {
    haze(s, r);
    Object.assign(s.uniforms, uniforms);
    if (names.length)
      s.fragmentShader = s.fragmentShader.replace(
        "#include <common>",
        `#include <common>\n${names.map((n) => `uniform vec3 ${n};`).join("\n")}`,
      );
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
        "#include <color_pars_vertex>\nattribute float glow;\nattribute float down;\nattribute float part;\nvarying float vGlow;\nvarying float vDown;\nvarying float vPart;",
      )
      .replace(
        "#include <color_vertex>",
        "#include <color_vertex>\nvGlow = glow;\nvDown = down;\nvPart = part;",
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <color_pars_fragment>",
        "#include <color_pars_fragment>\nvarying float vGlow;\nvarying float vDown;\nvarying float vPart;",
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
      stencilRef: STENCIL.SEEN,
      stencilWriteMask: STENCIL.SEEN,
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
 * A body on the ground through cover: lit and shaded as in the open. Flat, a downed citizen
 * under a monster was a dark patch on its hide (#969); a step darker, it still sank into it.
 */
const COVERED_DOWN = 1;

/** A number as a GLSL float literal. */
export const glsl = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));

/**
 * What the renderer draws a citizen with where something other than a monster covers it: the
 * city's legs and hull, a den mound, a tree, rock (#946's review: a citizen is never lost behind
 * something). A flat silhouette darker than the citizen in its own colours, the dyes kept
 * stronger than the steel and leather so they still name it, and only where the stencil has
 * neither `SEEN`, so the part in plain view stays as the scene drew it, nor `MON`, where a
 * monster is in front and the dyes below show through instead (#979). Pale, it read as a ghost,
 * and a viewer took the citizen for dead (#963's look pass). A body on the ground (`down`) keeps
 * its lit colours instead, so it still reads as a person lying down.
 */
export function coveredMaterial(): THREE.MeshToonMaterial {
  covered ??= glowing(
    painted({
      transparent: true,
      opacity: 0.92,
      stencilWrite: true,
      stencilRef: 0,
      stencilFuncMask: STENCIL.SEEN | STENCIL.MON,
      stencilWriteMask: 0,
      stencilFunc: THREE.EqualStencilFunc,
      stencilFail: THREE.KeepStencilOp,
      stencilZFail: THREE.KeepStencilOp,
      stencilZPass: THREE.KeepStencilOp,
    }),
    "citizen-covered",
    // Written as GLSL floats: a whole number would print as an int, which GLSL won't multiply in.
    `outgoingLight = mix(vColor.rgb * (${glsl(COVERED_BASE)} + ${glsl(COVERED_DYE)} * vGlow), outgoingLight * ${glsl(COVERED_DOWN)}, vDown);`,
  );
  return covered;
}

// ---------------------------------------------------------------------------
// Through a monster (#979). Where a monster's body covers part of a citizen from the camera,
// that part is drawn over the monster as a flat silhouette in the citizen's first dye, its second
// on the helm and what it holds (`part`), at THROUGH_ALPHA. It is not an outline: the silhouette
// is the figure itself, in its pose and facing. The landing draws it in two steps, only for the
// citizens `Through` (cover.ts) has on, and only where the stencil has MON: a depth-only draw
// that leaves each figure's nearest surface, then the colour at that depth, each pixel once.

/** The silhouette's dyes against the dye's colour: about the lit figure's dye in the sun. */
const THROUGH_GAIN = 1.25;
/** A body on the ground through a monster keeps its lit colours (#969), and more of them. */
const THROUGH_DOWN_ALPHA = 0.92;

let throughDepth: THREE.MeshBasicMaterial | null = null;

/** The first step: depth alone, where a monster is the nearest thing. */
export function throughDepthMaterial(): THREE.MeshBasicMaterial {
  throughDepth ??= new THREE.MeshBasicMaterial({
    colorWrite: false,
    // A hair behind, so the colour step's own fragments pass at its depth.
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    stencilWrite: true,
    stencilRef: STENCIL.MON,
    stencilFuncMask: STENCIL.MON,
    stencilWriteMask: 0,
    stencilFunc: THREE.EqualStencilFunc,
    stencilFail: THREE.KeepStencilOp,
    stencilZFail: THREE.KeepStencilOp,
    stencilZPass: THREE.KeepStencilOp,
  });
  return throughDepth;
}

const throughs = new Map<string, THREE.MeshToonMaterial>();

/**
 * The second step for a citizen in `look`: its dyes, flat, over a monster where the stencil has
 * MON and not yet DONE, setting DONE, so no pixel takes the dye twice. One material a pair of
 * dyes, all on one program.
 */
export function throughMaterial(look: Look): THREE.MeshToonMaterial {
  const key = `${look.first}.${look.second}`;
  const had = throughs.get(key);
  if (had) return had;
  const [first, second] = dyesFor(look);
  const dyes = {
    throughFirst: { value: first.clone().multiplyScalar(THROUGH_GAIN) },
    throughSecond: { value: second.clone().multiplyScalar(THROUGH_GAIN) },
  };
  const m = glowing(
    painted({
      transparent: true,
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth,
      stencilWrite: true,
      stencilRef: STENCIL.MON,
      stencilFuncMask: STENCIL.MON | STENCIL.DONE,
      stencilWriteMask: STENCIL.DONE,
      stencilFunc: THREE.EqualStencilFunc,
      stencilFail: THREE.KeepStencilOp,
      stencilZFail: THREE.KeepStencilOp,
      stencilZPass: THREE.InvertStencilOp,
    }),
    "citizen-through",
    // A body on the ground keeps the light it was drawn in.
    `outgoingLight = mix(mix(throughFirst, throughSecond, vPart), outgoingLight, vDown);
diffuseColor.a = mix(${glsl(THROUGH_ALPHA)}, ${glsl(THROUGH_DOWN_ALPHA)}, vDown);`,
    dyes,
  );
  throughs.set(key, m);
  return m;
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

// ---------------------------------------------------------------------------
// Built figures, kept by dress, pose, facing and load.

/**
 * How many built figures are kept. A citizen walking goes through eight beats in each facing it
 * walks, so 150 walkers need about 1200; each is about 150 KB on the GPU once uploaded.
 */
export const KEPT = 1500;
/** How long the landing spends building figures in one frame, in milliseconds. */
export const BUILD_MS = 6;

interface Entry {
  readonly key: string;
  readonly built: Built;
  /** The figure on screen, for how much of it a monster covers (cover.ts). */
  readonly outline: Outline;
}

/** Most recently used last. */
const cache = new Map<string, Entry>();

/** What building figures has cost, for the bench. */
export const figureStats = {
  builds: 0,
  buildMs: 0,
  hits: 0,
  /** Frames a citizen was drawn in the figure it had, its new one waiting on the budget. */
  held: 0,
  evicted: 0,
  /** Vertices and indices of the figures built. */
  vertices: 0,
  indices: 0,
};

/** Statistics of the figure cache now, beside the running counts. */
export function figureCacheStats(): typeof figureStats & { kept: number } {
  return { ...figureStats, kept: cache.size };
}

const keyOf = (c: Citizen3): string => `${dressKey(c.dress)}|${c.pose}|${c.facing}|${c.load}`;

/**
 * A buffer's array is let go once it is on the GPU: nothing reads it after. The cache is shared
 * by the page, so this holds only while one renderer (one GL context) uploads it.
 */
function letGo(this: { array: unknown }): void {
  this.array = null;
}

function build(c: Citizen3, key: string): Entry {
  const t = performance.now();
  const built = buildFigure(c.dress, c.pose, c.facing, c.load);
  figureStats.buildMs += performance.now() - t;
  figureStats.builds++;
  const g = built.geometry;
  const n = g.getAttribute("position").count;
  figureStats.vertices += n;
  figureStats.indices += g.index?.count ?? 0;
  // A body on the ground keeps its own colours through cover (covered pass, `down`).
  g.setAttribute(
    "down",
    new THREE.BufferAttribute(new Float32Array(n).fill(built.lying ? 1 : 0), 1),
  );
  // The bounds are worked out now, while the arrays are here, for culling once they are gone.
  g.computeBoundingSphere();
  g.computeBoundingBox();
  for (const a of Object.values(g.attributes)) (a as THREE.BufferAttribute).onUpload(letGo);
  g.index?.onUpload(letGo);
  // Its outline too, before the arrays go.
  const outline = outlineOf(g.getAttribute("position").array, g.index?.array);
  return { key, built, outline };
}

/** Takes an entry to the most recently used end. */
function touch(e: Entry): void {
  cache.delete(e.key);
  cache.set(e.key, e);
}

/** Lets the least recently used go past KEPT, but those `held` (drawn now) stay. */
function trim(held: ReadonlySet<Entry>): void {
  if (cache.size <= KEPT) return;
  for (const e of cache.values()) {
    if (cache.size <= KEPT) break;
    if (held.has(e)) continue;
    cache.delete(e.key);
    e.built.geometry.dispose();
    figureStats.evicted++;
  }
}

function meshOf(e: Entry): THREE.Mesh {
  const b = e.built;
  const m = new THREE.Mesh(b.geometry, citizenMaterial());
  m.castShadow = true;
  m.receiveShadow = true;
  m.add(contactShadow(b.footprint));
  m.userData.outline = e.outline;
  return m;
}

/** A citizen's mesh's outline on screen, one unit to its height (cover.ts). */
export const outlineOfMesh = (m: THREE.Mesh): Outline => m.userData.outline as Outline;

/**
 * A citizen as a mesh one unit tall, standing at the origin, with its contact shadow, built at
 * once. For the sheet, which never shares a page with the landing's `Figures`.
 */
export function citizenMesh(c: Citizen3): THREE.Mesh {
  const key = keyOf(c);
  let e = cache.get(key);
  if (e) touch(e);
  else {
    e = build(c, key);
    cache.set(key, e);
    trim(new Set([e]));
  }
  return meshOf(e);
}

/**
 * The landing's figures frame by frame. A frame builds figures for BUILD_MS at most; past that a
 * citizen is drawn in the figure it had last frame, and its new one is built on a later frame,
 * as the 2D landing does past its baking budget. A citizen with no figure yet is built at once.
 */
export class Figures {
  private readonly last = new Map<number, Entry>();
  private seen = new Set<number>();
  private spent = 0;
  private readonly budget: number;

  /** `budget`: milliseconds of building a frame. */
  constructor(budget = BUILD_MS) {
    this.budget = budget;
  }

  /** Starts a frame. */
  begin(): void {
    this.spent = 0;
    this.seen = new Set();
  }

  /** The citizen's mesh for this frame. */
  mesh(c: Citizen3): THREE.Mesh {
    const key = keyOf(c);
    let e = cache.get(key);
    const had = this.last.get(c.id);
    if (e) {
      figureStats.hits++;
      touch(e);
    } else if (had && this.spent >= this.budget) {
      figureStats.held++;
      e = had;
    } else {
      const t = performance.now();
      e = build(c, key);
      this.spent += performance.now() - t;
      cache.set(key, e);
    }
    this.last.set(c.id, e);
    this.seen.add(c.id);
    return meshOf(e);
  }

  /** Ends a frame: citizens not drawn in it are forgotten, and the cache trimmed. */
  end(): void {
    for (const id of this.last.keys()) if (!this.seen.has(id)) this.last.delete(id);
    // What someone is drawn in is never let go, so no figure is lost from under a citizen.
    trim(new Set(this.last.values()));
  }
}
