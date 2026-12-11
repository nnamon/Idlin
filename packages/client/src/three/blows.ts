// The blows on the 3D landing (#949): every blow in the tick's message, drawn from the striker to
// what it struck, and the kills of the last few ticks. Nothing here keeps time of its own: a blow
// is drawn on the tick the sim resolved it. It travels from the striker over the first third of
// the tick (HIT) and lands there; its burst is brightest as it lands and down to about a third by
// the end of the tick. A kill's ring holds through the kill's tick and widens over the next three.
//
// - A citizen's melee blow: a crescent that sweeps round the striker and ends on the target, fat
//   at its leading end, tinted by its weapon or damage type with a white line along its middle.
// - A shot: the arrow flying from the bow to the target, with its trail behind it.
// - A monster's blow: a bite (two jaws snapping shut) for the hounds and the spider, three claw
//   slashes for the brute, on the side of the citizen it came from.
// - An arc: a jagged line that runs from the shocked monster to the one it jumps to.
// - Every blow, once it lands: a burst of spikes, longer on the side the blow travels toward, with
//   a small white core, a halo, a pool of its colour on the ground and a light for the bodies
//   round it. A citizen's burst sits on the striker's side of the citizen, with a smaller core, so
//   the citizen stays in sight. A kill's burst is in the kill colour and its spikes fly apart.
// - Several bursts close together share their glow: each one's halo, pool and light is divided
//   by how many bursts are within a citizen's height of it, and its spikes by the square root of
//   that, so a pack's kills don't add up to one white cloud.
//
// Everything but the ground's pools is laid out in the screen's plane and set a little in front of
// both bodies, along the projection's own direction, so it covers the fighters but stays behind
// anything that stands in front of them. All of it is additive and over the bloom threshold
// (`LOOK.bloom` in look.ts), the only thing on the landing that passes it by day.

import * as THREE from "three";
import { DEPTH, SHEAR } from "../landing/project.ts";
import { STENCIL, THROUGH_ALPHA } from "./cover.ts";
import { type Blow3, KILL_TICKS, type Kill3 } from "./frame.ts";
import { at3, rng } from "./look.ts";

/** How far a struck body is pushed back as the blow lands, in citizen heights. */
export const PUSH = 0.1;
/** When in its tick a blow lands, as a share of the tick: it travels from the striker until then. */
export const HIT = 1 / 3;
/** A blow's brightness at the end of its tick, as a share of its brightness as it lands. */
const END = 0.35;

/**
 * The blows' colours, in linear light. The cores are white once tone-mapped. The tints are
 * saturated and over the bloom threshold, so they glow in their own colour.
 */
export const BLOW = {
  /** The white-hot middle of every blow. */
  core: new THREE.Color("#fff6e4").multiplyScalar(4),
  /** A citizen's physical blow, by weapon family. */
  blade: new THREE.Color("#56d6ff").multiplyScalar(2.4),
  maul: new THREE.Color("#ff8c1a").multiplyScalar(3.2),
  spear: new THREE.Color("#4dffb0").multiplyScalar(1.9),
  bow: new THREE.Color("#ff5ad2").multiplyScalar(3.6),
  /** A citizen's elemental blow, by its damage type. */
  fire: new THREE.Color("#ff5a14").multiplyScalar(4),
  cold: new THREE.Color("#5aa8ff").multiplyScalar(3.2),
  lightning: new THREE.Color("#b48cff").multiplyScalar(3.4),
  /** A monster's. A red is dark for its strength, so it takes more to pass the threshold. */
  monster: new THREE.Color("#ff3a14").multiplyScalar(4.8),
  /** A kill: a monster killed, a citizen downed. */
  killed: new THREE.Color("#ffc43a").multiplyScalar(2.6),
  downed: new THREE.Color("#ff3418").multiplyScalar(5),
} as const;

/** A light a blow throws on the ground and the bodies round its contact. */
export interface BlowLight {
  readonly at: THREE.Vector3;
  readonly colour: THREE.Color;
  /** From 0 to about 2: a kill's is the strongest. */
  readonly strength: number;
}

export interface Blows {
  /** All of it as one additive mesh, or null when there is nothing to draw. */
  readonly mesh: THREE.Mesh | null;
  /** The contact lights, strongest first. */
  readonly lights: readonly BlowLight[];
  /** How many blows and kill rings were drawn. */
  readonly drawn: number;
  readonly rings: number;
}

