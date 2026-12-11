// The 3D landing's palette, its materials and its haze (#946, under the rules on #945): smooth
// normals shaded through a painted ramp of three bands, one sun from the west, a cool sky in the
// shade, and haze that starts past the outermost citizen. Nothing on the ground blooms by day:
// lamps and windows stay under the bloom threshold, and only blows pass it.

import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const col = (hex: string): THREE.Color => new THREE.Color(hex);

export const LOOK = {
  sun: { color: "#ffd2a0", intensity: 3.4, elevation: 30, azimuth: 267 },
  sky: "#8aa6c4",
  bounce: "#6a5a40",
  hemi: 1.15,
  haze: "#aebfc2",
  exposure: 1.0,
  /** Over every lamp and window, so by day only blows bloom. */
  bloom: { strength: 0.6, radius: 0.5, threshold: 1.1 },
  grain: 0.03,
  /** The ground's ramp per terrain, low and high ends, mixed by fine noise. */
  ground: {
    grass: ["#64773a", "#7e8a48"],
    deep_grass: ["#5a6c36", "#6e7c42"],
    path: ["#9e8a64", "#b19c72"],
    camp: ["#958262", "#a8946e"],
    shore: ["#a29672", "#b4a87e"],
    bank: ["#7e7250", "#8e805a"],
    water: ["#34484a", "#3a5050"],
    rock: ["#676a6a", "#737574"],
    tree: ["#4e5c34", "#5e6c3e"],
    dark_tree: ["#3e4834", "#4a563e"],
    den: ["#54473a", "#665646"],
    country: ["#617043", "#73804e"],
  } as Record<string, [string, string]>,
  water: "#2e5a5e",
  /** The water over its shallows, and the sky in its ripples and along its bank. */
  waterShallow: "#5e7e70",
  waterGlint: "#a8c0c4",
  /** Broadleaf crowns: in the dark-green group, so no crown outshines a dye. */
  leaf: ["#4a6030", "#566e36", "#5e6c38", "#4e6834"],
  pine: ["#334c3a", "#3c5644", "#2e4638"],
  trunk: "#4a3828",
  rock: ["#6a665f", "#746e66", "#605d58", "#7c766c"],
  /** The country's outcrops and boulders: grey-browns cooler than the ground, at mid value. */
  crag: ["#696f74", "#73787c", "#656a6e", "#7b7f82"],
  /** What grows on a ledge, and the grass in a tuft. */
  ledge: "#5c6a3c",
  grassTuft: "#8e9c52",
  iron: "#3d4146",
  ironDark: "#2c2f34",
  belly: "#35312f",
  brass: "#b08a44",
  plank: "#8a6a46",
  plankDeck: "#7a6450",
  roomWall: "#6e5038",
  roof: ["#7a3e2c", "#5e4a3e", "#8a5236", "#4e5a5e"],
  wall: ["#b9a688", "#a89478", "#c4b090", "#9e8c70"],
  hide: "#2c2630",
  /** Lit things that do not bloom by day: under the threshold. */
  window: new THREE.Color("#ffb45a").multiplyScalar(0.95),
  furnace: new THREE.Color("#ff7a2a").multiplyScalar(1),
  lamp: new THREE.Color("#ffc070").multiplyScalar(0.95),
  eye: new THREE.Color("#ff6a2a").multiplyScalar(0.9),
  /** Blows: well over the threshold. */
  blowCitizen: new THREE.Color("#fff0c8").multiplyScalar(6),
  blowMonster: new THREE.Color("#ff6a3a").multiplyScalar(5),
  arrow: new THREE.Color("#ffe0a0").multiplyScalar(7),
};

/** The sun's direction, toward it, in three's axes (X east, Y up, Z south). */
export function sunDirection(): THREE.Vector3 {
  const el = (LOOK.sun.elevation * Math.PI) / 180;
  // Degrees from north, clockwise: 270 is due west.
  const az = (LOOK.sun.azimuth * Math.PI) / 180;
  return new THREE.Vector3(
    Math.sin(az) * Math.cos(el),
    Math.sin(el),
    -Math.cos(az) * Math.cos(el),
  ).normalize();
}

// ---------------------------------------------------------------------------
// Haze: by distance on the ground from the middle of the landing's people, starting past the
// outermost of them, so the middle of the frame stays clear. Set each frame.

export const HAZE = {
  hazeCentre: { value: new THREE.Vector2() },
  hazeNear: { value: 30 },
  hazeFar: { value: 60 },
  hazeMost: { value: 0.5 },
  hazeColour: { value: col(LOOK.haze) },
};

