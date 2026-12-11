// The country's rock on the 3D landing (#951, #980). Each run of rock tiles is one low body that
// comes up out of the ground: its foot takes the ground's colour, goes to scree and then to rock,
// and its surface is partly terraced on the run's beds. Pieces of five builds stand on its high
// ground (layout.ts says where): crag, tooth, slab, pair and boulder, each a stack of rings round
// its broken footprint with smooth normals, its own taper, lean and broken top. The pieces are
// grooved and banded on the same beds as the body, so the bands run across neighbouring pieces.
// The shade side of rock takes a cooler fill than the rest of the landing, so it reads cooler
// than the lit face.

import * as THREE from "three";
import { type Field, groundZ, sample, WATER_LEVEL } from "./ground.ts";
import {
  type Beds,
  type Boulder,
  liftAt,
  type Pt,
  type RockBodies,
  type RockBuild,
  type RockPiece,
  reachOf,
} from "./layout.ts";
import { col, fbm, hash2, LOOK, painted, rng, vnoise } from "./look.ts";
import { join, normals, weld } from "./woods.ts";

/** The body's grid, in tiles. */
const STEP = 1 / 3;
/** How far the body is sunk under the ground at its foot, so it comes out of the ground. */
const SINK = 0.06;
/** How far a piece is set into what it stands on. */
const SET_IN = 0.25;
/** A piece's rings are about this far apart, in tiles, so a groove on the beds shows. */
const RING = 0.1;
/**
 * The sky's fill on rock in shade, as a factor: cooler than the lit face. On dusk ground the
 * dusk's own cool fill (`duskSky` in look.ts) takes over, so this goes the other way to leave
 * rock in shadow a near-neutral slate rather than blue.
 */
const SHADE = "vec3(0.74, 0.86, 1.16)";
const DUSK_SHADE = "vec3(0.9, 0.8, 0.6)";

const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The run of rock a tile point is on, or -1. */
function runAt(f: Field, b: RockBodies, x: number, y: number): number {
  const i = Math.floor(x) - f.x0;
  const j = Math.floor(y) - f.y0;
  if (i < 0 || j < 0 || i >= f.w || j >= f.h) return -1;
  return b.run[j * f.w + i] as number;
}

/** Where a point sits on a run's beds: which bed, how far up it (0 to 1), and the bed coordinate. */
function bedOf(beds: Beds, x: number, y: number, z: number): { n: number; u: number; off: number } {
  const off = (x * Math.cos(beds.angle) + y * Math.sin(beds.angle)) * beds.dip;
  const t = (z + off) / beds.step - beds.phase;
  const n = Math.floor(t);
  return { n, u: t - n, off };
}

/**
 * The body of rock at a tile point: its height, the ground's, how far it stands over the ground,
 * and on its terraces how much of the point is tread (1) or riser (0), and which bed.
 */
function bodyAt(
  f: Field,
  b: RockBodies,
  x: number,
  y: number,
): { z: number; g: number; tread: number; bed: number; run: number } {
  const g = groundZ(f, x, y);
  let l = liftAt(f, b, x, y);
  // Smaller swells over the large ones.
  if (l > 0) l *= 0.88 + 0.24 * fbm(x * 0.45, y * 0.45, 313, 2);
  let z = g + l - SINK;
  const run = runAt(f, b, x, y);
  const beds = run >= 0 ? b.beds[run] : undefined;
  if (!beds || l <= 0) return { z, g, tread: 0, bed: 0, run };
  // Partly terraced: a tread over most of each bed, then a steep riser to the next.
  const { n, u, off } = bedOf(beds, x, y, z);
  const e = smoothstep(0.55, 1, u);
  const terraced = (n + e + beds.phase) * beds.step - off;
  z += (terraced - z) * 0.8 * smoothstep(0.08, 0.35, l);
  return { z, g, tread: 1 - e, bed: n, run };
}

/** The top of what stands at a tile point: the body of rock where it is over the ground. */
export function rockTop(f: Field, b: RockBodies, x: number, y: number): number {
  const s = bodyAt(f, b, x, y);
  return Math.max(s.g, s.z);
}

const MOSS = col(LOOK.ledge);

