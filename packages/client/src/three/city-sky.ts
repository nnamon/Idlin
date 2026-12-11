// The parts of the parked city that move by themselves (#950): smoke from the three stacks and
// the flag on the tower, each a function of the tick so a capture is the same on every run.
// Smoke is soft round puffs facing the screen, light on the sun's side and cool on the other; it
// takes no shadow and casts none.

import type { CitySize } from "@idlin/sim";
import * as THREE from "three";
import { stacksOf, TALL_TOP, towerOf } from "../landing/city.ts";
import { along } from "./camera.ts";
import { C } from "./city-kit.ts";
import { at3, hash2, painted } from "./look.ts";

/**
 * How much of its day light the smoke keeps, 1 by day. From the sighting the landing sets it to
 * `1 - 0.7 × evening` (#952), so the plume doesn't stay lit by a sun that has gone.
 */
export const SMOKE_LIGHT = { value: 1 };

/** Puffs a stack, and the ticks one takes to rise and fade. */
export const PUFFS = 16;
export const LIFE = 128;

export interface Puff {
  /** Three's axes. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly size: number;
  /** 0 as it leaves the stack, 1 as it is gone. */
  readonly age: number;
  readonly alpha: number;
  readonly seed: number;
}

/** Every puff at a tick, furthest first, for a city whose hull's north-west corner is (ox, oy). */
export interface Stack {
  readonly x: number;
  readonly y: number;
  readonly top: number;
}

export function puffsAt(
  size: CitySize,
  ox: number,
  oy: number,
  tick: number,
  stacks: readonly Stack[] = stacksOf(size),
): Puff[] {
  const out: Puff[] = [];
  for (const [si, st] of stacks.entries())
    for (let j = 0; j < PUFFS; j++) {
      const seed = hash2(si, j, 950);
      const a = (((tick / LIFE + j / PUFFS + si * 0.37) % 1) + 1) % 1;
      const drift = Math.sin(seed * 6.3 + a * 4) * 0.22 * a;
      const p = at3(
        ox + st.x + a * a * 4.5 + a * 1.2 + drift,
        oy + st.y - a * 2.2,
        st.top + 0.15 + a * 8.5 + Math.sin(seed * 9 + a * 3) * 0.12,
      );
      const fadeIn = Math.min(1, a / 0.05);
      const fadeOut = 1 - Math.max(0, (a - 0.55) / 0.45) ** 1.5;
      out.push({
        x: p.x,
        y: p.y,
        z: p.z,
        size: (0.36 + a * 1.6) * (0.85 + seed * 0.3),
        age: a,
        alpha: 0.95 * fadeIn * fadeOut,
        seed,
      });
    }
  return out.sort((p, q) => along(p.x, p.y, p.z) - along(q.x, q.y, q.z));
}

const VERTEX = `
attribute vec2 corner;
attribute float size;
attribute float age;
attribute float alpha;
attribute float seed;
varying vec2 vUv;
varying float vAge;
varying float vAlpha;
varying float vSeed;
void main() {
  vUv = corner;
  vAge = age;
  vAlpha = alpha;
  vSeed = seed;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  mv.xy += corner * size;
  gl_Position = projectionMatrix * mv;
}`;

const FRAGMENT = `
uniform vec3 lit;
uniform vec3 shade;
uniform vec3 soot;
uniform float smokeLight;
varying vec2 vUv;
varying float vAge;
varying float vAlpha;
varying float vSeed;
void main() {
  float r = length(vUv);
  float a = atan(vUv.y, vUv.x);
  // A lumpy edge, different on each puff, that softens out over its last quarter.
  float edge = 0.92 - 0.1 * (0.5 + 0.5 * sin(a * 3.0 + vSeed * 40.0))
    - 0.06 * (0.5 + 0.5 * sin(a * 5.0 + vSeed * 90.0));
  float m = 1.0 - smoothstep(edge - 0.3, edge, r);
  if (m * vAlpha < 0.004) discard;
  // Shaded as a ball lit from the west and above, in two soft bands.
  vec3 n = vec3(vUv, sqrt(max(0.0, 1.0 - min(1.0, r * r))));
  float l = dot(normalize(n), normalize(vec3(-0.75, 0.5, 0.45)));
  vec3 c = mix(shade, lit, smoothstep(-0.15, 0.35, l));
  c = mix(soot, c, smoothstep(0.0, 0.3, vAge)) * smokeLight;
  gl_FragColor = vec4(c, m * vAlpha);
}`;

export class CitySky {
  readonly group = new THREE.Group();
  private readonly smoke: THREE.Mesh;
  private readonly flag: THREE.Mesh;
  private last = Number.NaN;
  private readonly size: CitySize;
  private readonly ox: number;
  private readonly oy: number;
  private readonly stacks: readonly Stack[];
  /** The flagpole's top, in hull tiles. */
  private readonly pole: readonly [number, number, number];