/** The ground's height under a tile point, as the scene draws it, in tiles. */
export type GroundAt = (x: number, y: number) => number;

const LENGTH = Math.hypot(SHEAR, DEPTH, 1);
/** How far along the projection a point (three's X, Y, Z) lies: larger is nearer the viewer. */
const along = (p: THREE.Vector3): number => SHEAR * p.x + DEPTH * p.y + p.z;
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

/** A point on the screen's plane, in tiles: right, and up. */
type P = readonly [number, number];
const screen = (p: THREE.Vector3): P => [p.x - SHEAR * p.z, p.y - DEPTH * p.z];
const add = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k];
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]];
const len = (a: P): number => Math.hypot(a[0], a[1]);
const turn = (a: P, r: number): P => [
  a[0] * Math.cos(r) - a[1] * Math.sin(r),
  a[0] * Math.sin(r) + a[1] * Math.cos(r),
];
const perp = (a: P): P => [-a[1], a[0]];
const BLACK = new THREE.Color(0, 0, 0);

/** Triangles in additive vertex colours, laid on the screen's plane at one depth, or on the ground. */
class Strokes {
  readonly pos: number[] = [];
  readonly col: number[] = [];
  /** The depth (`along`) the screen's plane is laid at. */
  depth = 0;

  /** A screen point at the current depth, in three's axes. */
  lift(p: P): THREE.Vector3 {
    const t = (this.depth - SHEAR * p[0] - DEPTH * p[1]) / (LENGTH * LENGTH);
    return new THREE.Vector3(p[0] + SHEAR * t, p[1] + DEPTH * t, t);
  }

  tri(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    ca: THREE.Color,
    cb: THREE.Color,
    cc: THREE.Color,
  ): void {
    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    this.col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  }

  /**
   * A stroke along screen points: `width(t)` to each side of the line, `colour(t)` along its
   * middle, and dark at its edges, so it reads as a glow falling off from a bright line.
   */
  band(pts: readonly P[], width: (t: number) => number, colour: (t: number) => THREE.Color): void {
    const n = pts.length;
    if (n < 2) return;
    const rows: { l: THREE.Vector3; m: THREE.Vector3; r: THREE.Vector3; c: THREE.Color }[] = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const a = pts[Math.max(0, i - 1)] as P;
      const b = pts[Math.min(n - 1, i + 1)] as P;
      const d = sub(b, a);
      const k = len(d) || 1;
      const s = perp([d[0] / k, d[1] / k]);
      const p = pts[i] as P;
      const w = width(t);
      rows.push({
        l: this.lift(add(p, s, w)),
        m: this.lift(p),
        r: this.lift(add(p, s, -w)),
        c: colour(t),
      });
    }
    for (let i = 0; i + 1 < n; i++) {
      const a = rows[i] as (typeof rows)[number];
      const b = rows[i + 1] as (typeof rows)[number];
      this.tri(a.l, a.m, b.l, BLACK, a.c, BLACK);
      this.tri(b.l, a.m, b.m, BLACK, a.c, b.c);
      this.tri(a.m, a.r, b.m, a.c, BLACK, b.c);
      this.tri(b.m, a.r, b.r, b.c, BLACK, BLACK);
    }
  }

  /** A disc on the screen's plane, `colour` at the middle and dark at the rim. */
  disc(c: P, r: number, colour: THREE.Color, seg = 16): void {
    const m = this.lift(c);
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const b = ((i + 1) / seg) * Math.PI * 2;
      this.tri(
        m,
        this.lift(add(c, [Math.cos(a) * r, Math.sin(a) * r])),
        this.lift(add(c, [Math.cos(b) * r, Math.sin(b) * r])),
        colour,
        BLACK,
        BLACK,
      );
    }
  }

  /**
   * A ring of radius `r` and half-width `h`, `colour` along its middle, with `on(angle, radius)`
   * placing its points. With `fill`, a pool of `fill` light inside it.
   */
  ring(
    on: (a: number, r: number) => THREE.Vector3,
    r: number,
    h: number,
    colour: THREE.Color,
    fill: THREE.Color | null = null,
  ): void {
    const seg = 40;
    const mid = on(0, 0);
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const b = ((i + 1) / seg) * Math.PI * 2;
      if (h > 0) {
        const ai = on(a, Math.max(0, r - h));
        const am = on(a, r);
        const ao = on(a, r + h);
        const bi = on(b, Math.max(0, r - h));
        const bm = on(b, r);
        const bo = on(b, r + h);
        this.tri(ai, am, bi, BLACK, colour, BLACK);
        this.tri(bi, am, bm, BLACK, colour, colour);
        this.tri(am, ao, bm, colour, BLACK, colour);
        this.tri(bm, ao, bo, colour, BLACK, BLACK);
      }
      if (fill) this.tri(mid, on(a, r), on(b, r), fill, BLACK, BLACK);
    }
  }

  /** A ring's points lying on the ground round a tile point. */
  static onGround(x: number, y: number, ground: GroundAt): (a: number, r: number) => THREE.Vector3 {
    return (a, r) => {
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      return at3(px, py, ground(px, py) + 0.04);
    };
  }

  /** A ring's points where it would lie on flat ground at height `z`, lifted onto the screen's plane. */
  onScreen(x: number, y: number, z: number): (a: number, r: number) => THREE.Vector3 {
    return (a, r) => this.lift(screen(at3(x + Math.cos(a) * r, y + Math.sin(a) * r, z)));
  }

  mesh(): THREE.Mesh | null {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    const m = new THREE.Mesh(g, material);
    m.frustumCulled = false;
    return m;
  }
}