/** A run's rock colour, a little different on each bed. */
function rockColour(run: number, bed: number, out: THREE.Color): THREE.Color {
  out.set(LOOK.crag[((run % LOOK.crag.length) + LOOK.crag.length) % LOOK.crag.length] as string);
  return out.multiplyScalar(0.94 + hash2(bed, run, 881) * 0.12);
}

/** The bodies of rock as one mesh: a grid over the rock tiles, where it stands over the ground. */
function bodiesOf(f: Field, b: RockBodies): THREE.BufferGeometry | null {
  const per = Math.round(1 / STEP);
  const pos: number[] = [];
  const colr: number[] = [];
  const idx: number[] = [];
  const at = new Map<number, number>();
  const above = new Map<number, boolean>();
  const gw = f.w * per + 1;
  const c = new THREE.Color();
  const ground = new THREE.Color();
  const scree = new THREE.Color();
  const vertex = (gi: number, gj: number): number => {
    const key = gj * gw + gi;
    const had = at.get(key);
    if (had !== undefined) return had;
    const x = f.x0 + gi * STEP;
    const y = f.y0 + gj * STEP;
    const s = bodyAt(f, b, x, y);
    const h = s.z - s.g;
    // At the foot the ground's own colour, then scree, then the rock and its beds.
    ground.setRGB(
      sample(f, f.color, 3, 0, x, y),
      sample(f, f.color, 3, 1, x, y),
      sample(f, f.color, 3, 2, x, y),
    );
    rockColour(Math.max(0, s.run), s.bed, c);
    const grit = 0.9 + hash2(gi, gj, 77) * 0.16;
    scree.copy(ground).lerp(c, 0.55).multiplyScalar(grit);
    // Patches of lighter and darker stone, and grass taking the treads here and there.
    const patch = fbm(x * 0.5, y * 0.5, 501, 2);
    const rock = c.clone().multiplyScalar((0.88 + s.tread * 0.12) * (0.88 + patch * 0.24));
    const green = s.tread * smoothstep(0.45, 0.7, fbm(x * 0.35, y * 0.35, 502, 2));
    c.copy(ground)
      .lerp(scree, smoothstep(-0.02, 0.1, h))
      .lerp(rock, smoothstep(0.12, 0.4, h))
      .lerp(MOSS, 0.4 * green * smoothstep(0.3, 0.6, h));
    const n = pos.length / 3;
    pos.push(x, s.z, y);
    colr.push(c.r, c.g, c.b);
    at.set(key, n);
    above.set(key, h > -0.01);
    return n;
  };
  for (let j = 0; j < f.h; j++)
    for (let i = 0; i < f.w; i++) {
      if ((b.run[j * f.w + i] as number) < 0) continue;
      for (let sj = 0; sj < per; sj++)
        for (let si = 0; si < per; si++) {
          const gi = i * per + si;
          const gj = j * per + sj;
          const q = [
            vertex(gi, gj),
            vertex(gi + 1, gj),
            vertex(gi, gj + 1),
            vertex(gi + 1, gj + 1),
          ];
          const keys = [gj * gw + gi, gj * gw + gi + 1, (gj + 1) * gw + gi, (gj + 1) * gw + gi + 1];
          // Under the ground all round: the ground shows there.
          if (!keys.some((k) => above.get(k))) continue;
          const [a, bb, cc, d] = q as [number, number, number, number];
          idx.push(a, cc, bb, bb, cc, d);
        }
    }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(colr), 3));
  g.setIndex(idx);
  normals(g);
  return g;
}

/** How far a ray from (cx, cy) at angle `a` runs before it leaves the polygon. */
function rayRadius(poly: readonly Pt[], cx: number, cy: number, a: number): number {
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  let best = Infinity;
  for (let k = 0; k < poly.length; k++) {
    const [px, py] = poly[k] as Pt;
    const [qx, qy] = poly[(k + 1) % poly.length] as Pt;
    const ex = qx - px;
    const ey = qy - py;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((px - cx) * ey - (py - cy) * ex) / den;
    const s = ((px - cx) * dy - (py - cy) * dx) / den;
    if (t > 1e-6 && s >= 0 && s <= 1) best = Math.min(best, t);
  }
  return Number.isFinite(best) ? best : reachOf(poly, cx, cy) * 0.5;
}