// ---------------------------------------------------------------------------
// The dusk (#952): from the sighting each tile of ground turns to dusk on its own tick, the
// country by the sweep in from the land's edge and the map as the black takes it (`duskOf` in
// landing/black.ts). The renderer lays how far each tile has turned, 0 to 1, into `duskMap` every
// frame; a surface standing on that ground loses the sun and takes a cool sky. `lampGain` lifts
// what is lit from inside (the city's windows and rooms, the lamps), set on a material by
// `lamp`, over the bloom threshold once the dusk has come.

/** Citizens out whose feet the pool lights, nearest the city first (`poolFeet` in night.ts). */
export const POOL_FEET = 24;

/** An empty dusk: day everywhere. */
const noDusk = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
noDusk.needsUpdate = true;

export const NIGHT = {
  duskMap: { value: noDusk as THREE.Texture },
  /** The tile at the map's first texel's corner, and the map's size in tiles. */
  duskOrigin: { value: new THREE.Vector2() },
  duskSize: { value: new THREE.Vector2(1, 1) },
  /** What is left of the sun's direct light on ground at full dusk, as linear factors. */
  duskSun: { value: new THREE.Color(0.1, 0.1, 0.13) },
  /**
   * The light on held land in place of the sky's fill (#971): a surface's own colour, pulled most
   * of the way to its grey, times this cool blue, so the night reads blue and every value group
   * on it can still be told apart.
   */
  duskMoon: { value: new THREE.Color(0.2, 0.3, 0.52) },
  /** What is left of the sky in water and wet ground on held land, so a pond is no lighter than it. */
  duskWet: { value: 0.05 },
  /** The haze over ground at full dusk, linear. */
  duskHaze: { value: new THREE.Color(0.03, 0.037, 0.055) },
  /**
   * How far the haze has turned to dusk (`hazeDusk` in night.ts), 0 by day: it goes toward the dusk
   * haze by this or by its own ground's dusk, whichever is further, so no ring of day haze is
   * left between the dark rim and the field during the sweep.
   */
  duskAll: { value: 0 },
  lampGain: { value: 1 },
  /**
   * The field's box in tiles (west, north, east, south). At night the land fades into the dusk
   * haze over its last few tiles, along a ragged line, so its straight edge never shows.
   */
  fieldBox: { value: new THREE.Vector4(-1e5, -1e5, 1e5, 1e5) },
  /**
   * The pool (#971; docs/art.md, section 3): how far it has come up, 0 by day; its light; the
   * hull's box in tiles; how far past the box the inner and middle steps reach; each step's
   * strength, inner to outer; and the discs at the feet of the citizens out, as x, y pairs.
   */
  poolOn: { value: 0 },
  poolColour: { value: new THREE.Color(1.0, 0.6, 0.28) },
  poolBox: { value: new THREE.Vector4() },
  poolSteps: { value: new THREE.Vector2(1, 2) },
  poolLevels: { value: new THREE.Vector3(0.62, 0.42, 0.24) },
  poolDisc: { value: new THREE.Vector2(0.55, 0.8) },
  poolFeet: { value: new Float32Array(2 * POOL_FEET).fill(-1e5) },
};

