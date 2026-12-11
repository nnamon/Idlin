// A den on the 3D landing (#948): a mound of earth with growth on top, an entrance of standing
// stones and a lintel on the side toward the viewer, and the mouth lit from inside, with a pool
// of that light on the ground in front. One unit is a citizen's height; the landing scales it
// each frame, as it does the figures. The mouth's foot is at the den's place, where the 2D frame
// letters the den just under it.

import * as THREE from "three";
import { col, glowing, hash2, merge, painted, rng, smooth, tint } from "./look.ts";

const EARTH = ["#5a4230", "#6a4e36", "#4e3a2a"] as const;
const GROWTH = ["#4a5626", "#56622c"] as const;
const STONE = ["#5c5650", "#66605a", "#544e4a"] as const;
/** The fire inside, under the bloom threshold by day. */
const FIRE = new THREE.Color("#ff9a48").multiplyScalar(0.95);
const DARK = new THREE.Color("#0a0606");

/** A lumpy stone, `w` by `h` by `d`, its foot on the ground at (x, z). */
function stone(
  x: number,
  z: number,
  w: number,
  h: number,
  d: number,
  seed: number,
  lean = 0,
): THREE.BufferGeometry {
  const r = rng(seed);
  const g = smooth(new THREE.IcosahedronGeometry(0.5, 1));
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const k = 1 + (hash2(i, seed, 5) - 0.5) * 0.3;
    p.setXYZ(i, p.getX(i) * w * k, (p.getY(i) + 0.5) * h * k, p.getZ(i) * d * k);
  }
  g.computeVertexNormals();
  g.rotateZ(lean);
  g.rotateY((r() - 0.5) * 0.6);
  g.translate(x, -0.04, z);
  return tint(g, col(STONE[Math.floor(r() * STONE.length)] as string));
}

/** The mound: a low dome, wider than tall, earth on its flanks and growth on its crown. */
function mound(seed: number): THREE.BufferGeometry {
  const g = smooth(new THREE.IcosahedronGeometry(1, 3));
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const colour = new Float32Array(p.count * 3);
  const earth = EARTH.map((c) => col(c));
  const growth = GROWTH.map((c) => col(c));
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k =
      1 +
      (hash2(Math.round(x * 40), Math.round(z * 40) + Math.round(y * 40) * 97, seed) - 0.5) * 0.16;
    p.setXYZ(i, x * 1.25 * k, Math.max(-0.1, y) * 0.95 * k, z * 0.9 * k);
    const n = hash2(Math.round(x * 9), Math.round(z * 9), seed + 1);
    if (y > 0.78 + n * 0.12) c.copy(growth[n < 0.5 ? 0 : 1] as THREE.Color);
    else c.copy(earth[Math.floor(n * earth.length)] as THREE.Color);
    colour.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colour, 3));
  g.computeVertexNormals();
  const out = g.toNonIndexed();
  out.deleteAttribute("uv");
  return out;
}

/** The mouth: an arch, black at its rim and lit deep inside, in a fan from its foot. */
function mouth(w: number, h: number, z: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const colour: number[] = [];
  const n = 14;
  const at = (a: number): [number, number] => [Math.cos(a) * (w / 2), Math.sin(a) * h];
  // The light is low in the opening, at the back of the den, and the rim is in shadow.
  const glow = [0, h * 0.28];
  for (let i = 0; i < n; i++) {
    const [x0, y0] = at(Math.PI - (i / n) * Math.PI);
    const [x1, y1] = at(Math.PI - ((i + 1) / n) * Math.PI);
    pos.push(glow[0] as number, glow[1] as number, z - 0.02, x0, y0, z, x1, y1, z);
    colour.push(FIRE.r, FIRE.g, FIRE.b, DARK.r, DARK.g, DARK.b, DARK.r, DARK.g, DARK.b);
  }
  // The floor of the opening, lit from inside, so the arch has a foot.
  const [fw, fd] = [w * 0.5, 0.18];
  pos.push(-fw, 0.01, z, fw, 0.01, z, 0, 0.01, z - fd);
  colour.push(DARK.r, DARK.g, DARK.b, DARK.r, DARK.g, DARK.b, FIRE.r, FIRE.g, FIRE.b);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colour, 3));
  g.computeVertexNormals();
  return g;
}

/** The light from the mouth on the ground in front of it, added over whatever is there. */
function pool(w: number): THREE.Mesh {
  const g = new THREE.CircleGeometry(1, 20);
  g.rotateX(-Math.PI / 2);
  g.scale(w * 0.9, 1, 0.75);
  g.translate(0, 0.02, 0.3);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const colour = new Float32Array(p.count * 3);
  const warm = FIRE.clone().multiplyScalar(0.3);
  for (let i = 0; i < p.count; i++) {
    const d = Math.min(1, Math.hypot(p.getX(i) / (w * 0.9), (p.getZ(i) - 0.3) / 0.75));
    const k = (1 - d) ** 1.5;
    colour.set([warm.r * k, warm.g * k, warm.b * k], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colour, 3));
  const m = new THREE.Mesh(
    g,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  m.renderOrder = 2;
  return m;
}

/** A den standing at its place, one unit a citizen's height, for the landing to scale. */
export function denObject(seed: number): THREE.Group {
  const r = rng(seed * 7 + 3);
  const group = new THREE.Group();
  group.userData.den = true;
  // The mound sits behind the mouth, its front just past the den's place.
  const body = mound(seed);
  body.scale(1 + r() * 0.2, 0.9 + r() * 0.25, 1);
  body.translate(0, 0, -0.85);
  const w = 1.0 + r() * 0.12;
  const h = 0.74 + r() * 0.08;
  const z = 0.02;
  const parts: THREE.BufferGeometry[] = [body];
  // The entrance: a stone either side of the mouth and a slab laid across them.
  parts.push(stone(-w / 2 - 0.12, z - 0.05, 0.32, h + 0.12, 0.3, seed + 1, 0.08));
  parts.push(stone(w / 2 + 0.12, z - 0.05, 0.3, h + 0.05, 0.3, seed + 2, -0.1));
  const lintel = stone(0, 0, w + 0.55, 0.22, 0.32, seed + 3);
  lintel.translate(0, h + 0.02, z - 0.05);
  parts.push(lintel);
  // Stones round the foot, more on one side than the other.
  for (let i = 0; i < 4; i++) {
    const a = Math.PI * (0.15 + r() * 0.7) * (i % 2 ? 1 : -1);
    const s = 0.18 + r() * 0.22;
    parts.push(stone(Math.sin(a) * 1.4, -0.85 + Math.cos(a) * 0.95, s * 1.3, s, s, seed + 10 + i));
  }
  const solid = new THREE.Mesh(merge(parts), painted());
  solid.castShadow = true;
  solid.receiveShadow = true;
  const fire = glowing();
  fire.side = THREE.DoubleSide;
  const lit = new THREE.Mesh(mouth(w, h, z + 0.12), fire);
  group.add(solid, lit, pool(w));
  return group;
}