const material = new THREE.MeshBasicMaterial({
  vertexColors: true,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
  // Where a blow is in front of what it passes, for laying it again over a silhouette (#979).
  stencilWrite: true,
  stencilRef: STENCIL.BLOWN,
  stencilWriteMask: STENCIL.BLOWN,
  stencilFunc: THREE.AlwaysStencilFunc,
  stencilFail: THREE.KeepStencilOp,
  stencilZFail: THREE.KeepStencilOp,
  stencilZPass: THREE.ReplaceStencilOp,
});

/**
 * The blows again, after the citizens seen through monsters (#979), where a silhouette was laid
 * over a blow drawn in front: at the silhouette's share, so with what the silhouette left of the
 * first drawing the blow comes back whole, over it.
 */
const over = new THREE.MeshBasicMaterial({
  vertexColors: true,
  color: new THREE.Color(1, 1, 1).multiplyScalar(THROUGH_ALPHA),
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthTest: false,
  depthWrite: false,
  side: THREE.DoubleSide,
  stencilWrite: true,
  stencilRef: STENCIL.BLOWN | STENCIL.DONE,
  stencilFuncMask: STENCIL.BLOWN | STENCIL.DONE,
  stencilWriteMask: 0,
  stencilFunc: THREE.EqualStencilFunc,
  stencilFail: THREE.KeepStencilOp,
  stencilZFail: THREE.KeepStencilOp,
  stencilZPass: THREE.KeepStencilOp,
});

/** The frame's blows as drawn again over the silhouettes, sharing the blows' geometry. */
export function blowsOver(blows: THREE.Mesh): THREE.Mesh {
  const m = new THREE.Mesh(blows.geometry, over);
  m.frustumCulled = false;
  return m;
}

/** A blow's tint: lightning for an arc, a monster's red, or a citizen's by damage type and weapon. */
export function tintOf(b: Blow3): THREE.Color {
  if (b.arc) return BLOW.lightning;
  if (!b.citizen) return BLOW.monster;
  if (b.type !== "physical") return BLOW[b.type];
  return BLOW[b.weapon ?? "blade"];
}

/** The colour of a blow's burst: the kill colour for a kill, the blow's tint for a hit. */
export function burstOf(b: Blow3): THREE.Color {
  if (!b.kill) return tintOf(b);
  return b.citizen ? BLOW.killed : BLOW.downed;
}

/**
 * Where in its life a blow is, `f` into its tick: how far it has travelled (0 to 1, landing at
 * HIT), and how far its burst has gone since it landed (0 to 1, or -1 before it lands).
 */
export function phaseOf(f: number): { readonly travel: number; readonly after: number } {
  const g = clamp01(f);
  return { travel: clamp01(g / HIT), after: g < HIT ? -1 : (g - HIT) / (1 - HIT) };
}

/**
 * This tick's blows and the last few ticks' kills, as one mesh and the lights they throw. `tall`
 * is a citizen's height in tiles; `f` how far into the tick the frame is drawn.
 */
