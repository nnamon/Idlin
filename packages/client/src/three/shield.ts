// The city's shield on the 3D landing (#952; docs/art.md, section 7, The shield): a lit wall
// standing on a foot round the yard, from the march to the break, with a rim along the foot that
// can flare where the horde hits it.
//
// - The foot is the outline of the ground the black never takes before the break (`front.out`
//   is 0 on the strip and the yard), rounded off, its outer ring only.
// - The wall stands full height on the far side, narrows to nothing at the two ends, and on the
//   near side lies flat on the ground outside the foot as a strip half a tile deep, so nothing of
//   it stands between a citizen and the viewer. It leans in as it rises; the crown is not drawn.
//   It comes up over HALF_SECOND ticks from the march and goes over BREAK_TICKS from the break.
//   Its light follows the pool.
// - The shield shows no blows yet. The sim resolves slams as the pool's loss on each post's arc
//   (sim/siege.ts), but the shield's state keeps only the tick's whole loss, not which arcs or
//   which swarms it came from, so the landing passes no hits. `hitsOf` and the flares are kept
//   for when it does. `hitsOf` gives a body of
//   the horde within REACH of the foot during the siege a slam once every SLAM ticks, at a phase
//   from its id; on that tick the body takes its contact pose, and the wall and rim flare round
//   the place for FLARE ticks.

import { frontOf, type Landing } from "@idlin/sim";
import * as THREE from "three";
import { curves } from "../landing/ground.ts";
import { col, hash2 } from "./look.ts";

/** Ticks the wall takes to come up at the march, and to go at the break. */
export const HALF_SECOND = 5;
export const BREAK_TICKS = 6;
/** Ticks between one body's slams, how long a slam's flare lasts, and how near the foot it hits from. */
export const SLAM = 20;
export const FLARE = 4;
export const REACH = 1.6;
/** The wall's height on the far side, in citizens. */
const WALL_CITIZENS = 1.8;
/** The most flares the shader takes in one frame. */
const MOST_HITS = 32;
/** Grid tiles round the landing, so the outline closes. */
const PAD = 2;
/** Tiles between points along the foot. */
const STEP = 0.3;

export type Pt = readonly [number, number];

/** The foot: points round the yard in tiles, evenly spaced, and each one's way out, unit length. */
export interface Foot {
  readonly pts: readonly Pt[];
  readonly out: readonly Pt[];
}

/** The signed area of a ring, positive when it runs clockwise on screen (y down). */
const area = (ring: readonly Pt[]): number => {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i] as Pt;
    const q = ring[(i + 1) % ring.length] as Pt;
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
};

const feet = new WeakMap<Landing, Foot>();

/** The shield's foot on a landing, worked out once and kept. */
export function footOf(landing: Landing): Foot {
  const known = feet.get(landing);
  if (known) return known;
  const front = frontOf(landing);
  const W = landing.width + 2 * PAD;
  const H = landing.height + 2 * PAD;
  const mask = new Uint8Array(W * H);
  for (let y = 0; y < landing.height; y++)
    for (let x = 0; x < landing.width; x++)
      if (front.out[y * landing.width + x] === 0) mask[(y + PAD) * W + x + PAD] = 1;
  let ring: Pt[] = [];
  let most = 0;
  for (const r of curves(mask, W, H)) {
    const a = Math.abs(area(r));
    if (a > most) {
      most = a;
      ring = r.map(([x, y]) => [x - PAD, y - PAD] as Pt);
    }
  }
  // Clockwise on screen, so the way out is the edge's direction turned a quarter to the left.
  if (area(ring) < 0) ring.reverse();
  const foot = resample(ring);
  feet.set(landing, foot);
  return foot;
}

/** The ring at STEP tiles a point, with each point's way out. */
function resample(ring: readonly Pt[]): Foot {
  if (ring.length < 3) return { pts: [], out: [] };
  const lens: number[] = [];
  let total = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i] as Pt;
    const q = ring[(i + 1) % ring.length] as Pt;
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    lens.push(d);
    total += d;
  }
  const n = Math.max(12, Math.round(total / STEP));
  const pts: Pt[] = [];
  let seg = 0;
  let into = 0;
  for (let k = 0; k < n; k++) {
    const want = (k * total) / n;
    while (into + (lens[seg] as number) < want && seg < ring.length - 1)
      into += lens[seg++] as number;
    const p = ring[seg] as Pt;
    const q = ring[(seg + 1) % ring.length] as Pt;
    const t = (lens[seg] as number) > 0 ? (want - into) / (lens[seg] as number) : 0;
    pts.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
  }
  const out: Pt[] = pts.map((_, k) => {
    const a = pts[(k + n - 2) % n] as Pt;
    const b = pts[(k + 2) % n] as Pt;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    // Clockwise with y down: the outside is to the left of the way along.
    return [dy / l, -dx / l];
  });
  return { pts, out };
}

