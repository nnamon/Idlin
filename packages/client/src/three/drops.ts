// The drops' markers on the 3D landing (#1001): the poles of landing/drops.ts as lit solids, at
// the sizes and in the colours the 2D markers have. One unit is a citizen's height, as for the
// figures. A rare is a pole with a swallowtail, a unique a taller pole with a plate its name is
// lettered on by the live landing, an Add or an Acid a pole with a pale or a dark disc.
//
// Each kind is one InstancedMesh built once, the unique's plate another (stretched across to its
// name), and the dust a sixth; they share one material. Each frame only their matrices are laid
// again, into buffers kept between frames.

import * as THREE from "three";
import { TALL } from "../citizen/pose.ts";
import {
  DARK_DISC,
  MARKER_TALL,
  type Marked,
  PALE_DISC,
  PLATE,
  PLATE_AT,
  POLE,
  SWALLOWTAIL,
} from "../landing/drops.ts";
import type { Drop3, Dust3 } from "./frame.ts";
import { at3, col, merge, painted, tint } from "./look.ts";

/** The most of each kind laid in a frame; past it the rest wait for the ground to clear. */
export const MOST_MARKERS = 400;

/** How far the swallowtail and the disc turn off the screen's plane toward the south, so their west face takes the sun. */
const TURN = 0.52;
/** The dust's tone: the bible's dust, greyed to sit on the lit ground. */
const DUST = "#a8987a";

const u = (n: number): number => n / TALL;

/** A pole `tall` citizens high, its foot at the origin. */
function pole(tall: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(u(5), u(7), tall, 8, 1);
  g.translate(0, tall / 2, 0);
  return tint(g, col(POLE[1]));
}

/** A flat shape in the east-up plane, `deep` thick, turned toward the south by TURN about the pole. */
function cloth(shape: THREE.Shape, deep: number, c: string): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, { depth: deep, bevelEnabled: false });
  g.translate(0, 0, -deep / 2);
  g.rotateY(-TURN);
  return tint(g, col(c));
}

/** A marker's pole and what it carries, in citizen heights; the unique's plate is apart. */
export function markerGeometry(kind: Marked): THREE.BufferGeometry {
  const top = MARKER_TALL[kind];
  if (kind === "rare") {
    // The 2D swallowtail's corners, its fork cut a third of the way in from the fly.
    const w = u(120);
    const h = u(74);
    const s = new THREE.Shape();
    s.moveTo(u(4), top - u(4));
    s.lineTo(u(4) + w, top - u(10));
    s.lineTo(u(4) + w * 0.68, top - u(4) - h / 2);
    s.lineTo(u(4) + w, top - h + u(2));
    s.lineTo(u(4), top - h);
    s.closePath();
    return merge([pole(top), cloth(s, u(3), SWALLOWTAIL[1])]);
  }
  if (kind === "unique") return pole(top);
  const r = u(46);
  const s = new THREE.Shape();
  s.absarc(0, top - r - u(6), r, 0, Math.PI * 2, false);
  const disc = cloth(s, u(5), (kind === "add" ? PALE_DISC : DARK_DISC)[1]);
  // In front of the pole, toward the viewer.
  disc.translate(0, 0, u(8));
  return merge([pole(top), disc]);
}

/** The unique's plate as a unit box, its left, bottom, middle at the origin. */
function plateGeometry(): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(1, 1, u(4));
  g.translate(0.5, 0.5, 0);
  return tint(g, col(PLATE[1]));
}

/** Three low puffs round a foot, a citizen across. */
function dustGeometry(): THREE.BufferGeometry {
  const puffs = [
    [-0.22, 0.05, 0.08, 0.09],
    [0.2, 0.06, 0.04, 0.08],
    [0.02, 0.05, 0.16, 0.07],
  ].map(([x, y, z, r]) => {
    const g = new THREE.SphereGeometry(r as number, 8, 6);
    g.scale(1.4, 0.8, 1.4);
    g.translate(x as number, y as number, z as number);
    return tint(g, col(DUST));
  });
  return merge(puffs);
}

/** The markers' one material: the ramp, with a little of their own colour in the shade, as the citizens have. */
function markerMaterial(): THREE.MeshToonMaterial {
  const m = painted();
  const haze = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    haze(s, r);
    s.fragmentShader = s.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * 0.1;",
    );
  };
  m.customProgramCacheKey = () => "marker";
  return m;
}