  constructor(
    size: CitySize,
    ox: number,
    oy: number,
    stacks: readonly Stack[] = stacksOf(size),
    pole?: readonly [number, number, number],
  ) {
    this.size = size;
    this.ox = ox;
    this.oy = oy;
    this.stacks = stacks;
    const tw = towerOf(size);
    this.pole = pole ?? [tw.x, tw.y, TALL_TOP];
    const n = stacks.length * PUFFS;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 12), 3));
    const corner = new Float32Array(n * 8);
    const index: number[] = [];
    for (let i = 0; i < n; i++) {
      corner.set([-1, -1, 1, -1, 1, 1, -1, 1], i * 8);
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    }
    g.setAttribute("corner", new THREE.BufferAttribute(corner, 2));
    for (const name of ["size", "age", "alpha", "seed"])
      g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * 4), 1));
    g.setIndex(index);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        // A warm grey on the sun's side, a step under the citizens' dyes and the stone (#966).
        lit: { value: new THREE.Color("#b8ac9a") },
        shade: { value: new THREE.Color("#7c7882") },
        soot: { value: new THREE.Color("#4e4844") },
        smokeLight: SMOKE_LIGHT,
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
    });
    this.smoke = new THREE.Mesh(g, mat);
    this.smoke.frustumCulled = false;
    this.smoke.renderOrder = 2;

    const fg = new THREE.BufferGeometry();
    const cols = 7;
    fg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(cols * 2 * 3), 3));
    const colour = new Float32Array(cols * 2 * 3);
    for (let i = 0; i < cols * 2; i++)
      colour.set([C.roofs[0]?.r ?? 0.6, C.roofs[0]?.g ?? 0.2, C.roofs[0]?.b ?? 0.1], i * 3);
    fg.setAttribute("color", new THREE.BufferAttribute(colour, 3));
    const fi: number[] = [];
    for (let i = 0; i + 1 < cols; i++) {
      const a = i * 2;
      fi.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    fg.setIndex(fi);
    this.flag = new THREE.Mesh(fg, painted({ side: THREE.DoubleSide }));
    this.flag.castShadow = true;
    this.flag.frustumCulled = false;
    this.group.add(this.smoke, this.flag);
    this.update(0);
  }

  /** Moves the smoke and the flag to a tick. */
  update(tick: number): void {
    if (tick === this.last) return;
    this.last = tick;
    const g = this.smoke.geometry;
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    const attr = (name: string): THREE.BufferAttribute =>
      g.getAttribute(name) as THREE.BufferAttribute;
    const [size, age, alpha, seed] = ["size", "age", "alpha", "seed"].map(attr) as [
      THREE.BufferAttribute,
      THREE.BufferAttribute,
      THREE.BufferAttribute,
      THREE.BufferAttribute,
    ];
    for (const [i, p] of puffsAt(this.size, this.ox, this.oy, tick, this.stacks).entries())
      for (let c = 0; c < 4; c++) {
        const v = i * 4 + c;
        pos.setXYZ(v, p.x, p.y, p.z);
        size.setX(v, p.size);
        age.setX(v, p.age);
        alpha.setX(v, p.alpha);
        seed.setX(v, p.seed);
      }
    for (const a of [pos, size, age, alpha, seed]) a.needsUpdate = true;

    // The flag: a pennant off the pole's top, streaming east and rippling with the tick.
    const [px, py, pz] = this.pole;
    const fp = this.flag.geometry.getAttribute("position") as THREE.BufferAttribute;
    const cols = fp.count / 2;
    for (let i = 0; i < cols; i++) {
      const u = i / (cols - 1);
      const wave = Math.sin(u * 4.2 - tick * 0.35) * 0.1 * u;
      const half = 0.2 * (1 - u * 0.65);
      const mid = pz - 0.24 - wave * 0.3;
      const p0 = at3(this.ox + px + u * 0.85, this.oy + py + wave, mid - half);
      const p1 = at3(this.ox + px + u * 0.85, this.oy + py + wave, mid + half);
      fp.setXYZ(i * 2, p0.x, p0.y, p0.z);
      fp.setXYZ(i * 2 + 1, p1.x, p1.y, p1.z);
    }
    fp.needsUpdate = true;
    this.flag.geometry.computeVertexNormals();
  }

  dispose(): void {
    this.smoke.geometry.dispose();
    (this.smoke.material as THREE.Material).dispose();
    this.flag.geometry.dispose();
    (this.flag.material as THREE.Material).dispose();
  }
}