const DUSK_PARS = `uniform sampler2D duskMap;
uniform vec2 duskOrigin;
uniform vec2 duskSize;
uniform vec3 duskSun;
uniform vec3 duskMoon;
uniform float duskWet;
uniform vec3 duskHaze;
uniform float duskAll;
uniform float lampGain;
uniform vec4 fieldBox;
uniform float poolOn;
uniform vec3 poolColour;
uniform vec4 poolBox;
uniform vec2 poolSteps;
uniform vec3 poolLevels;
uniform vec2 poolDisc;
uniform vec2 poolFeet[${POOL_FEET}];
float duskAt(vec2 g) { return texture2D(duskMap, (g - duskOrigin) / duskSize).r; }
float duskNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7)),
    dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7)), dot(i + vec2(1.0), vec2(127.1, 311.7)))) * 43758.5453);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}
// How strong the pool is on ground at g: its step by the distance from the hull's box, or a
// citizen's disc where that is brighter. The edges are hard, a twentieth of a tile wide.
float poolAt(vec2 g) {
  vec2 out2 = max(vec2(max(poolBox.x - g.x, g.x - poolBox.z), max(poolBox.y - g.y, g.y - poolBox.w)), 0.0);
  float d = length(out2);
  float level = poolLevels.z
    + (poolLevels.y - poolLevels.z) * (1.0 - smoothstep(poolSteps.y - 0.03, poolSteps.y + 0.03, d))
    + (poolLevels.x - poolLevels.y) * (1.0 - smoothstep(poolSteps.x - 0.03, poolSteps.x + 0.03, d));
  float disc = 0.0;
  // The discs in use come first; the parked ones end the loop.
  for (int i = 0; i < ${POOL_FEET}; i++) {
    if (poolFeet[i].x < -1e4) break;
    disc = max(disc, 1.0 - smoothstep(poolDisc.x - 0.03, poolDisc.x + 0.03, length(g - poolFeet[i])));
  }
  return max(level, disc * poolDisc.y);
}`;
// After the lights and before they are summed. On held land the sun goes and the moon takes the
// sky's place; on open ground, once the sun has set, the pool lights it from the city.
const DUSK_LIGHT = `#include <aomap_fragment>
{
  float dk = duskAt(vHazeGround);
  vec3 sunLeft = mix(vec3(1.0), duskSun, dk);
  reflectedLight.directDiffuse *= sunLeft;
  reflectedLight.directSpecular *= sunLeft;
  float up = max(normal.y, 0.0);
  float grey = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 moon = mix(vec3(grey), diffuseColor.rgb, 0.3) * duskMoon * (0.55 + 0.45 * up);
  reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, moon, dk);
  // Water reflects a night sky, not the day's.
  reflectedLight.indirectSpecular *= mix(1.0, duskWet, dk);
  if (poolOn > 0.0 && dk < 0.999)
    reflectedLight.indirectDiffuse += poolColour * diffuseColor.rgb * poolAt(vHazeGround)
      * poolOn * (1.0 - dk) * (0.35 + 0.65 * up);
}`;
// What gives light: the emissive part, or for an unlit material its whole colour.
const LAMP_LIT = `#include <aomap_fragment>
totalEmissiveRadiance *= lampGain;`;
const LAMP_BASIC = `#include <aomap_fragment>
reflectedLight.indirectDiffuse *= lampGain;`;

/** Marks a material as lit from inside, so the dusk's `lampGain` lifts it. Before it is drawn. */
export function lamp<T extends THREE.Material>(m: T): T {
  if (m.userData.lamp) return m;
  m.userData.lamp = true;
  const key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => `${key()}|lamp`;
  return m;
}

const HAZE_VERTEX = "varying vec2 vHazeGround;";
// An instanced mesh places each instance by its instance matrix as well.
const HAZE_WORLD = `#ifdef USE_INSTANCING
vHazeGround = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xz;
#else
vHazeGround = (modelMatrix * vec4(transformed, 1.0)).xz;
#endif`;
const HAZE_FRAGMENT = `varying vec2 vHazeGround;
uniform vec2 hazeCentre;
uniform float hazeNear;
uniform float hazeFar;
uniform float hazeMost;
uniform vec3 hazeColour;
${DUSK_PARS}`;
const HAZE_MIX = `{
  float hz = smoothstep(hazeNear, hazeFar, length(vHazeGround - hazeCentre)) * hazeMost;
  // At night the land goes into the haze over its last tiles, along a ragged line.
  vec2 in2 = min(vHazeGround - fieldBox.xy, fieldBox.zw - vHazeGround);
  float inside = min(in2.x, in2.y) - 2.5 * duskNoise(vHazeGround * 0.3);
  hz = max(hz, (1.0 - smoothstep(0.0, 3.0, inside)) * duskAll);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(hazeColour, duskHaze, max(duskAt(vHazeGround), duskAll)), hz);
}`;

/**
 * A material that takes the haze in place of three's fog, and the dusk: an unlit material (a
 * lamp, an eye) keeps its light on dusk ground, and one marked with `lamp` is lifted by the dusk.
 */
export function hazed<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, HAZE, NIGHT);
    const basic = m instanceof THREE.MeshBasicMaterial;
    s.vertexShader = s.vertexShader
      .replace("#include <fog_pars_vertex>", HAZE_VERTEX)
      .replace("#include <fog_vertex>", HAZE_WORLD);
    s.fragmentShader = s.fragmentShader
      .replace("#include <fog_pars_fragment>", HAZE_FRAGMENT)
      .replace("#include <fog_fragment>", HAZE_MIX);
    if (!basic)
      s.fragmentShader = s.fragmentShader.replace("#include <aomap_fragment>", DUSK_LIGHT);
    if (m.userData.lamp)
      s.fragmentShader = s.fragmentShader.replace(
        "#include <aomap_fragment>",
        basic ? LAMP_BASIC : LAMP_LIT,
      );
  };
  return m;
}

