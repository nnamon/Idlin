// The monsters on the 3D landing (#948): the families' rigs from the lookdev sheet
// (lookdev/c-monster.ts) as lit solids, in the pose and facing the 2D frame draws. One unit is a
// citizen's height, as for the citizen.
//
// - Each part takes a step of its family's hide by the tone the rig gives it (spot black, far
//   limb, body, horn): umber spiders, slate hounds, oxblood brutes and elites, as `HIDES` in
//   landing/palette.ts. The hides sit low, so the shaded side is a step above black under the
//   sky and the family's hue shows where the sun falls.
// - A warm rim where a surface turns from the viewer toward the sun or the sky, so a back reads
//   as a lit line against the shaded flank behind it. It is not shadowed, at a lower strength,
//   so a pack in wood shade still shows each body's outline.
// - Eyes are small lit balls in the pack's red, under the bloom threshold; the spider's sits in
//   its pale eye.
// - Each body has its own size, a turn off its facing and a shift in value, all from its id, so
//   no two bodies of a pack are one drawing at one offset.
//
// Bodies are drawn as one InstancedMesh per drawing (family, pose, facing, build), reused from
// frame to frame.

import * as THREE from "three";
import type { Facing } from "../citizen/pose.ts";
import { TALL } from "../citizen/pose.ts";
import { nearestDiagonal } from "../landing/poses.ts";
import { DEPTH, SHEAR } from "../landing/project.ts";
import {
  type Family,
  HIDE,
  hasFrame,
  LEADER,
  type Facing as MFacing,
  type MonsterShape,
  type Pose as MPose,
  monsterSolids,
} from "../lookdev/c-monster.ts";
import { type Laid, type Outline, outlineOf, STENCIL } from "./cover.ts";
import type { Monster3 } from "./frame.ts";
import { at3, col, glowing, hash2, merge, painted, rod, sunDirection, tint } from "./look.ts";

const S = (p: readonly [number, number, number]): THREE.Vector3 =>
  new THREE.Vector3(p[0] / TALL, p[2] / TALL, -p[1] / TALL);

function shapeGeom(s: MonsterShape): THREE.BufferGeometry | null {
  switch (s.kind) {
    case "ball": {
      const g = new THREE.SphereGeometry(1, 16, 12);
      const ax = s.axes.map(S);
      const m = new THREE.Matrix4().makeBasis(
        ax[0] as THREE.Vector3,
        ax[1] as THREE.Vector3,
        ax[2] as THREE.Vector3,
      );
      m.setPosition(S(s.c));
      g.applyMatrix4(m);
      g.computeVertexNormals();
      return g;
    }
    case "tube": {
      const a = S(s.a);
      const b = S(s.b);
      if (a.distanceTo(b) < 1e-4) return null;
      const white = new THREE.Color(1, 1, 1);
      return merge([
        tint(rod(a, b, s.ra / TALL, s.rb / TALL, 12), white),
        tint(new THREE.SphereGeometry(s.ra / TALL, 12, 8).translate(a.x, a.y, a.z), white),
        tint(new THREE.SphereGeometry(s.rb / TALL, 12, 8).translate(b.x, b.y, b.z), white),
      ]);
    }
    case "flat": {
      if (s.pts.length < 3) return null;
      const pts = s.pts.map(S);
      const pos: THREE.Vector3[] = [];
      for (let i = 1; i + 1 < pts.length; i++) {
        pos.push(pts[0] as THREE.Vector3, pts[i] as THREE.Vector3, pts[i + 1] as THREE.Vector3);
        pos.push(pts[0] as THREE.Vector3, pts[i + 1] as THREE.Vector3, pts[i] as THREE.Vector3);
      }
      return new THREE.BufferGeometry().setFromPoints(pos);
    }
    case "disc":
      return null;
  }
}

// ---------------------------------------------------------------------------
// The hides

/** A family's hide in four steps, darkest first: spot black, far limb, body, horn and edge. */
export type Hide4 = readonly [string, string, string, string];

/**
 * The hides as albedo. The body step sits low so the sun lifts it to the family's hue and the
 * sky alone leaves it near black; the spot black is a step under it, never pure black.
 */