/** One column of rock: rings round a footprint, each at its own height. */
interface Column {
  readonly cx: number;
  readonly cy: number;
  /** The footprint's radius at each of the ring's angles. */
  readonly radial: readonly number[];
  readonly tall: number;
  readonly build: RockBuild;
  readonly turn: number;
  readonly leanX: number;
  readonly leanY: number;
}

/** A column's rim height over its base at angle `a`: broken and tilted, never flat. */
function rimOf(c: Column, a: number, k: number, seed: number): number {
  const d = a - c.turn;
  const rough = 1 + (hash2(k, seed, 61) - 0.5) * 0.08;
  switch (c.build) {
    case "crag":
      // One corner lowered, and the rest of the top a little tilted.
      return (
        c.tall * (1 - 0.32 * Math.max(0, Math.cos(d)) ** 3 + 0.07 * Math.cos(d * 2 + 1)) * rough
      );
    case "slab":
      // A steep bedding plane: low on one side, high on the other.
      return c.tall * (0.36 + 0.64 * (1 - Math.cos(d)) * 0.5) * rough;
    case "pair":
      return c.tall * (1 - 0.22 * Math.max(0, Math.cos(d)) ** 2) * rough;
    case "boulder":
      return c.tall * 0.45 * rough;
    default:
      return c.tall;
  }
}

/** A column's width at a share `u` of the way up its side, as a share of its footprint. */
function sideOf(build: RockBuild, u: number): number {
  switch (build) {
    case "tooth":
      return (1 - u) ** 0.8 * (1 - 0.1 * u);
    case "slab":
      return 1 - 0.08 * u;
    case "boulder":
      return 1 + 0.06 * u;
    default:
      return 1 - 0.16 * u;
  }
}

/**
 * The top's height at a share `p` of the way out from its middle (0) to the rim (1): a plane
 * through the rim for a slab, a low crown for a crag or a pair, a dome for a boulder.
 */
function capOf(c: Column, rim: number, mean: number, p: number): number {
  if (c.build === "boulder") return rim + (c.tall - rim) * Math.sqrt(Math.max(0, 1 - p * p));
  const crown = c.build === "slab" ? 0 : 0.06 * c.tall;
  return mean + (rim - mean) * p + crown * (1 - p * p);
}

/** Where the cap's rings sit, from the rim in to the middle. */
const CAP = [0.97, 0.9, 0.78, 0.6, 0.38];