/** Whether a point is inside the foot. */
export function insideFoot(foot: Foot, x: number, y: number): boolean {
  let inside = false;
  const p = foot.pts;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i] as Pt;
    const [xj, yj] = p[j] as Pt;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The point of the foot nearest (x, y), and how far it is. */
export function nearestOnFoot(foot: Foot, x: number, y: number): { at: Pt; d: number } {
  let best = 0;
  let bd = Number.POSITIVE_INFINITY;
  for (let k = 0; k < foot.pts.length; k++) {
    const [px, py] = foot.pts[k] as Pt;
    const d = (px - x) ** 2 + (py - y) ** 2;
    if (d < bd) {
      bd = d;
      best = k;
    }
  }
  return { at: foot.pts[best] as Pt, d: Math.sqrt(bd) };
}

/** A slam on the shield: where on the foot, how bright its flare is still, and by whom. */
export interface Hit {
  readonly x: number;
  readonly y: number;
  /** 1 on the tick it lands, falling to 0 over FLARE ticks. */
  readonly k: number;
  readonly by: number;
  /** Whether it lands on this tick, when the body is drawn striking. */
  readonly now: boolean;
}

/**
 * The slams on the shield at tick `ct` (fractions allowed) from the cycle's 0:00: each body
 * within REACH of the foot from the siege to the break slams it every SLAM ticks at a phase from
 * its id, and its flare lasts FLARE ticks.
 */
export function hitsOf(
  foot: Foot,
  bodies: readonly { id: number; x: number; y: number; alpha: number }[],
  ct: number,
  siege: number,
  broke: number,
): Hit[] {
  const out: Hit[] = [];
  const tick = Math.floor(ct);
  if (tick < siege || tick >= broke || foot.pts.length === 0) return out;
  for (const b of bodies) {
    if (b.alpha < 0.5) continue;
    const phase = Math.floor(hash2(b.id, 5, 952) * SLAM);
    const landed = tick - ((((tick + phase) % SLAM) + SLAM) % SLAM);
    if (landed < siege) continue;
    const age = ct - landed;
    if (age >= FLARE) continue;
    const { at, d } = nearestOnFoot(foot, b.x, b.y);
    if (d > REACH) continue;
    out.push({ x: at[0], y: at[1], k: 1 - age / FLARE, by: b.id, now: landed === tick });
  }
  return out;
}

/** How far the wall is up at `ct`, 0 to 1: up over HALF_SECOND from the march, down over BREAK_TICKS. */
export function riseAt(ct: number, march: number, broke: number): number {
  const up = Math.max(0, Math.min(1, (ct - march) / HALF_SECOND));
  const down = Math.max(0, Math.min(1, (ct - broke) / BREAK_TICKS));
  return up * (1 - down);
}

// ---------------------------------------------------------------------------
// The mesh: one geometry for the wall, the near side's strip and the rim, shaped in the vertex
// shader so the wall's height can follow the camera's citizen height without being rebuilt.

const KIND_WALL = 0;
const KIND_STRIP = 1;
const KIND_RIM = 2;
/** Rows up the wall. */
const ROWS = 10;

const VERTEX = `attribute vec3 foot;
attribute vec2 outN;
attribute vec3 prof;
uniform float wallH;
uniform float rise;
varying vec2 vGround;
varying float vT;
varying float vKind;
varying float vW;
void main() {
  float t = prof.x;
  float w = prof.y;
  vec3 n = vec3(outN.x, 0.0, outN.y);
  vec3 p = foot;
  if (prof.z < 0.5) {
    float th = t * 1.1;
    float h = wallH * w * rise;
    p += vec3(0.0, h * sin(th) / sin(1.1), 0.0) - n * (h * 0.25 * (1.0 - cos(th)) / (1.0 - cos(1.1)));
  } else if (prof.z < 1.5) {
    p += n * (t * 0.5 * (1.0 - w) * rise) + vec3(0.0, 0.03, 0.0);
  } else {
    p += vec3(0.0, 0.02 + t * 0.06 * wallH * rise, 0.0);
  }
  vGround = p.xz;
  vT = t;
  vKind = prof.z;
  vW = w;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const FRAGMENT = `uniform vec3 colour;