export function blowsOf(
  blows: readonly Blow3[],
  kills: readonly Kill3[],
  tall: number,
  tick: number,
  f: number,
  ground: GroundAt,
): Blows {
  const s = new Strokes();
  const lights: BlowLight[] = [];
  const T = tall;
  const { travel, after } = phaseOf(f);
  // The strokes stay at full strength while they travel and fade once they land, as the bursts do.
  const fade = after < 0 ? 1 : 1 - (1 - END) * after;

  // Where each blow's burst lands on screen, and how many bursts share its glow.
  const placed = blows.map((b) => {
    const from3 = at3(b.from[0], b.from[1], b.from[2] + b.fromUp * T);
    const to3 = at3(b.to[0], b.to[1], b.to[2] + b.toUp * T);
    const S = screen(from3);
    const G = screen(to3);
    const d = sub(G, S);
    const L = len(d);
    const n: P = L > 1e-4 ? [d[0] / L, d[1] / L] : [1, 0];
    // A citizen struck keeps the burst off its body: on its side toward the striker.
    const onCitizen = !b.citizen;
    const C = onCitizen ? add(G, n, -Math.min(0.3 * T, 0.6 * L)) : G;
    return { b, from3, to3, S, G, L, n, C, onCitizen };
  });
  const near = placed.map((p) => placed.filter((q) => len(sub(p.C, q.C)) < T).length);

  let drawn = 0;
  for (const [i, { b, from3, to3, S, G, L, n, C, onCitizen }] of placed.entries()) {
    const tint = tintOf(b);
    // In front of both bodies by most of a citizen's height.
    s.depth = Math.max(along(from3), along(to3)) + 0.8 * T * LENGTH;
    const rnd = rng((b.seed * 7919 + tick * 31 + b.target) >>> 0);
    const flip = b.seed % 2 ? 1 : -1;
    const lit = (c: THREE.Color, k: number): THREE.Color => c.clone().multiplyScalar(k * fade);
    // The leading end eases in, quick off the mark and slowing as it lands.
    const head = 1 - (1 - travel) ** 2;

    if (b.arc) {
      // A jagged line that runs from the source to the target, and a shorter fork once it lands.
      const bolt = (a: P, z: P, jag: number, steps: number): P[] => {
        const pts: P[] = [];
        const dz = sub(z, a);
        const pz = perp([dz[0] / (len(dz) || 1), dz[1] / (len(dz) || 1)]);
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          const off = k === 0 || k === steps ? 0 : (rnd() - 0.5) * 2 * jag * Math.sin(t * Math.PI);
          pts.push(add(add(a, dz, t), pz, off));
        }
        return pts;
      };
      const all = bolt(S, G, 0.14 * T, 10);
      const main = all.slice(0, Math.max(2, Math.ceil(head * 10) + 1));
      s.band(
        main,
        () => 0.09 * T,
        () => lit(tint, 1),
      );
      s.band(
        main,
        () => 0.022 * T,
        () => lit(BLOW.core, 1),
      );
      const mid = all[5] as P;
      const fork = bolt(mid, add(mid, turn(n, flip * 0.7), L * 0.3), 0.08 * T, 4);
      if (after >= 0)
        s.band(
          fork,
          () => 0.05 * T,
          (t) => lit(tint, 1 - t),
        );
    } else if (b.shot) {
      // The arrow flies along a shallow arch with its trail behind it; once it lands, the trail
      // draws in toward the target.
      const end = add(G, n, -0.06 * T);
      const path = (t: number): P =>
        add(add(S, sub(end, S), t), [0, 1], Math.sin(t * Math.PI) * L * 0.06);
      const tip = head;
      const tail = after < 0 ? Math.max(0, tip - 0.45) : 0.55 + 0.4 * after;
      const pts: P[] = [];
      for (let k = 0; k <= 16; k++) pts.push(path(tail + (tip - tail) * (k / 16)));
      if (tip > tail + 0.01) {
        s.band(
          pts,
          (t) => 0.07 * T * (0.3 + 0.7 * t),
          (t) => lit(tint, t * t),
        );
        s.band(
          pts,
          () => 0.016 * T,
          (t) => lit(BLOW.core, t ** 3),
        );
      }
      if (after < 0) {
        const at = path(tip);
        const back = path(Math.max(0, tip - 0.05));
        const dir = sub(at, back);
        const dl = len(dir) || 1;
        const a = [dir[0] / dl, dir[1] / dl] as P;
        s.band(
          [add(at, a, -0.26 * T), at],
          (t) => 0.035 * T * Math.sin(Math.PI * (0.15 + 0.7 * t)),
          () => lit(BLOW.core, 1.2),
        );
      }
    } else if (b.citizen) {
      // The crescent round the striker's chest, sweeping to just past the target. Its leading end
      // is the fat one; once it lands its tail draws in after it.
      const R = Math.max(0.35 * T, Math.min(L * 0.95, 0.78 * T));
      const a1 = Math.atan2(n[1], n[0]) + flip * 0.3;
      const a0 = a1 - flip * 2.1;
      const tail = after < 0 ? Math.max(0, head - 0.7) : 0.3 + 0.4 * after;
      if (head > tail + 0.01) {
        const pts: P[] = [];
        for (let k = 0; k <= 24; k++) {
          const t = tail + (head - tail) * (k / 24);
          const ang = a0 + (a1 - a0) * t;
          const r = R * (0.82 + 0.18 * t);
          pts.push(add(S, [Math.cos(ang) * r, Math.sin(ang) * r]));
        }
        // Widest a little behind the leading end, tapering to a point at both ends.
        const w = (u: number): number => 0.14 * T * Math.sin(Math.PI * (1 - u) ** 0.365);
        s.band(
          pts,
          (u) => w(u) * 1.9,
          (u) => lit(tint, 0.25 + 0.75 * u ** 1.2),
        );
        s.band(
          pts,
          (u) => w(u) * 0.22,
          (u) => lit(BLOW.core, 0.6 * u ** 2),
        );
      }
    } else if (b.bite) {
      // Two jaws on the striker's side of the citizen, snapping shut as the blow lands.
      const q = perp(n);
      const J = add(C, n, -0.08 * T);
      const gap = (0.28 - 0.24 * head) * T;
      for (const side of [1, -1]) {
        const jaw = (t: number): P =>
          add(add(J, n, (t - 0.5) * 0.5 * T), q, side * (gap + 0.09 * T * Math.sin(t * Math.PI)));
        const pts: P[] = [];
        for (let k = 0; k <= 8; k++) pts.push(jaw(k / 8));
        s.band(
          pts,
          (t) => 0.05 * T * Math.sin(Math.PI * t) ** 0.5,
          () => lit(tint, 1),
        );
        s.band(
          pts,
          (t) => 0.012 * T * Math.sin(Math.PI * t),
          (t) => lit(BLOW.core, 0.35 * Math.sin(Math.PI * t)),
        );
        // The fangs, pointing across the bite.
        for (const t of [0.25, 0.5, 0.75]) {
          const root = jaw(t);
          const tip = add(root, q, -side * (t === 0.5 ? 0.12 : 0.09) * T);
          s.tri(
            s.lift(add(root, n, 0.03 * T)),
            s.lift(add(root, n, -0.03 * T)),
            s.lift(tip),
            lit(tint, 1),
            lit(tint, 1),
            lit(tint, 0.6),
          );
        }
      }
    } else {
      // Three claw slashes across the citizen's near side, raked through as the blow lands.
      const m = turn(n, flip * 1.05);
      const q = perp(m);
      const tail = after < 0 ? 0 : 0.6 * after;
      for (const k of [-1, 0, 1]) {
        const o = add(C, q, k * 0.09 * T);
        const pts: P[] = [];
        for (let j = 0; j <= 8; j++) {
          const t = tail + (head - tail) * (j / 8);
          pts.push(add(add(o, m, (t - 0.5) * 0.6 * T), q, Math.sin(t * Math.PI) * 0.05 * T));
        }
        if (head <= tail + 0.01) continue;
        s.band(
          pts,
          (t) => 0.06 * T * Math.sin(Math.PI * (0.15 + 0.85 * t)),
          () => lit(tint, 1),
        );
        s.band(
          pts,
          (t) => 0.014 * T * Math.sin(Math.PI * (0.15 + 0.85 * t)),
          () => lit(BLOW.core, 0.8),
        );
      }
    }
    drawn++;
    if (after < 0) continue;

    // The burst, once the blow lands: longer toward where the blow travels. A kill's spikes fly
    // apart over the tick; a hit's stay on the body and grow a little.
    const pop = 1 - (1 - END) * after;
    const share = 1 / (near[i] ?? 1);
    const burst = burstOf(b);
    const big = b.kill ? 1.7 : b.crit ? 1.35 : 1;
    const spikes = b.kill ? 12 : b.crit ? 10 : 8;
    const heading = Math.atan2(n[1], n[0]);
    const inner = (b.kill ? 0.02 + 0.58 * after : 0.02) * T;
    for (let k = 0; k < spikes; k++) {
      const ang = (k / spikes) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
      const ahead = Math.max(0, Math.cos(ang - heading));
      const l =
        T *
        (0.12 + 0.12 * rnd()) *
        (1 + 1.1 * ahead) *
        big *
        (b.kill ? 1 : 1 + 0.45 * after) *
        (onCitizen ? 0.75 : 1);
      const u: P = [Math.cos(ang), Math.sin(ang)];
      const base = (b.kill ? 0.035 : 0.03) * T;
      const root = add(C, u, inner);
      // Spikes that overlap others add up too, though less than the halo: by the square root.
      const c = burst.clone().multiplyScalar(pop * Math.sqrt(share));
      s.tri(
        s.lift(add(root, perp(u), base)),
        s.lift(add(root, perp(u), -base)),
        s.lift(add(root, u, l)),
        c,
        c,
        BLACK,
      );
    }
    // The halo: smaller on a citizen, so it doesn't cover the head.
    s.disc(
      C,
      (onCitizen ? 0.18 : 0.32) * T * big,
      burst.clone().multiplyScalar((onCitizen ? 0.2 : 0.3) * pop * share),
    );
    const core = onCitizen ? 0.03 : b.kill ? 0.08 : b.crit ? 0.065 : 0.05;
    s.disc(C, core * T, BLOW.core.clone().multiplyScalar(pop));
    // The pool of the blow's colour on the ground under the target.
    s.ring(
      Strokes.onGround(b.to[0], b.to[1], ground),
      0.8 * T * big,
      0,
      burst,
      burst.clone().multiplyScalar(0.3 * pop * share),
    );
    lights.push({
      at: to3
        .clone()
        .lerp(from3, 0.3)
        .setY(Math.max(from3.y, to3.y) + 0.15 * T),
      colour: burst,
      strength: (b.kill ? 2 : b.crit ? 1.4 : 1) * pop * share,
    });
  }

  // The kills: a ring round the body, drawn with the blows so it lies over the pack. It holds at
  // full strength from when the blow lands to the end of the kill's tick, then widens and fades.
  let rings = 0;
  for (const k of kills) {
    if (k.age < 0 || (k.age === 0 && after < 0)) continue;
    const p = k.age === 0 ? 0 : (k.age - 1 + f) / (KILL_TICKS - 1);
    if (p >= 1) continue;
    const colour = k.citizen ? BLOW.downed : BLOW.killed;
    const z = ground(k.x, k.y);
    s.depth = along(at3(k.x, k.y, z + 0.5 * T)) + 0.8 * T * LENGTH;
    s.ring(
      s.onScreen(k.x, k.y, z + 0.04),
      T * (0.5 + 0.8 * p),
      0.09 * T * (1 - 0.4 * p),
      colour.clone().multiplyScalar((1 - p) ** 1.6),
    );
    if (k.age === 0) {
      s.ring(
        Strokes.onGround(k.x, k.y, ground),
        0.5 * T,
        0,
        colour,
        colour.clone().multiplyScalar(0.12 * (1 - after)),
      );
      lights.push({
        at: at3(k.x, k.y, z + 0.3 * T),
        colour,
        strength: 1.6 * (1 - after),
      });
    }
    rings++;
  }
  lights.sort((a, b) => b.strength - a.strength);
  return { mesh: s.mesh(), lights, drawn, rings };
}

/**
 * How far each struck body is pushed back along the blow at this point in the tick, in tiles east
 * and south: PUSH citizen heights as the blow lands, eased back to none by the end of the tick,
 * and none before it lands. A kill's body is already laid knocked back, so it takes none.
 */
export function pushesOf(
  blows: readonly Blow3[],
  tall: number,
  f: number,
): Map<number, readonly [number, number]> {
  const out = new Map<number, readonly [number, number]>();
  const { after } = phaseOf(f);
  if (after < 0) return out;
  const k = PUSH * tall * (1 - after) ** 2;
  if (k <= 0) return out;
  for (const b of blows) {
    if (b.kill || out.has(b.target)) continue;
    const dx = b.to[0] - b.from[0];
    const dy = b.to[1] - b.from[1];
    const l = Math.hypot(dx, dy);
    if (l < 1e-4) continue;
    out.set(b.target, [(dx / l) * k, (dy / l) * k]);
  }
  return out;
}