/** One column as a ring mesh with smooth normals, standing on `base`. */
function column(
  c: Column,
  base: number,
  beds: Beds,
  run: number,
  seed: number,
  tone: number,
): THREE.BufferGeometry {
  const n = c.radial.length;
  const rims = c.radial.map((_, k) => rimOf(c, (k / n) * Math.PI * 2, k, seed));
  const mean = rims.reduce((s, t) => s + t, 0) / n;
  const tooth = c.build === "tooth";
  // The rim's edge is rounded over the outer part of the cap.
  const shoulder = tooth || c.build === "boulder" ? 0 : Math.min(0.25, 0.12 * c.tall);
  const sideTop = Math.max(...rims);
  const side = Math.max(4, Math.ceil((sideTop + SET_IN) / RING));
  const meanR = c.radial.reduce((s, r) => s + r, 0) / n;
  // The tooth's point stands off its middle, and its spine bends.
  const apexX = tooth ? Math.cos(c.turn) * meanR * 0.35 : 0;
  const apexY = tooth ? Math.sin(c.turn) * meanR * 0.35 : 0;
  const bend = tooth ? meanR * 0.2 : 0;
  const ph = hash2(seed, run, 64) * 6;
  const pos: number[] = [];
  const colr: number[] = [];
  const idx: number[] = [];
  const colour = new THREE.Color();
  const rough = c.build === "boulder" ? 0.06 : 0.2;
  // The sides: rings from under the base to just under the rim (to the point, for a tooth).
  const rings: number[] = [];
  for (let m = 0; m <= side; m++) rings.push(tooth ? (m / side) * 0.97 : m / side);
  for (const v of rings)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const top = (rims[k] as number) - shoulder;
      const h = -SET_IN + v * (top + SET_IN);
      const u = Math.max(0, h) / top;
      const lift = Math.max(0, h);
      const sway = Math.sin(u * Math.PI * 1.3 + ph) * bend;
      const mx = c.cx + c.leanX * lift + apexX * u ** 1.5 - Math.sin(c.turn) * sway;
      const my = c.cy + c.leanY * lift + apexY * u ** 1.5 + Math.cos(c.turn) * sway;
      let r = (c.radial[k] as number) * sideOf(c.build, u);
      const z = base + h;
      const bed = bedOf(beds, mx + Math.cos(a) * r, my + Math.sin(a) * r, z);
      // The beds: each stands in or out of the next, more on some sides than others, and about
      // half the partings are cut in a groove, each to its own depth.
      const cut = Math.max(0, hash2(bed.n, run, 884) - 0.45) * 1.8;
      const groove =
        c.build === "boulder"
          ? 0
          : Math.exp(-(((bed.u * beds.step) / 0.08) ** 2)) * cut * smoothstep(0.05, 0.25, h);
      const ledge =
        (hash2(bed.n, run, 883) - 0.5) * 0.5 +
        (vnoise(Math.cos(a) * 1.3 + bed.n * 3.7, Math.sin(a) * 1.3 + seed, run + 5) - 0.5);
      // Never out past the footprint (`radialOf` keeps each radius 6% or more inside it).
      r *= (1 - 0.12 * groove) * Math.min(1.05, 1 + ledge * rough * smoothstep(0, 0.2, h));
      pos.push(mx + Math.cos(a) * r, z, my + Math.sin(a) * r);
      rockColour(run, bed.n, colour).multiplyScalar(tone);
      // Darker where it meets what it stands on and in each groove.
      colour.multiplyScalar((0.74 + 0.26 * smoothstep(-0.1, 0.4, h)) * (1 - 0.28 * groove));
      colr.push(colour.r, colour.g, colour.b);
    }
  // The cap: rings in from the rim, over the shoulder, to the middle.
  const caps = tooth ? [] : CAP;
  const topR = sideOf(c.build, 1);
  for (const p of caps)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const rim = rims[k] as number;
      const h = capOf(c, rim, mean, p) - shoulder * p ** 8;
      const r = (c.radial[k] as number) * topR * p;
      pos.push(
        c.cx + c.leanX * h + Math.cos(a) * r,
        base + h,
        c.cy + c.leanY * h + Math.sin(a) * r,
      );
      const bed = bedOf(beds, c.cx, c.cy, base + h);
      rockColour(run, bed.n, colour).multiplyScalar(tone * 1.03);
      colour.lerp(
        MOSS,
        0.14 * smoothstep(0.4, 0.8, vnoise(Math.cos(a) * 2 * p, Math.sin(a) * 2 * p, seed)),
      );
      colr.push(colour.r, colour.g, colour.b);
    }
  const count = rings.length + caps.length;
  for (let m = 0; m < count - 1; m++)
    for (let k = 0; k < n; k++) {
      const a = m * n + k;
      const b = m * n + ((k + 1) % n);
      const cc = a + n;
      const d = b + n;
      idx.push(a, cc, b, b, cc, d);
    }
  // The last point: the middle of the top, or the tooth's point.
  const peak = tooth ? c.tall : capOf(c, mean, mean, 0);
  const apex = pos.length / 3;
  pos.push(c.cx + c.leanX * peak + apexX, base + peak, c.cy + c.leanY * peak + apexY);
  rockColour(run, 0, colour).multiplyScalar(tone * 1.03);
  colr.push(colour.r, colour.g, colour.b);
  const last = (count - 1) * n;
  for (let k = 0; k < n; k++) idx.push(last + k, apex, last + ((k + 1) % n));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(colr), 3));
  g.setIndex(idx);
  normals(g);
  return g;
}