const KINDS = ["rare", "unique", "add", "acid"] as const satisfies readonly Marked[];

/** The landing's markers and their dust, laid again each frame into meshes kept between frames. */
export class Markers {
  readonly group = new THREE.Group();
  private readonly kinds: Record<Marked, THREE.InstancedMesh>;
  private readonly plates: THREE.InstancedMesh;
  private readonly dust: THREE.InstancedMesh;
  /** Where each unique's plate was drawn last, its middle, in tiles east, south and up. */
  readonly plateAt = new Map<number, readonly [number, number, number]>();
  private readonly m = new THREE.Matrix4();
  private readonly n = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private static readonly SOUTH = new THREE.Vector3(0, 0, 1);

  constructor() {
    const mat = markerMaterial();
    const mesh = (g: THREE.BufferGeometry): THREE.InstancedMesh => {
      const m = new THREE.InstancedMesh(g, mat, MOST_MARKERS);
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.count = 0;
      m.visible = false;
      this.group.add(m);
      return m;
    };
    this.kinds = {
      rare: mesh(markerGeometry("rare")),
      unique: mesh(markerGeometry("unique")),
      add: mesh(markerGeometry("add")),
      acid: mesh(markerGeometry("acid")),
    };
    this.plates = mesh(plateGeometry());
    this.dust = mesh(dustGeometry());
    this.dust.castShadow = false;
  }

  /**
   * Lays the markers at their places, `tall` tiles to a citizen's height, each foot on `ground`
   * (tile x, y, z to the height it stands at).
   */
  update(
    drops: readonly Drop3[],
    dust: readonly Dust3[],
    tall: number,
    ground: (x: number, y: number, z: number) => number,
  ): void {
    const used: Record<Marked, number> = { rare: 0, unique: 0, add: 0, acid: 0 };
    let plates = 0;
    this.plateAt.clear();
    for (const d of drops) {
      const mesh = this.kinds[d.kind];
      const i = used[d.kind];
      if (i >= MOST_MARKERS) continue;
      const z = ground(d.x, d.y, d.z);
      this.p.copy(at3(d.x, d.y, z));
      // Leaning east turns the top toward +x: clockwise seen from the south.
      this.q.setFromAxisAngle(Markers.SOUTH, -d.lean);
      this.s.setScalar(tall);
      this.m.compose(this.p, this.q, this.s);
      mesh.setMatrixAt(i, this.m);
      used[d.kind] = i + 1;
      if (d.kind !== "unique" || plates >= MOST_MARKERS) continue;
      // The plate: across and up from the pole's side, in the same lean.
      const [w, h] = d.plate;
      this.n.makeTranslation(PLATE_AT.x, PLATE_AT.top - h, 0);
      this.v.set(w, h, 1);
      this.n.scale(this.v);
      this.n.premultiply(this.m);
      this.plates.setMatrixAt(plates++, this.n);
      // Its middle, which the name is lettered on. The lettering is level, so a leaning plate,
      // on the one tick it is planted, goes without it.
      if (d.lean !== 0) continue;
      this.v.set(0.5, 0.5, 0).applyMatrix4(this.n);
      this.plateAt.set(d.id, [this.v.x, this.v.z, this.v.y]);
    }
    let puffs = 0;
    for (const d of dust) {
      if (puffs >= MOST_MARKERS) break;
      this.p.copy(at3(d.x, d.y, ground(d.x, d.y, d.z)));
      this.q.identity();
      // The second tick's dust is wider and lower, settling.
      const k = d.age === 0 ? 1 : 1.5;
      this.s.set(tall * k, tall * (d.age === 0 ? 1 : 0.6), tall * k);
      this.m.compose(this.p, this.q, this.s);
      this.dust.setMatrixAt(puffs++, this.m);
    }
    for (const kind of KINDS) this.finish(this.kinds[kind], used[kind]);
    this.finish(this.plates, plates);
    this.finish(this.dust, puffs);
  }

  private finish(m: THREE.InstancedMesh, count: number): void {
    m.count = count;
    m.visible = count > 0;
    if (count > 0) m.instanceMatrix.needsUpdate = true;
  }
}