export const HIDE3D: Readonly<Record<Family, Hide4>> = {
  fodder: ["#140e0a", "#21170f", "#36261a", "#5c4430"],
  hunter: ["#0e131c", "#1a2232", "#2a3a54", "#40567c"],
  brute: ["#120a0c", "#201014", "#33171c", "#4a2128"],
  elite: ["#120a0c", "#201014", "#33171c", "#4a2128"],
};
/** A sleeping spider is pale: its body and legs take these, lit and less lit. */
const ASLEEP = ["#6e5c4a", "#5c4a3a"] as const;

/** What a part is drawn in, from the rig's own tones and tag. */
function toneOf(family: Family, tones: readonly number[], tag: string): THREE.Color {
  const h = HIDE3D[family];
  switch (tag) {
    case "tooth":
      return col("#c4b494");
    case "mouth":
      return col("#200a10");
    case "sail":
      return col("#7a2a18");
    case "rib":
      return col("#200c0a");
    case "club":
      return col("#463222");
    case "eye":
      return col("#d8ccb8");
  }
  const base = tones[1];
  if (base === HIDE.top) return col(ASLEEP[0]);
  if (base === HIDE.light) return col(family === "fodder" && tag === "leg" ? ASLEEP[1] : h[3]);
  if (base === HIDE.base) return col(h[2]);
  if (base === HIDE.shade) return col(h[1]);
  return col(h[0]);
}

const EYE = new THREE.Color("#ff2a30").multiplyScalar(0.85);

// ---------------------------------------------------------------------------
// One body's variety

export interface Variety {
  /** Its size against the family's. */
  readonly scale: number;
  /** A turn off its 2D facing, in radians, counter-clockwise seen from above. */
  readonly yaw: number;
  /** Its hide's value against the family's. */
  readonly value: number;
}

/** How one body differs from the rest of its pack, from its id alone. */
export function varietyOf(id: number, family: Family, build: number): Variety {
  const a = hash2(id, 1, 948);
  const b = hash2(id, 2, 948);
  const c = hash2(id, 3, 948);
  const spread = family === "fodder" ? 0.3 : family === "hunter" ? 0.2 : 0.14;
  // A leader is a head taller than its pack and is never drawn smaller than it.
  const leader = family === "hunter" && build === LEADER;
  const scale = leader ? 1 + spread / 2 + a * 0.06 : 1 - spread / 2 + a * spread;
  return { scale, yaw: (b - 0.5) * 0.5, value: 0.86 + c * 0.28 };
}

// ---------------------------------------------------------------------------
// The material: the painted ramp and the haze, with the rim on top

/** Toward the viewer, along the cabinet projection (camera.ts). */
const VIEW = new THREE.Vector3(SHEAR, DEPTH, 1).normalize();
const RIM = new THREE.Color("#ffc080");

const RIM_PARS = `uniform vec3 rimView;
uniform vec3 rimSun;
uniform vec3 rimColour;`;
// View space is world space under the cabinet camera, so `normal` is the world's.
const RIM_FRAGMENT = `{
  float edge = smoothstep(0.5, 0.88, 1.0 - clamp(dot(normal, rimView), 0.0, 1.0));
  float toward = clamp(dot(normal, rimSun) * 0.7 + normal.y * 0.6, 0.0, 1.0);
  outgoingLight += rimColour * edge * toward * (min(diffuseColor.rgb, vec3(0.2)) * 7.0 + 0.06);
}
#include <opaque_fragment>`;

/**
 * A monster's body marks the stencil wherever it is the nearest thing drawn so far. Bodies are
 * drawn after every other solid (`AFTER`), so a mark left at the end is where a monster is in
 * front of everything: there, and only there, a citizen behind it shows through (#979).
 */
const MARKS = {
  stencilWrite: true,
  stencilRef: STENCIL.MON,
  stencilWriteMask: STENCIL.MON,
  stencilFunc: THREE.AlwaysStencilFunc,
  stencilFail: THREE.KeepStencilOp,
  stencilZFail: THREE.KeepStencilOp,
  stencilZPass: THREE.ReplaceStencilOp,
} as const;
/** The bodies' draw order: after the citizens (1) and everything else solid (0). */
const AFTER = 2;