uniform vec3 flareColour;
uniform float light;
uniform float rise;
uniform vec4 hits[${MOST_HITS}];
varying vec2 vGround;
varying float vT;
varying float vKind;
varying float vW;
void main() {
  float a;
  if (vKind < 0.5) a = 0.07 + 0.5 * pow(vT, 6.0) + 0.3 * pow(1.0 - vT, 5.0);
  else if (vKind < 1.5) a = 0.3 * (1.0 - vT) * (1.0 - vW);
  else a = 1.4;
  float flare = 0.0;
  for (int i = 0; i < ${MOST_HITS}; i++) {
    vec4 h = hits[i];
    if (h.z <= 0.0) continue;
    vec2 d = vGround - h.xy;
    float up = vKind < 0.5 ? (1.0 - vT) : 1.0;
    flare += h.z * exp(-dot(d, d) / 0.5) * up;
  }
  vec3 c = colour * a * light + flareColour * flare * (vKind > 1.5 ? 3.0 : 1.4);
  gl_FragColor = vec4(c * rise, 1.0);
}`;

/** The shield as drawn on one landing. */
export class Shield3D {
  readonly mesh: THREE.Mesh;
  readonly foot: Foot;
  private readonly mat: THREE.ShaderMaterial;
  private readonly hits: THREE.Vector4[];

  /** `z` gives the ground's height at a tile point. */
  constructor(foot: Foot, z: (x: number, y: number) => number) {
    this.foot = foot;
    const footA: number[] = [];
    const outA: number[] = [];
    const prof: number[] = [];
    const index: number[] = [];
    const n = foot.pts.length;
    // Each foot point's side weight: full where the way out points north (the far side), none
    // where it points across or toward the viewer.
    const w = foot.out.map(([, oy]) => Math.max(0, Math.min(1, -oy * 1.25)) ** 0.8);
    let base = 0;
    const band = (kind: number, rows: number): void => {
      for (let k = 0; k < n; k++) {
        const [x, y] = foot.pts[k] as Pt;
        const [ox, oy] = foot.out[k] as Pt;
        const h = z(x, y);
        for (let r = 0; r <= rows; r++) {
          footA.push(x, h, y);
          outA.push(ox, oy);
          prof.push(r / rows, w[k] as number, kind);
        }
      }
      for (let k = 0; k < n; k++) {
        const a = base + k * (rows + 1);
        const b = base + ((k + 1) % n) * (rows + 1);
        for (let r = 0; r < rows; r++)
          index.push(a + r, b + r, a + r + 1, a + r + 1, b + r, b + r + 1);
      }
      base += n * (rows + 1);
    };
    band(KIND_WALL, ROWS);
    band(KIND_STRIP, 1);
    band(KIND_RIM, 1);
    const g = new THREE.BufferGeometry();
    // Three needs a position to bound and count by; the shader places every vertex from `foot`.
    g.setAttribute("position", new THREE.Float32BufferAttribute(footA, 3));
    g.setAttribute("foot", new THREE.Float32BufferAttribute(footA, 3));
    g.setAttribute("outN", new THREE.Float32BufferAttribute(outA, 2));
    g.setAttribute("prof", new THREE.Float32BufferAttribute(prof, 3));
    g.setIndex(index);
    this.hits = Array.from({ length: MOST_HITS }, () => new THREE.Vector4());
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        wallH: { value: 1 },
        rise: { value: 0 },
        light: { value: 1 },
        colour: { value: col("#f6cf6a").multiplyScalar(0.9) },
        flareColour: { value: col("#fff0c0").multiplyScalar(2.2) },
        hits: { value: this.hits },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  /**
   * Shows the shield at `rise` (0 hides it), `tall` tiles to a citizen, its light at `strength`
   * of the pool, with these slams on it.
   */
  update(rise: number, tall: number, strength: number, hits: readonly Hit[]): void {
    this.mesh.visible = rise > 0 && this.foot.pts.length > 0;
    const u = this.mat.uniforms as Record<string, THREE.IUniform>;
    (u.rise as THREE.IUniform).value = rise;
    (u.wallH as THREE.IUniform).value = WALL_CITIZENS * tall;
    (u.light as THREE.IUniform).value = 0.55 + 0.45 * Math.max(0, Math.min(1, strength));
    const top = [...hits].sort((a, b) => b.k - a.k).slice(0, MOST_HITS);
    this.hits.forEach((h, i) => {
      const t = top[i];
      if (t) h.set(t.x, t.y, t.k, 0);
      else h.set(0, 0, 0, 0);
    });
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