/** The footprint's radii round (cx, cy), each a little short of the outline, broken a little. */
function radialOf(
  poly: readonly Pt[],
  cx: number,
  cy: number,
  n: number,
  seed: number,
  most = Infinity,
): number[] {
  const out: number[] = [];
  for (let k = 0; k < n; k++)
    out.push(
      Math.min(most, rayRadius(poly, cx, cy, (k / n) * Math.PI * 2)) *
        (0.88 + hash2(k, seed, 63) * 0.06),
    );
  return out;
}

/** A piece of rock, standing on `base`: one column, or two for a pair. */
function piece(p: RockPiece, base: number, beds: Beds): THREE.BufferGeometry[] {
  const rnd = rng(p.seed * 7919 + 13);
  const tone = 0.92 + rnd() * 0.14;
  // Fewer sides on a small piece: a tile is about 20 px across at landing size.
  const n = Math.min(20, Math.max(8, Math.round(reachOf(p.outline, p.x, p.y) * 7)));
  if (p.build !== "pair")
    return [
      column(
        {
          cx: p.x,
          cy: p.y,
          radial: radialOf(p.outline, p.x, p.y, n, p.seed),
          tall: p.tall,
          build: p.build,
          turn: p.turn,
          leanX: p.leanX,
          leanY: p.leanY,
        },
        base,
        beds,
        p.run,
        p.seed,
        tone,
      ),
    ];
  // A pair: two columns on one footprint, split along its turn, the second lower, leaning apart.
  const reach = reachOf(p.outline, p.x, p.y);
  const ox = Math.cos(p.turn) * reach * 0.3;
  const oy = Math.sin(p.turn) * reach * 0.3;
  return [1, -1].map((s, i) => {
    const cx = p.x + ox * s;
    const cy = p.y + oy * s;
    return column(
      {
        cx,
        cy,
        radial: radialOf(p.outline, cx, cy, n, p.seed + i, reach * 0.62).map((r) => r * 0.95),
        tall: p.tall * (i ? 0.68 : 1),
        build: "pair",
        turn: p.turn + (i ? Math.PI : 0),
        leanX: p.leanX + Math.cos(p.turn) * 0.05 * s,
        leanY: p.leanY + Math.sin(p.turn) * 0.05 * s,
      },
      base,
      beds,
      p.run,
      p.seed + i * 31,
      tone * (i ? 0.96 : 1),
    );
  });
}

/** A boulder: a lumpy, flattened stone, darker toward the ground. */
function boulder(s: Boulder, z: number): THREE.BufferGeometry {
  const rnd = rng(s.seed * 7907 + 3);
  // A stone a few pixels across needs no more than twenty faces.
  const g0 = new THREE.IcosahedronGeometry(1, s.size < 0.15 ? 0 : 1);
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

/** The painted material with the sky's fill cooled in shade, for rock only. */
function rockMaterial(): THREE.MeshToonMaterial {
  const m = painted();
  const hazed = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    hazed.call(m, s, r);
    s.fragmentShader = s.fragmentShader.replace(
      "#include <lights_fragment_end>",
      `#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= mix(${SHADE}, ${DUSK_SHADE}, max(duskAt(vHazeGround), duskAll));`,
    );
  };
  m.customProgramCacheKey = () => "rock-shade";
  return m;
}

/** The bodies, the pieces on them and the boulders as one mesh. */
export function rockOf(
  f: Field,
  bodies: RockBodies,
  pieces: readonly RockPiece[],
  boulders: readonly Boulder[],
): THREE.Mesh | null {
  const parts: THREE.BufferGeometry[] = [];
  const body = bodiesOf(f, bodies);
  if (body) parts.push(body);
  for (const p of pieces) {
    // Set on the lowest of what it stands on, under its middle and round its footprint.
    let z = rockTop(f, bodies, p.x, p.y);
    for (const [x, y] of p.outline) z = Math.min(z, rockTop(f, bodies, x, y));
    const beds = bodies.beds[p.run] as Beds;
    parts.push(...piece(p, z, beds));
  }
  // A boulder in water stands out of it; on the body it sits on the body.
  for (const s of boulders)
    parts.push(boulder(s, Math.max(rockTop(f, bodies, s.x, s.y), WATER_LEVEL - s.size * 0.3)));
  if (!parts.length) return null;
  const m = new THREE.Mesh(join(parts), rockMaterial());
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