function rimmed(rim: THREE.Color = RIM): THREE.MeshToonMaterial {
  const m = painted(MARKS);
  const haze = m.onBeforeCompile;
  const sun = sunDirection();
  m.onBeforeCompile = (s, r) => {
    haze.call(m, s, r);
    Object.assign(s.uniforms, {
      rimView: { value: VIEW },
      rimSun: { value: sun },
      rimColour: { value: rim },
    });
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\n${RIM_PARS}`)
      .replace("#include <opaque_fragment>", RIM_FRAGMENT);
  };
  m.customProgramCacheKey = () => "monster-rim";
  return m;
}

// ---------------------------------------------------------------------------
// The drawings, and the instanced meshes that draw them

interface Drawing {
  readonly body: THREE.InstancedMesh;
  /** The body on screen, one unit to a citizen's height (cover.ts). */
  readonly outline: Outline;
  readonly eyes: THREE.InstancedMesh | null;
  /** Bodies laid this frame. */
  used: number;
  /** The last frame it was used. */
  seen: number;
}

/** The drawing a monster is shown in: lying poses only come in the diagonals. */
function drawingKey(a: Monster3): { pose: MPose; facing: MFacing; key: string } {
  let pose: MPose = a.pose;
  let facing: MFacing = a.facing;
  if (
    pose === "rest" ||
    pose === "rest-up" ||
    pose === "rest-low" ||
    pose === "fall" ||
    pose === "dead"
  )
    facing = nearestDiagonal(facing as Facing) as MFacing;
  if (!hasFrame(a.family, pose, facing)) pose = "stand";
  return { pose, facing, key: `${a.family}|${pose}|${facing}|${a.build}` };
}

function build(
  family: Family,
  pose: MPose,
  facing: MFacing,
  b: number,
): {
  body: THREE.BufferGeometry;
  eyes: THREE.BufferGeometry | null;
} {
  const body: THREE.BufferGeometry[] = [];
  const eyes: THREE.BufferGeometry[] = [];
  for (const s of monsterSolids(family, pose, facing, b)) {
    if (s.shape.kind === "disc") {
      const c = S(s.shape.c);
      // The spider's one eye is what a viewer counts a swarm by, so it is drawn larger.
      const big = family === "fodder" ? 1.15 : 0.75;
      if (s.tag === "red") {
        const r = Math.max(0.025, (s.shape.r / TALL) * big);
        eyes.push(tint(new THREE.SphereGeometry(r, 10, 8).translate(c.x, c.y, c.z), EYE));
      } else if (s.tag === "eye" && family === "fodder") {
        // Its pale round the red; open or shut, it is what shows.
        const r = Math.max(0.035, (s.shape.r / TALL) * big);
        body.push(
          tint(
            new THREE.SphereGeometry(r, 12, 8).translate(c.x, c.y, c.z),
            toneOf(family, [], "eye"),
          ),
        );
      } else if (s.shape.peg) {
        const g = new THREE.ConeGeometry((s.shape.peg[0] / TALL) * 0.6, s.shape.peg[1] / TALL, 8);
        g.translate(c.x, c.y + s.shape.peg[1] / TALL / 2, c.z);
        body.push(tint(g, toneOf(family, [], "tooth")));
      }
      continue;
    }
    const g = shapeGeom(s.shape);
    if (!g) continue;
    body.push(tint(g, toneOf(family, s.tones, s.tag)));
  }
  return { body: merge(body), eyes: eyes.length ? merge(eyes) : null };
}

/** Drawings kept before the least recently used are let go. */
const MOST_DRAWINGS = 240;

/** How a set of monsters is drawn apart from the landing's own: the horde's darker hides. */
export interface MonsterLook {
  /** The hides' value against the families'. */
  readonly value?: number;
  /** The rim's colour and strength. */
  readonly rim?: THREE.Color;
  /** The eyes' light against the families'. */
  readonly eyes?: number;
}

/**
 * The landing's monsters, laid again each frame into instanced meshes kept between frames. A
 * monster with an `alpha` under 1 is drawn that much darker, eyes and all, as it comes in.
 */
export class Monsters {
  readonly group = new THREE.Group();
  private readonly drawings = new Map<string, Drawing>();
  private readonly bodyMat: THREE.MeshToonMaterial;
  private readonly eyeMat = Object.assign(glowing(), MARKS);
  /** Every body laid by the last `update`, for what covers a citizen (cover.ts). */
  laid: Laid[] = [];
  private readonly value: number;
  private readonly eyes: number;

  constructor(look: MonsterLook = {}) {
    this.bodyMat = rimmed(look.rim);
    this.value = look.value ?? 1;
    this.eyes = look.eyes ?? 1;
  }
  private frame = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly c = new THREE.Color();
  private static readonly UP = new THREE.Vector3(0, 1, 0);

  /** Lays every monster at its place, `tall` tiles to a citizen's height. */
  update(monsters: readonly Monster3[], tall: number): void {
    this.frame++;
    this.laid = [];
    const by = new Map<string, Monster3[]>();
    for (const a of monsters) {
      const d = drawingKey(a);
      let list = by.get(d.key);
      if (!list) {
        list = [];
        by.set(d.key, list);
      }
      list.push(a);
    }
    for (const d of this.drawings.values()) d.used = 0;
    for (const [key, list] of by) {
      const first = list[0] as Monster3;
      const d = this.drawing(key, first, list.length);
      d.seen = this.frame;
      for (const a of list) {
        const v = varietyOf(a.id, a.family, a.build);
        this.p.copy(at3(a.x, a.y, a.z));
        this.q.setFromAxisAngle(Monsters.UP, v.yaw);
        this.s.setScalar(tall * v.scale);
        this.m.compose(this.p, this.q, this.s);
        d.body.setMatrixAt(d.used, this.m);
        // Its turn off the facing is left out of its outline: a quarter of a radian at most.
        this.laid.push({ x: a.x, y: a.y, z: a.z, k: tall * v.scale, outline: d.outline });
        const alpha = (a as { alpha?: number }).alpha ?? 1;
        d.body.setColorAt(d.used, this.c.setScalar(v.value * this.value * alpha));
        d.eyes?.setMatrixAt(d.used, this.m);
        d.eyes?.setColorAt(d.used, this.c.setScalar(alpha * this.eyes));
        d.used++;
      }
    }
    for (const d of this.drawings.values()) {
      d.body.count = d.used;
      d.body.instanceMatrix.needsUpdate = true;
      if (d.body.instanceColor) d.body.instanceColor.needsUpdate = true;
      if (d.eyes) {
        d.eyes.count = d.used;
        d.eyes.instanceMatrix.needsUpdate = true;
        if (d.eyes.instanceColor) d.eyes.instanceColor.needsUpdate = true;
      }
    }
    this.trim();
  }

  /** The drawing for a key, with room for `n` bodies. */
  private drawing(key: string, a: Monster3, n: number): Drawing {
    const had = this.drawings.get(key);
    if (had && had.body.instanceMatrix.count >= n) return had;
    const room = Math.max(8, 2 ** Math.ceil(Math.log2(n)));
    let body: THREE.BufferGeometry;
    let eyes: THREE.BufferGeometry | null;
    let outline: Outline;
    if (had) {
      body = had.body.geometry;
      eyes = had.eyes?.geometry ?? null;
      outline = had.outline;
      this.letGo(key, had, false);
    } else {
      const { pose, facing } = drawingKey(a);
      ({ body, eyes } = build(a.family, pose, facing, a.build));
      outline = outlineOf(body.getAttribute("position").array, body.index?.array);
    }
    const bodyMesh = new THREE.InstancedMesh(body, this.bodyMat, room);
    bodyMesh.renderOrder = AFTER;
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    bodyMesh.frustumCulled = false;
    bodyMesh.setColorAt(0, this.c.setScalar(1));
    this.group.add(bodyMesh);
    let eyeMesh: THREE.InstancedMesh | null = null;
    if (eyes) {
      eyeMesh = new THREE.InstancedMesh(eyes, this.eyeMat, room);
      eyeMesh.renderOrder = AFTER;
      eyeMesh.frustumCulled = false;
      eyeMesh.setColorAt(0, this.c.setScalar(1));
      this.group.add(eyeMesh);
    }
    const d: Drawing = { body: bodyMesh, eyes: eyeMesh, outline, used: 0, seen: this.frame };
    this.drawings.set(key, d);
    return d;
  }

  /** Lets go of the drawings least recently used, past MOST_DRAWINGS. */
  private trim(): void {
    if (this.drawings.size <= MOST_DRAWINGS) return;
    const old = [...this.drawings.entries()]
      .filter(([, d]) => d.seen < this.frame)
      .sort((x, y) => x[1].seen - y[1].seen);
    for (const [key, d] of old.slice(0, this.drawings.size - MOST_DRAWINGS))
      this.letGo(key, d, true);
  }

  private letGo(key: string, d: Drawing, geometry: boolean): void {
    for (const m of [d.body, d.eyes]) {
      if (!m) continue;
      this.group.remove(m);
      m.dispose();
      if (geometry) m.geometry.dispose();
    }
    this.drawings.delete(key);
  }
}