// ---------------------------------------------------------------------------
// The ramp: three bands of direct light (shade, half and lit) over the sky's fill.

let ramp: THREE.DataTexture | null = null;

/**
 * The gradient map: the light's angle to the surface, from facing away to facing it, read in
 * eight steps. Facing away takes none of the sun, so the shade is the sky's fill in the
 * surface's colour; a narrow half band at the turn; the rest full sun.
 */
function rampTexture(): THREE.DataTexture {
  if (ramp) return ramp;
  const steps = [0, 0, 0, 0, 0.42, 1, 1, 1];
  const data = new Uint8Array(steps.length * 4);
  for (const [i, s] of steps.entries()) data.set([s * 255, s * 255, s * 255, 255], i * 4);
  ramp = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  ramp.minFilter = THREE.NearestFilter;
  ramp.magFilter = THREE.NearestFilter;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;
  return ramp;
}

/** A surface painted through the ramp, coloured by its vertices. */
export function painted(opts: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial {
  return hazed(
    new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: rampTexture(), ...opts }),
  );
}

/** Something that gives light rather than taking it, coloured by its vertices. */
export function glowing(): THREE.MeshBasicMaterial {
  return hazed(new THREE.MeshBasicMaterial({ vertexColors: true }));
}

// ---------------------------------------------------------------------------
// Geometry helpers: everything is merged into a few meshes, as position, normal and colour.

/** Normals shared at every corner, so curved things shade round. */
export function smooth(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.deleteAttribute("normal");
  g.deleteAttribute("uv");
  const out = mergeVertices(g, 1e-4);
  out.computeVertexNormals();
  return out;
}

/** A geometry in one colour, as vertex colours, unindexed, with its own normals kept. */
export function tint(g0: THREE.BufferGeometry, c: THREE.Color): THREE.BufferGeometry {
  if (!g0.getAttribute("normal")) g0.computeVertexNormals();
  const g = g0.index ? g0.toNonIndexed() : g0;
  g.deleteAttribute("uv");
  const n = (g.getAttribute("position") as THREE.BufferAttribute).count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
}

/** Joins geometries that all carry position, normal and colour. */
export function merge(geoms: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  let n = 0;
  for (const g of geoms) n += (g.getAttribute("position") as THREE.BufferAttribute).count;
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const colr = new Float32Array(n * 3);
  let o = 0;
  for (const g0 of geoms) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    const q = g.getAttribute("normal") as THREE.BufferAttribute;
    const c = g.getAttribute("color") as THREE.BufferAttribute | undefined;
    pos.set(p.array as Float32Array, o * 3);
    nor.set(q.array as Float32Array, o * 3);
    if (c) colr.set(c.array as Float32Array, o * 3);
    else colr.fill(1, o * 3, (o + p.count) * 3);
    o += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.setAttribute("color", new THREE.BufferAttribute(colr, 3));
  return out;
}

/** A box between two corners, in three's axes. */
export function box(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
}

/** A tapered rod from a to b, round. */
export function rod(
  a: THREE.Vector3,
  b: THREE.Vector3,
  ra: number,
  rb: number,
  seg = 10,
): THREE.BufferGeometry {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  const g = new THREE.CylinderGeometry(rb, ra, len, seg, 1);
  g.translate(0, len / 2, 0);
  g.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()),
  );
  g.translate(a.x, a.y, a.z);
  return g;
}

/** Tile coordinates (x east, y south, z up) to three's (X east, Y up, Z south). */
export const at3 = (x: number, y: number, z = 0): THREE.Vector3 => new THREE.Vector3(x, z, y);

// ---------------------------------------------------------------------------
// A seeded hash and value noise, so the scene is the same on every run.

export function hash2(x: number, y: number, s = 0): number {
  let h =
    (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function vnoise(x: number, y: number, s = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s);
  const b = hash2(xi + 1, yi, s);
  const c = hash2(xi, yi + 1, s);
  const d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x: number, y: number, s = 0, oct = 4): number {
  let sum = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    sum += amp * vnoise(x * f, y * f, s + i * 17);
    amp *= 0.5;
    f *= 2;
  }
  return sum;
}

/** A small seeded generator, for the pieces that are laid by chance. */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
