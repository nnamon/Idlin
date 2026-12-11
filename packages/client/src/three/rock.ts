// The country's rock on the 3D landing (#951): each outcrop a large mass and a few smaller ones,
// and boulders and scree in groups of mixed size. A mass stands on its footprint, a broken
// polygon from layout.ts, in two to six beds of uneven height. On the side its sheer face looks
// to, the beds stand one on the next in a single face; round the other side each bed steps in
// from the one under it, leaving a ledge. Its top is a flat slab, a little tilted. The faces are
// flat, so the corners stay sharp. Moss grows only in the tucks behind some ledges and thinly on
// the top. Every mass and boulder is built from its own seed, so no two are the same piece.

import * as THREE from "three";
import { type Field, groundZ, WATER_LEVEL } from "./ground.ts";
import type { Boulder, Pt, RockBody } from "./layout.ts";
import { col, hash2, LOOK, painted, rng } from "./look.ts";
import { join, normals, weld } from "./woods.ts";

/** How much moss the top slab takes, and the tuck behind a mossy ledge. */
const MOSS_TOP = 0.1;
const MOSS_TUCK = 0.4;

/** A mass of rock, in tile coordinates, with its colours, every face flat. */
function body(b: RockBody, z: number): THREE.BufferGeometry {
  const rnd = rng(b.seed * 2654435 + 17);
  const outline = b.outline;
  const n = outline.length;
  const cx = b.x;
  const cy = b.y;
  // How far round each corner is from the sheer side: 0 on it, 1 opposite.
  const round = outline.map(
    ([x, y]) => ((1 - Math.cos(Math.atan2(y - cy, x - cx) - b.sheer)) / 2) ** 0.8,
  );
  let reach = 0.3;
  for (const [x, y] of outline) reach = Math.max(reach, Math.hypot(x - cx, y - cy));
  // Two to four beds, one of them much deeper than the rest.
  const beds = b.tall < 0.9 ? 2 : 2 + Math.floor(rnd() * (b.tall > 1.8 ? 3 : 2));
  const hs: number[] = [];
  for (let i = 0; i < beds; i++) hs.push(0.35 + rnd() ** 2 * 1.4);
  const deep = Math.floor(rnd() * beds);
  hs[deep] = (hs[deep] as number) * 2;
  const sum = hs.reduce((s, v) => s + v, 0);
  // Each bed's footprint at its foot and at its top, as each corner's scale toward the middle:
  // the face on the sheer side stands straight, the others lean back a little.
  const scale: number[][] = [];
  const topScale: number[][] = [];
  const ys: number[] = [0];
  const tones: number[] = [];
  const mossy: boolean[] = [];
  for (let i = 0; i < beds; i++) {
    if (i === 0) scale.push(outline.map(() => 1));
    else {
      // Some beds step in a long way on the ledge side, some hardly at all, and the ledge's
      // width wanders along it.
      const step = rnd() < 0.25 ? 0.03 : 0.1 + rnd() * 0.22;
      scale.push(
        (topScale[i - 1] as number[]).map((s, k) => {
          const r = round[k] as number;
          const wander = r > 0.15 ? (rnd() - 0.5) * 0.1 : 0;
          return Math.max(0.18, s - step * r ** 1.4 * (0.7 + rnd() * 0.6) - wander);
        }),
      );
    }
    const batter = 0.02 + rnd() * 0.07;
    topScale.push(
      (scale[i] as number[]).map((s, k) => s * (1 - batter * (0.15 + 0.85 * (round[k] as number)))),
    );
    ys.push((ys[i] as number) + ((hs[i] as number) / sum) * b.tall);
    tones.push(0.84 + rnd() * 0.26);
    mossy.push(rnd() < 0.4);
  }
  // The beds dip a little one way through the whole mass, and the top slab tilts on that.
  const dip = Math.min(0.07, 0.22 / reach);
  const da = rnd() * Math.PI * 2;
  const dipX = Math.cos(da) * dip * rnd();
  const dipY = Math.sin(da) * dip * rnd();
  const tilt = Math.min(0.1, 0.2 / reach);
  const ta = rnd() * Math.PI * 2;
  const tiltX = Math.cos(ta) * tilt * rnd();
  const tiltY = Math.sin(ta) * tilt * rnd();
  const base = col(LOOK.crag[b.seed % LOOK.crag.length] as string);
  const moss = col(LOOK.ledge);
  const pos: number[] = [];
  const colr: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  /** A corner at scale `s` toward the middle, at height `y` over the base. */
  const corner = (k: number, s: number, y: number, top = false): [number, number, number] => {
    const [px, py] = outline[k % n] as Pt;
    const x = cx + (px - cx) * s;
    const yy = cy + (py - cy) * s;
    const lift =
      (x - cx) * dipX + (yy - cy) * dipY + (top ? (x - cx) * tiltX + (yy - cy) * tiltY : 0);
    return [x, z + y + lift, yy];
  };
  const vert = (p: [number, number, number], tone: number, mossK: number): number => {
    pos.push(...p);
    c.copy(base).multiplyScalar(tone).lerp(moss, mossK);
    colr.push(c.r, c.g, c.b);
    return pos.length / 3 - 1;
  };
  /** A quad a, b on the bottom and c, d over them, its own four corners so it shades flat. */
  const quad = (
    a: [number, number, number],
    bb: [number, number, number],
    cc: [number, number, number],
    d: [number, number, number],
    tone: number,
    mossLo = 0,
    mossHi = 0,
  ): void => {
    const ia = vert(a, tone, mossLo);
    const ib = vert(bb, tone, mossLo);
    const ic = vert(cc, tone, mossHi);
    const id = vert(d, tone, mossHi);
    idx.push(ia, ic, ib, ib, ic, id);
  };
  // The skirt, set into the ground.
  for (let k = 0; k < n; k++)
    quad(
      corner(k, 1, -0.4),
      corner(k + 1, 1, -0.4),
      corner(k, 1, 0),
      corner(k + 1, 1, 0),
      (tones[0] as number) * 0.72,
    );
  for (let i = 0; i < beds; i++) {
    const s = scale[i] as number[];
    const t = topScale[i] as number[];
    const y0 = ys[i] as number;
    const y1 = ys[i + 1] as number;
    const last = i === beds - 1;
    // A darker parting partway up some of the deeper beds.
    const part = y1 - y0 > 0.8 && rnd() < 0.5 ? y0 + (y1 - y0) * (0.25 + rnd() * 0.4) : -1;
    const tuck = i > 0 && mossy[i - 1] ? MOSS_TUCK * 0.5 : 0;
    const at = (kk: number, sc: number, y: number): [number, number, number] =>
      corner(kk, sc, y, last && y === y1);
    for (let k = 0; k < n; k++) {
      const kb = (k + 1) % n;
      const sa = s[k] as number;
      const sb = s[kb] as number;
      const ta = t[k] as number;
      const tb = t[kb] as number;
      // Each face a little lighter or darker than its neighbours.
      const tone = (tones[i] as number) * (0.92 + hash2(b.seed, i * 16 + k, 571) * 0.14);
      if (part > 0) {
        const f = (part - y0) / (y1 - y0);
        const ma = sa + (ta - sa) * f;
        const mb = sb + (tb - sb) * f;
        quad(
          at(k, sa, y0),
          at(k + 1, sb, y0),
          at(k, ma, part),
          at(k + 1, mb, part),
          tone * 0.86,
          tuck,
          0,
        );
        quad(at(k, ma, part), at(k + 1, mb, part), at(k, ta, y1), at(k + 1, tb, y1), tone);
      } else
        quad(at(k, sa, y0), at(k + 1, sb, y0), at(k, ta, y1), at(k + 1, tb, y1), tone, tuck, 0);
    }
    if (last) {
      // The top: a flat slab over the last bed, fanned from the middle.
      const tone = (tones[i] as number) * 1.05;
      const mid = vert(corner(0, 0, y1, true), tone, MOSS_TOP);
      for (let k = 0; k < n; k++) {
        const a = vert(corner(k, t[k] as number, y1, true), tone, MOSS_TOP);
        const bb = vert(corner(k + 1, t[(k + 1) % n] as number, y1, true), tone, MOSS_TOP);
        idx.push(mid, bb, a);
      }
    } else {
      // The ledge to the next bed: from this bed's top edge in to the next one's foot.
      const next = scale[i + 1] as number[];
      const tone = (tones[i] as number) * 1.06;
      const m = mossy[i] ? MOSS_TUCK : 0;
      for (let k = 0; k < n; k++) {
        const oa = vert(corner(k, t[k] as number, y1), tone, m * 0.3);
        const ob = vert(corner(k + 1, t[(k + 1) % n] as number, y1), tone, m * 0.3);
        const ia = vert(corner(k, next[k] as number, y1), tone, m);
        const ib = vert(corner(k + 1, next[(k + 1) % n] as number, y1), tone, m);
        idx.push(oa, ia, ob, ob, ia, ib);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(colr), 3));
  g.setIndex(idx);
  normals(g);
  return g;
}

/** A boulder: a lumpy, flattened stone, darker toward the ground. */
function boulder(s: Boulder, z: number): THREE.BufferGeometry {
  const rnd = rng(s.seed * 7907 + 3);
  const g0 = new THREE.IcosahedronGeometry(1, 1);
  g0.deleteAttribute("uv");
  g0.deleteAttribute("normal");
  const g = weld(g0);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const ph = [rnd() * 6, rnd() * 6, rnd() * 6];
  const sx = 0.8 + rnd() * 0.5;
  const sz = 0.8 + rnd() * 0.5;
  const sy = 0.5 + rnd() * 0.3;
  const turn = rnd() * Math.PI;
  const base = col(LOOK.crag[(s.seed >>> 0) % LOOK.crag.length] as string).multiplyScalar(
    0.9 + rnd() * 0.2,
  );
  const colr = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const zz = p.getZ(i);
    const w =
      1 +
      0.16 * Math.sin(x * 2.1 + (ph[0] as number)) * Math.cos(zz * 1.9 + (ph[1] as number)) +
      0.1 * Math.sin(y * 2.7 + (ph[2] as number));
    // Flat underneath, so it sits.
    const yy = Math.max(-0.35, y * sy * w);
    const lx = x * sx * w;
    const lz = zz * sz * w;
    p.setXYZ(
      i,
      s.x + (lx * Math.cos(turn) - lz * Math.sin(turn)) * s.size,
      z + (yy + 0.2) * s.size,
      s.y + (lx * Math.sin(turn) + lz * Math.cos(turn)) * s.size,
    );
    const k = 0.7 + 0.3 * Math.min(1, Math.max(0, (y + 0.4) / 1.2));
    colr.set([base.r * k, base.g * k, base.b * k], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colr, 3));
  normals(g);
  return g;
}

/** The outcrops and boulders as one mesh. */
export function rockOf(
  f: Field,
  bodies: readonly RockBody[],
  boulders: readonly Boulder[],
): THREE.Mesh | null {
  const parts: THREE.BufferGeometry[] = [];
  for (const b of bodies) {
    // Set into the ground at its lowest point under the middle and the footprint's corners.
    let z = groundZ(f, b.x, b.y);
    for (const [x, y] of b.outline) z = Math.min(z, groundZ(f, x, y));
    parts.push(body(b, z));
  }
  // A boulder in water stands out of it.
  for (const s of boulders)
    parts.push(boulder(s, Math.max(groundZ(f, s.x, s.y), WATER_LEVEL - s.size * 0.3)));
  if (!parts.length) return null;
  const m = new THREE.Mesh(join(parts), painted());
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
