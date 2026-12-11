// A stand-in monster on the 3D landing, from the M1 mockup (#945): the families' rigs from the
// lookdev sheets as dark solids with lit eyes, in the pose and facing the 2D frame draws. One
// unit is a citizen's height, as for the citizen. Issue 3 of the #945 plan replaces this module.

import * as THREE from "three";
import type { Facing } from "../citizen/pose.ts";
import { TALL } from "../citizen/pose.ts";
import { nearestDiagonal } from "../landing/poses.ts";
import {
  hasFrame,
  type Facing as MFacing,
  type MonsterShape,
  type Pose as MPose,
  monsterSolids,
} from "../lookdev/c-monster.ts";
import type { Monster3 } from "./frame.ts";
import { col, glowing, LOOK, merge, painted, rod, tint } from "./look.ts";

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

const TONE: Record<string, string> = {
  tooth: "#cdbf9e",
  mouth: "#3a1018",
  sail: "#6a2a1c",
  club: "#4a3628",
  eye: "#1a1418",
};

const cache = new Map<string, { body: THREE.BufferGeometry; eyes: THREE.BufferGeometry | null }>();
let bodyMat: THREE.Material | null = null;
let eyeMat: THREE.Material | null = null;

/** A monster as meshes, one unit a citizen's height, standing at the origin. */
export function monsterObject(a: Monster3): THREE.Group {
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
  const key = `${a.family}|${pose}|${facing}|${a.build}`;
  let built = cache.get(key);
  if (!built) {
    const body: THREE.BufferGeometry[] = [];
    const eyes: THREE.BufferGeometry[] = [];
    for (const s of monsterSolids(a.family, pose, facing, a.build)) {
      if (s.shape.kind === "disc") {
        const c = S(s.shape.c);
        if (s.tag === "red") {
          const r = Math.max(0.03, (s.shape.r / TALL) * 0.8);
          eyes.push(tint(new THREE.SphereGeometry(r, 10, 8).translate(c.x, c.y, c.z), LOOK.eye));
        } else if (s.shape.peg) {
          const g = new THREE.ConeGeometry((s.shape.peg[0] / TALL) * 0.6, s.shape.peg[1] / TALL, 8);
          g.translate(c.x, c.y + s.shape.peg[1] / TALL / 2, c.z);
          body.push(tint(g, col(TONE.tooth as string)));
        }
        continue;
      }
      const g = shapeGeom(s.shape);
      if (!g) continue;
      const tone = TONE[s.tag]
        ? col(TONE[s.tag] as string)
        : col(LOOK.hide).multiplyScalar(s.tag === "hide" ? 0.9 : 1.05);
      body.push(tint(g, tone));
    }
    built = { body: merge(body), eyes: eyes.length ? merge(eyes) : null };
    if (cache.size > 400) {
      for (const old of cache.values()) {
        old.body.dispose();
        old.eyes?.dispose();
      }
      cache.clear();
    }
    cache.set(key, built);
  }
  bodyMat ??= painted();
  eyeMat ??= glowing();
  const group = new THREE.Group();
  const m = new THREE.Mesh(built.body, bodyMat);
  m.castShadow = true;
  m.receiveShadow = true;
  group.add(m);
  if (built.eyes) group.add(new THREE.Mesh(built.eyes, eyeMat));
  return group;
}
