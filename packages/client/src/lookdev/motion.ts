// Mockup hack for #530 (not for main): three motion clips of one citizen
// walking to a pocket and fighting its pack, on #523's mockup A settings
// (128 by 72 at 14.4 px a tile, citizens 40 px, line and one wash).
//
// The map and the city come from the expedition, drawn once with nobody out
// and nothing near the fight. The fight is laid over it from a timeline
// written in ticks, ten a second, following the timing charts in the
// direction comment on #530:
//
//   A  everything on the tick: one drawing a tick, held for six frames.
//   B  A's drawings and holds, but bodies, a thrown body and drops in the
//      air move on every frame.
//   C  today's poses eased on every frame, with the stride taken from the
//      distance covered, the coil held for the wind-up, contact held for six
//      frames, no paper fill and no scaling, and A's ink and kill drawings.
//
// In all three a figure with nothing to do is a held drawing (no breathing),
// and the city is held.

import { BLOW as BLOW_INK, CONTOUR, type Draw, FORM, HAIR, INK, PAPER } from "./draw.ts";
import { beastPose, drawHound, drawSwarm, type BeastPose, type Mite } from "./beasts.ts";
import { expeditionLanding, expeditionScene } from "./expeditions.ts";
import {
  BLOW,
  BLOW_CONTACT,
  detailFor,
  drawCitizen,
  hatTopOf,
  type Look,
  lookOf,
  type Pose,
  pose,
  swinging,
  walking,
} from "./figure.ts";
import { drawMarker, drawNumber } from "./fx.ts";
import { clamp, hash, lerp } from "./geom.ts";
import { MOTION, setMock } from "./mock.ts";
import type { Scene } from "./scenes.ts";
import { drawPlacedTags, type PlacedTag, TAG_LIFT, TAG_SIZE } from "./stage.ts";
import { measure } from "./surface.ts";
import { rampFoot } from "./topcity.ts";

export type MotionMode = "A" | "B" | "C" | "grid";

/** Px a map tile, and a citizen's height, as mockup A of #523 has them. */
const TP = 14.4;
const SIZE = 40;
const U3 = SIZE / 3;
const HOUND = 17;
const MITE = 20.9;

type P = [number, number];

/** Keyframes of a place in ticks: [tick, x tiles, y tiles] from the fight spot. */
type Track = [number, number, number][];

function along(track: Track, tau: number): P {
  const first = track[0] as [number, number, number];
  if (tau <= first[0]) return [first[1], first[2]];
  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1] as [number, number, number];
    const b = track[i] as [number, number, number];
    if (tau <= b[0]) {
      const u = b[0] === a[0] ? 1 : (tau - a[0]) / (b[0] - a[0]);
      return [lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
    }
  }
  const last = track[track.length - 1] as [number, number, number];
  return [last[1], last[2]];
}

// ---------------------------------------------------------------- the timeline, in ticks

/** The walker's place: 12 tiles from the ramp's foot to the fight, 2 tiles to the drop, 6 back. */
const WALKER: Track = [
  [0, -12, 0],
  [16, -12, 0],
  [64, 0, 0],
  [106, 0, 0],
  [118, 3, -0.1],
  [120, 3, -0.1],
  [144, -3, -0.1],
];
const WALKS: [number, number, number][] = [
  // from, to (exclusive), face
  [16, 64, 1],
  [106, 118, 1],
  [120, 144, -1],
];

interface Blow {
  contact: number;
  back: boolean;
  /** Ticks the contact drawing is held: 2 for a kill bigger than fodder. */
  stop: number;
  value: number;
  /** What it strikes: a hound by index, or the mites killed. */
  hound?: number;
  mites?: number[];
  knock?: boolean;
  kill?: boolean;
}
const BLOWS: Blow[] = [
  { contact: 72, back: false, stop: 1, value: 61, hound: 0 },
  { contact: 77, back: true, stop: 1, value: 58, mites: [0, 1, 2] },
  { contact: 86, back: false, stop: 1, value: 64, hound: 0 },
  { contact: 91, back: true, stop: 1, value: 70, hound: 0, knock: true },
  { contact: 96, back: false, stop: 1, value: 63, hound: 0 },
  { contact: 101, back: true, stop: 2, value: 66, hound: 0, kill: true },
];
/** The hound's blow on the walker: coil 79 and 80, contact 81. */
const BITE = 81;
const HOUND_DIES = 101;
const PLANT = 106;
/** The walker stoops for the drop on 118 and has it on 119. The pack loses it on 120. */
const PICKED = 119;

/** Pack 1: hounds at rest, then where they fight. */
const POST: P = [6.6, -0.5];
const HOUNDS: { rest: P; fight: P; sentinel: boolean; build: number; alert: number; awake: number; down: number }[] = [
  // the one fought, nearest
  { rest: [POST[0] - 1.9, POST[1] + 0.6], fight: [4.2, -0.15], sentinel: false, build: 0, alert: 67, awake: 68, down: 999 },
  { rest: [POST[0] + 1.9, POST[1] + 0.4], fight: [4.7, -2.6], sentinel: false, build: 1, alert: 68, awake: 69, down: 140 },
  { rest: [POST[0] + 0.1, POST[1] - 1.1], fight: [8.0, -1.1], sentinel: true, build: 2, alert: -1, awake: 66, down: 152 },
];
const H1_TRACK: Track = [
  [68, POST[0] - 1.9, POST[1] + 0.6],
  [70, 4.2, -0.15],
  [91, 4.2, -0.15],
  [92, 5.2, -0.15],
  [93, 5.2, -0.15],
  [95, 4.2, -0.15],
];
const H2_TRACK: Track = [
  [69, POST[0] + 1.9, POST[1] + 0.4],
  [71, 4.7, -2.6],
  [80, 4.7, -2.6],
  [81, 3.3, -1.8],
  [82, 4.0, -2.2],
  [83, 4.7, -2.6],
];
const H3_TRACK: Track = [
  [66, POST[0] + 0.1, POST[1] - 1.1],
  [70, 8.0, -1.1],
];
const HEAP: P = [POST[0] + 0.3, POST[1] + 2.6];
const MITES: { rest: P; fight: P; wake: number; down: number }[] = [
  { rest: [-0.35, -0.1], fight: [2.3, 1.3], wake: 67, down: 999 },
  { rest: [0.1, -0.2], fight: [3.0, 1.65], wake: 67, down: 999 },
  { rest: [-0.15, 0.2], fight: [2.15, 2.0], wake: 68, down: 999 },
  { rest: [0.4, 0.1], fight: [4.6, 1.5], wake: 68, down: 143 },
  { rest: [0.25, 0.35], fight: [5.6, 0.9], wake: 69, down: 143 },
  { rest: [-0.45, 0.3], fight: [4.3, 2.5], wake: 69, down: 146 },
  { rest: [0.6, -0.15], fight: [5.9, 2.1], wake: 70, down: 146 },
  { rest: [0.05, 0.45], fight: [6.8, 1.2], wake: 70, down: 149 },
];
/** The second pack, at rest the whole time; its sentinel turns its head twice. */
const PACK2: P = [12.5, 4.6];
const PACK2_HOUNDS: { at: P; sentinel: boolean; build: number }[] = [
  { at: [-1.1, 0.4], sentinel: false, build: 1 },
  { at: [1.0, 0.6], sentinel: false, build: 0 },
  { at: [0.0, -0.7], sentinel: true, build: 2 },
];
const turned =(k: number, spans: [number, number][]): boolean => spans.some(([a, b]) => k >= a && k < b);
/** The idle citizen, 8 tiles off: which of its three idle drawings, changed every 3 to 7 seconds. */
const IDLE_AT: P = [-4.2, 6.6];
const IDLE_CHANGES = [0, 43, 98, 151];

// ---------------------------------------------------------------- drawings

/** The four drawings of a walk, by tick in the stride (0 to 7): contact, down, passing, up. */
function walkDrawing(n: number, face: number, haul: number): { p: Pose; lift: number } {
  const beat = n % 4;
  // Legs: contact apart, passing together. The stride phase puts the near leg ahead on 0.
  const stride = [0.25, 0.375, 0.5, 0.625][beat] as number;
  const swing = Math.sin(stride * Math.PI * 2);
  const flip = n >= 4 ? 0.5 : 0;
  const p = pose({
    face,
    lean: 0.17,
    stride: (stride + flip) % 1,
    step: 1.29,
    crouch: beat === 0 ? 0.5 : beat === 1 ? 0.75 : 0,
    arm: -swing * 0.55 * (flip ? -1 : 1),
    arm2: swing * 0.55 * (flip ? -1 : 1),
    trail: beat === 0 ? 0.2 : beat === 1 ? 0.12 : beat === 2 ? 0.16 : 0.22,
    haul,
  });
  return { p, lift: beat === 3 ? 1 : 0 };
}

/** A blade's blow by beat: forehand from high behind, backhand from low across. */
function blowDrawing(beat: "coil" | "contact" | "follow" | "guard", back: boolean, face: number): Pose {
  if (!back) {
    if (beat === "coil") return { ...swinging(BLOW.coil - 1e-4, face), stretch: 1 };
    if (beat === "contact") return { ...swinging(BLOW_CONTACT, face), stretch: 1, tool: "none" };
    if (beat === "follow") return { ...swinging(BLOW_CONTACT + BLOW.follow - 1e-4, face), stretch: 1 };
  } else {
    if (beat === "coil")
      return pose({ face, lean: -0.3, coil: 0.45, crouch: 0.3, arm: 3.9, arm2: 0.4, grip: 1.1, trail: -0.2, nod: -0.1 });
    if (beat === "contact")
      return pose({ face, lean: 0.38, coil: -0.3, crouch: 0.2, arm: 1.75, arm2: -0.6, grip: -0.2, trail: 0.45, step: 0.9, stride: 0.25, tool: "none" });
    if (beat === "follow")
      return pose({ face, lean: 0.2, coil: -0.2, crouch: 0.1, arm: 2.85, arm2: -0.7, grip: -0.6, trail: -0.25, step: 0.9, stride: 0.25, nod: 0.1 });
  }
  return pose({ face, lean: 0.1, crouch: 0.18, arm: 0.75, arm2: -0.3, grip: 0.2, step: 0.5, stride: 0.25 });
}

const IDLE: Partial<Pose>[] = [
  { lean: 0.03, arm: 0.1, arm2: -0.12 },
  { lean: -0.02, arm: 0.45, arm2: 0.35, nod: 0.12, step: 0.35, stride: 0.25 },
  { lean: 0.06, arm: 0.05, arm2: -0.2, nod: -0.1 },
];
function idleDrawing(variant: number, face: number, haul = 0): Pose {
  const v = IDLE[variant % 3] as Partial<Pose>;
  // The third looks the other way.
  return pose({ ...v, face: variant % 3 === 2 ? -face : face, haul });
}

/** A hound's three states, and a hit. */
const restHound = (face: number): BeastPose => beastPose({ face, rest: 1, wake: 0 });
const alertHound = (face: number): BeastPose => beastPose({ face, rest: 1, head: 1, wake: 1 });

// ---------------------------------------------------------------- the scene

export function motionScene(mode: MotionMode): Scene {
  setMock("A");
  const L = expeditionLanding();
  const foot: P = [L.city.x + rampFoot(1)[0] / 1.5, L.city.y + rampFoot(1)[1] / 1.5];
  // The fight is 12 tiles east of the ramp's foot; tiles are 14.4 px, scene units 21.6.
  const Fx = L.ox + foot[0] * L.T + 12 * TP;
  const Fy = L.oy + foot[1] * L.T + 0.4 * TP;
  const X = (x: number): number => Fx + x * TP;
  const Y = (y: number): number => Fy + y * TP;
  const bare = { x: (X(5) - L.ox) / L.T, y: (Y(2) - L.oy) / L.T, r: (14 * TP) / L.T };
  const bg = expeditionScene(bare);
  const walker = lookOf(11);
  const idler = lookOf(5);

  return {
    duration: 20,
    draw(d: Draw, t: number) {
      MOTION.cityT = 14;
      bg.draw(d, 14);
      MOTION.cityT = null;
      if (mode === "grid") {
        d.dot(X(0), Y(0), 3, 0xe0142d);
        d.dot(X(-12), Y(0), 3, 0xe0142d);
        d.dot(X(POST[0]), Y(POST[1]), 3, 0xe0142d);
        d.dot(X(PACK2[0]), Y(PACK2[1]), 3, 0xe0142d);
        d.dot(X(IDLE_AT[0]), Y(IDLE_AT[1]), 3, 0xe0142d);
        d.text(`F ${X(0).toFixed(0)},${Y(0).toFixed(0)}`, X(0), Y(0) + 30, { size: 16, rgb: 0xe0142d });
        return;
      }
      drawFight(d, mode, t, X, Y, walker, idler);
    },
  };
}

/** Time for the bodies: the tick for A, every frame for B and C. */
function drawFight(
  d: Draw,
  mode: "A" | "B" | "C",
  t: number,
  X: (x: number) => number,
  Y: (y: number) => number,
  walker: Look,
  idler: Look,
): void {
  const tau = t * 10;
  const k = Math.floor(tau + 1e-6);
  /** Where bodies are: on the tick for A, on every frame for B and C. */
  const place = mode === "A" ? k : tau;
  const strength = d.strength;
  const detail = detailFor(SIZE);

  // ---- On the ground: drops landed, blots, pools, the skid and the kill's strokes on the ground.
  const groundBlots: { x: number; y: number; r: number; seed: number }[] = [];
  const airDrops: { x: number; y: number; r: number; streak?: P; seed: number }[] = [];
  // C has only today's forehand, so its strokes are all forehand.
  const backOf = (b: Blow): boolean => (mode === "C" ? false : b.back);
  const blowDir = (b: Blow): P => (backOf(b) ? [0.85, -0.5] : [0.8, 0.6]);
  for (const b of BLOWS) {
    if (k < b.contact) continue;
    const targets: { x: number; y: number; fodder: boolean; seed: number }[] = [];
    if (b.hound !== undefined) {
      const at = along(H1_TRACK, b.contact);
      targets.push({ x: at[0], y: at[1], fodder: false, seed: b.contact });
    }
    for (const m of b.mites ?? []) {
      const mt = MITES[m] as (typeof MITES)[number];
      targets.push({ x: mt.fight[0], y: mt.fight[1], fodder: true, seed: b.contact * 7 + m });
    }
    for (const tg of targets) {
      const n = tg.fodder ? 5 : 5 + Math.floor(hash(tg.seed, 1) * 5);
      const [bx] = blowDir(b);
      for (let i = 0; i < n; i++) {
        // A 60 degree fan beyond the body, along the blow.
        const a = (hash(tg.seed, i + 10) - 0.5) * (Math.PI / 3);
        const far = 0.7 + hash(tg.seed, i + 30) * 1.1;
        const gx = tg.x + Math.cos(a) * far * Math.sign(bx);
        const gy = tg.y + Math.sin(a) * far * 0.55;
        const r = 1.3 + hash(tg.seed, i + 50) * 1.6;
        if (k === b.contact) {
          // In the air: B moves them on every frame from the body to where they land.
          const u = mode === "B" ? clamp(tau - b.contact) : 0.45;
          const hx = lerp(tg.x, gx, u);
          const hy = lerp(tg.y, gy, u);
          const height = (tg.fodder ? 0.5 : 0.9) * Math.sin(Math.PI * Math.max(0.35, u)) + 0.2;
          airDrops.push({
            x: X(hx),
            y: Y(hy) - height * TP,
            r,
            seed: tg.seed + i,
            ...(tg.fodder ? { streak: [X(tg.x), Y(tg.y) - 0.3 * TP] as P } : {}),
          });
        } else groundBlots.push({ x: X(gx), y: Y(gy), r, seed: tg.seed + i });
      }
      // A fodder kill leaves a small blot where the body was.
      if (tg.fodder && k > b.contact) groundBlots.push({ x: X(tg.x), y: Y(tg.y), r: 3.4, seed: tg.seed + 99 });
    }
  }
  // The hound's kill: its pool from the fifth drawing.
  const H1dead = along(H1_TRACK, HOUND_DIES);
  if (k >= HOUND_DIES + 4) groundBlots.push({ x: X(H1dead[0]), y: Y(H1dead[1]) + 1, r: 8.5, seed: 4242 });
  for (const g of groundBlots) blotAt(d, g.x, g.y, g.r, g.seed, INK, 1);

  // The skid after the knock: two drawings.
  const knock = BLOWS.find((b) => b.knock) as Blow;
  if (k === knock.contact + 1 || k === knock.contact + 2) {
    const a = along(H1_TRACK, knock.contact);
    const b = along(H1_TRACK, knock.contact + 1);
    d.line(X(a[0]) - 2, Y(a[1]) + 2, X(b[0]) - 6, Y(b[1]) + 2, FORM, 501 + k);
    for (let i = 0; i < 2; i++) {
      const px = X(b[0]) - 10 - i * 7;
      const py = Y(b[1]) - 3 - i * 2 - (k - knock.contact) * 2;
      d.curve([px - 2, py + 1, px, py - 2, px + 2.5, py], FORM, 520 + i + k);
    }
  }
  // The kill's contour as separate strokes: sagging (103), then on the ground (104).
  if (k === HOUND_DIES + 2 || k === HOUND_DIES + 3) {
    const onGround = k === HOUND_DIES + 3;
    const cx = X(H1dead[0]);
    const cy = Y(H1dead[1]);
    // The contour resampled densely, cut into 7 strokes with a gap between each.
    const raw = houndOutline();
    const m = raw.length / 2;
    const dense: P[] = [];
    for (let q = 0; q < m; q++) {
      const a: P = [raw[q * 2] as number, raw[q * 2 + 1] as number];
      const b: P = [raw[((q + 1) % m) * 2] as number, raw[((q + 1) % m) * 2 + 1] as number];
      for (let s = 0; s < 3; s++) dense.push([lerp(a[0], b[0], s / 3), lerp(a[1], b[1], s / 3)]);
    }
    const pieces = 7;
    const per = Math.floor(dense.length / pieces);
    const scale = HOUND * 1.55;
    for (let i = 0; i < pieces; i++) {
      const seg = dense.slice(i * per + 1, (i + 1) * per);
      let mx = 0;
      let my = 0;
      for (const [x, y] of seg) {
        mx += x;
        my += y;
      }
      mx /= seg.length;
      my /= seg.length;
      const turn = (hash(i, 5) - 0.5) * 0.9;
      const sag = 4 + i * 0.9 + hash(i, 7) * 4;
      const drift = 3 + hash(i, 9) * 6;
      const pts: number[] = [];
      for (const [x, y] of seg) {
        const lx = (x - mx) * Math.cos(turn) - (y - my) * Math.sin(turn);
        const ly = (x - mx) * Math.sin(turn) + (y - my) * Math.cos(turn);
        if (onGround) {
          // Lying flat along the ground, spread wider along the blow.
          pts.push(cx - (mx * 1.3 + (x - mx)) * scale + drift * 2.2, cy - 1 - Math.abs(ly) * scale * 0.15 + hash(i, 3) * 2);
        } else pts.push(cx - (mx + lx) * scale + drift, cy + (my + ly) * scale + sag);
      }
      d.curve(pts, CONTOUR, 600 + i * 13 + k);
    }
  }

  // ---- Strokes of blows, under the bodies.
  const shoulder = (): P => {
    const w = along(WALKER, place);
    return [X(w[0]) + 4, Y(w[1]) - SIZE * 0.55];
  };
  for (const b of BLOWS) {
    const age = k - b.contact;
    if (age < 0 || age > 1) continue;
    // A kill holds contact for two ticks: the stroke is whole for both, then breaks.
    const whole = age < (b.stop === 2 ? 2 : 1);
    const brk = b.stop === 2 ? age === 2 : age === 1;
    const [sx, sy] = shoulder();
    if (whole) drawStroke(d, sx, sy, backOf(b), walker.cloak, b.contact);
    else if (brk) strokeDrops(d, sx, sy, backOf(b), walker.cloak, b.contact);
  }
  for (const b of BLOWS.filter((q) => q.stop === 2)) {
    if (k === b.contact + 2) {
      const [sx, sy] = shoulder();
      strokeDrops(d, sx, sy, backOf(b), walker.cloak, b.contact);
    }
  }

  // ---- What stands, sorted by its feet.
  const items: { y: number; draw: () => void }[] = [];

  // The walker.
  {
    const w = along(WALKER, place);
    const x = X(w[0]);
    const y = Y(w[1]);
    const { p, lift, acting } = walkerPose(mode, t, k, tau);
    items.push({
      y,
      draw: () => {
        d.seedShift = acting && mode !== "C" ? k * 977 : 0;
        drawCitizen(d, walker, p, x, y - lift, SIZE, detail);
        d.seedShift = 0;
      },
    });
  }
  // The idle citizen: one of three held drawings.
  {
    let v = 0;
    for (let i = 0; i < IDLE_CHANGES.length; i++) if (k >= (IDLE_CHANGES[i] as number)) v = i;
    const x = X(IDLE_AT[0]);
    const y = Y(IDLE_AT[1]);
    items.push({ y, draw: () => drawCitizen(d, idler, idleDrawing(v, 1), x, y, SIZE, detail) });
  }
  // Pack 1's hounds.
  HOUNDS.forEach((h, i) => {
    if (i === 0 && k >= HOUND_DIES + 2) return;
    const track = i === 0 ? H1_TRACK : i === 1 ? H2_TRACK : H3_TRACK;
    const state = k < h.awake ? (h.sentinel || (h.alert >= 0 && k >= h.alert) ? "alert" : "rest") : k >= h.down ? (h.sentinel ? "alert" : "rest") : "awake";
    const pos = state === "awake" || k >= h.awake ? along(track, place) : h.rest;
    const face = state === "awake" || k >= h.awake ? -1 : turned(k, [[30, 44]]) && h.sentinel ? 1 : -1;
    let p: BeastPose;
    if (state === "rest") p = restHound(face);
    else if (state === "alert") p = alertHound(face);
    else {
      // Awake: walking while it moves, else its stance; hit, recoiled, coiled or lunging.
      const moving = i === 0 ? (k >= 68 && k < 70) || (k >= 93 && k < 95) : i === 1 ? k >= 69 && k < 71 : k >= 66 && k < 70;
      const strideAt = mode === "C" ? (tau * 0.3 + i * 0.37) % 1 : (k * 0.25 + i * 0.25) % 1;
      p = beastPose({ face, wake: 2, speed: moving ? 1 : 0, stride: moving ? strideAt : 0 });
      if (i === 0) {
        const hit = BLOWS.find((b) => b.hound === 0 && k >= b.contact && k < b.contact + (b.stop === 2 ? 2 : 3));
        if (hit) {
          const age = k - hit.contact;
          const reel = mode === "C" ? clamp(1 - (tau - hit.contact - (hit.stop - 1)) / 2.5) : age < hit.stop ? 1 : age === hit.stop ? 0.5 : 0;
          p = { ...p, speed: 0, hurt: hit.kill || age < hit.stop ? 1 : reel };
        }
      }
      if (i === 1) {
        if (k === BITE - 2 || k === BITE - 1) p = { ...p, coil: mode === "C" ? clamp((tau - (BITE - 2)) / 0.6) * 0.9 : 0.9 };
        if (k === BITE) p = { ...p, lunge: 0.9 };
        if (k === BITE + 1) p = { ...p, lunge: mode === "C" ? 0.9 * (1 - clamp(tau - (BITE + 1))) : 0.35 };
      }
    }
    const x = X(pos[0]);
    const y = Y(pos[1]);
    const acting = state === "awake";
    items.push({
      y,
      draw: () => {
        d.seedShift = acting && mode !== "C" ? k * 977 + i * 31 : 0;
        drawHound(d, x, y, HOUND * (h.sentinel ? 1.15 : 1), p, h.build, i * 11 + 3);
        d.seedShift = 0;
      },
    });
  });
  // Pack 1's swarm: a heap at rest; bodies leave it two a tick; three die at the second blow.
  {
    const rest: Mite[] = [];
    const up: Mite[] = [];
    MITES.forEach((m, j) => {
      const killedAt = BLOWS.find((b) => b.mites?.includes(j))?.contact ?? 999;
      if (k >= killedAt) return;
      const awake = k >= m.wake && k < m.down;
      let at: P;
      if (k < m.wake) at = [HEAP[0] + m.rest[0], HEAP[1] + m.rest[1]];
      else if (k >= m.down) at = along([[m.wake, HEAP[0] + m.rest[0], HEAP[1] + m.rest[1]], [m.wake + 6, m.fight[0], m.fight[1]]], m.down);
      else {
        at = along([[m.wake, HEAP[0] + m.rest[0], HEAP[1] + m.rest[1]], [m.wake + 6, m.fight[0], m.fight[1]]], place);
        // Milling where it stands: a new place each tick, or eased on every frame in C.
        if (place > m.wake + 6) {
          const ph = place * 0.9 + j;
          at = [at[0] + Math.sin(ph * 1.7) * 0.12, at[1] + Math.cos(ph * 1.3) * 0.08];
        }
      }
      const mite: Mite = {
        x: X(at[0]),
        y: Y(at[1]),
        face: awake ? (at[0] > along(WALKER, place)[0] ? -1 : 1) : j % 2 ? 1 : -1,
        phase: awake ? (mode === "C" ? tau * 0.6 + j * 0.37 : k * 0.5 + j * 0.37) : j * 0.37,
        stretch: 1,
        flash: false,
        seed: 300 + j,
        build: j % 3,
        wake: awake ? 2 : 0,
        leader: false,
      };
      (awake ? up : rest).push(mite);
    });
    if (rest.length > 0) {
      const y = Math.max(...rest.map((m) => m.y));
      items.push({ y, draw: () => drawSwarm(d, rest, rest.length, MITE) });
    }
    if (up.length > 0) {
      const y = up.reduce((s, m) => s + m.y, 0) / up.length;
      items.push({
        y,
        draw: () => {
          d.seedShift = mode !== "C" ? k * 977 + 77 : 0;
          drawSwarm(d, up, up.length, MITE);
          d.seedShift = 0;
        },
      });
    }
  }
  // Pack 2, at rest.
  PACK2_HOUNDS.forEach((h, i) => {
    const x = X(PACK2[0] + h.at[0]);
    const y = Y(PACK2[1] + h.at[1]);
    const face = h.sentinel && turned(k, [[48, 62], [150, 163]]) ? 1 : -1;
    items.push({
      y,
      draw: () => drawHound(d, x, y, HOUND * (h.sentinel ? 1.15 : 1), h.sentinel ? alertHound(face) : restHound(face), h.build, 900 + i * 11),
    });
  });
  // The magic drop: planted at a lean with dust, then upright, then taken.
  if (k >= PLANT && k < PICKED) {
    const x = X(H1dead[0]) - 8;
    const y = Y(H1dead[1]);
    items.push({
      y,
      draw: () => {
        d.push();
        d.move(x, y);
        if (k === PLANT) d.turn(0.38);
        drawMarker(d, 0, 0, 1, 28, 1, 0, 4711);
        d.pop();
        if (k === PLANT)
          for (let i = 0; i < 2; i++) d.curve([x - 9 + i * 14, y - 1, x - 7 + i * 14, y - 4, x - 4 + i * 14, y - 2], FORM, 4720 + i);
      },
    });
  }
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();
  d.strength = strength;

  // ---- In the air: the hit marks over what was struck, and drops in flight.
  const hitMarks: { x: number; y: number; w: number; h: number; dir: P; seed: number }[] = [];
  for (const b of BLOWS) {
    const age = k - b.contact;
    if (age < 0 || age > 1 || b.mites) continue;
    const at = along(H1_TRACK, mode === "A" ? k : place);
    hitMarks.push({ x: X(at[0]), y: Y(at[1]) - HOUND * 0.55, w: HOUND * 1.3, h: HOUND * 0.8, dir: blowDir(b), seed: b.contact });
  }
  if (k === BITE || k === BITE + 1) {
    const w = along(WALKER, place);
    hitMarks.push({ x: X(w[0]), y: Y(w[1]) - SIZE * 0.5, w: SIZE * 0.45, h: SIZE * 0.5, dir: [-0.85, 0.45], seed: BITE });
  }
  for (const h of hitMarks) drawHatch(d, h.x, h.y, h.w, h.h, h.dir, h.seed);
  for (const a of airDrops) {
    if (a.streak) {
      const ink = d.ink;
      d.line(lerp(a.streak[0], a.x, 0.35), lerp(a.streak[1], a.y, 0.35), a.x, a.y, HAIR, a.seed + 3);
      d.ink = ink;
    }
    blotAt(d, a.x, a.y, a.r * 0.9, a.seed, INK, 1);
  }

  // ---- Numbers: set on the contact tick, up 4 px a tick for three ticks, lifted whole at half a second.
  const nums: { at: number; x: number; y: number; value: number; size: number }[] = [];
  for (const b of BLOWS) {
    const tx = b.hound !== undefined ? along(H1_TRACK, b.contact) : (MITES[1] as (typeof MITES)[number]).fight;
    nums.push({ at: b.contact, x: X(tx[0]) + 4, y: Y(tx[1]) - 34, value: b.value, size: b.kill ? 24 : 20 });
  }
  const wb = along(WALKER, BITE);
  nums.push({ at: BITE, x: X(wb[0]) - 30, y: Y(wb[1]) - 28, value: 23, size: 20 });
  for (const n of nums) {
    const age = k - n.at;
    if (age < 0 || age >= 5) continue;
    drawNumber(d, n.x, n.y - Math.min(3, age) * 4, n.value, n.size, false, 1);
  }

  // ---- Tags over both citizens, set whole.
  const tags: PlacedTag[] = [];
  const tagOf = (look: Look, x: number, y: number, key: number): void => {
    const hy = y - SIZE * hatTopOf(look);
    const w = measure("roman", TAG_SIZE, look.name);
    tags.push({ key, name: look.name, rgb: look.cloak, x, y: hy, cx: x, base: hy - TAG_LIFT, w, alpha: 1, ink: 1, size: TAG_SIZE, called: false, feet: null });
  };
  const w = along(WALKER, place);
  tagOf(walker, X(w[0]), Y(w[1]), 1);
  tagOf(idler, X(IDLE_AT[0]), Y(IDLE_AT[1]), 2);
  drawPlacedTags(d, tags);
}

/** The walker's drawing at a moment, and whether it is acting (redrawn on the tick). */
function walkerPose(mode: "A" | "B" | "C", t: number, k: number, tau: number): { p: Pose; lift: number; acting: boolean } {
  const hauling = k >= PICKED ? 0.55 : 0;
  // Walking.
  for (const [a, b, face] of WALKS) {
    if (k >= a && k < b) {
      if (mode === "C") {
        const w0 = along(WALKER, a);
        const w1 = along(WALKER, tau);
        const dist = Math.hypot(w1[0] - w0[0], w1[1] - w0[1]) * TP;
        // The stride from the distance covered: contact with the near leg ahead at the start.
        const p = walking(dist / U3 + 2.1 * 0.25, 1, face);
        return { p: { ...p, stretch: 1, haul: hauling }, lift: 0, acting: true };
      }
      const { p, lift } = walkDrawing((k - a) % 8, face, hauling);
      return { p, lift, acting: true };
    }
  }
  // Blows.
  for (const b of BLOWS) {
    const from = b.contact - 2;
    const to = b.contact + (b.stop === 2 ? 3 : 3);
    if (k < from || k >= to) continue;
    if (mode === "C") return { p: easedBlow(b, tau), lift: 0, acting: true };
    const age = k - b.contact;
    const beat = age < 0 ? "coil" : age < b.stop ? "contact" : b.stop === 1 && age === 1 ? "follow" : "guard";
    return { p: blowDrawing(beat, b.back, 1), lift: 0, acting: true };
  }
  // Bitten: hit, recoiled, guard.
  if (k === BITE || k === BITE + 1) {
    if (mode === "C") {
      const e = 1 - clamp((tau - BITE) / 3);
      return { p: pose({ face: 1, lean: -0.5 * e, coil: -0.6 * e, arm: 1.2 * e, arm2: -1.1 * e, nod: -0.3 * e, trail: -0.4 * e }), lift: 0, acting: true };
    }
    const e = k === BITE ? 1 : 0.5;
    return { p: pose({ face: 1, lean: -0.5 * e, coil: -0.6 * e, arm: 1.2 * e, arm2: -1.1 * e, nod: -0.3 * e, trail: -0.4 * e, crouch: 0.2 * e }), lift: 0, acting: true };
  }
  // Picking up the drop.
  if (k === PICKED - 1 || k === PICKED) {
    if (mode === "C") {
      const u = clamp((tau - (PICKED - 1)) / 2);
      const s = Math.sin(u * Math.PI);
      return { p: pose({ face: 1, crouch: 0.7 * s, lean: 0.5 * s, arm: 0.1 + 1.1 * s, arm2: -0.1, haul: u > 0.5 ? hauling : 0 }), lift: 0, acting: true };
    }
    const low = k === PICKED - 1;
    return { p: pose({ face: 1, crouch: low ? 0.7 : 0.3, lean: low ? 0.5 : 0.2, arm: low ? 1.25 : 0.6, arm2: -0.1, haul: hauling }), lift: 0, acting: true };
  }
  // Standing in the fight: guard, acting. Standing before and after: idle, held.
  if (k >= 66 && k < 106) {
    // C eases from the last pose into guard is not today's: today's swaps to standing.
    if (mode === "C") return { p: { ...swinging(BLOW_CONTACT + BLOW.follow + BLOW.recover, 1), stretch: 1 }, lift: 0, acting: true };
    return { p: blowDrawing("guard", false, 1), lift: 0, acting: true };
  }
  const face = k >= 144 ? -1 : 1;
  const variant = k >= 189 ? 1 : 0;
  void t;
  return { p: idleDrawing(variant, face, hauling), lift: 0, acting: false };
}

/** Today's blow eased on every frame, with the coil held for the wind-up and contact held 6 frames. */
function easedBlow(b: Blow, tau: number): Pose {
  // Seconds from the start of the wind-up (two ticks before contact).
  const u = (tau - (b.contact - 2)) / 10;
  const hold = 0.1 * b.stop;
  let at: number;
  if (u < 0.0667) at = (BLOW.coil * u) / 0.0667;
  else if (u < 0.15) at = BLOW.coil - 1e-4;
  else if (u < 0.2) at = BLOW.coil + (BLOW.strike * (u - 0.15)) / 0.05;
  else if (u < 0.2 + hold) at = BLOW_CONTACT;
  else {
    // Follow-through and recovery squeezed into what is left of the five ticks.
    const left = 0.5 - 0.2 - hold + (b.stop === 2 ? 0.1 : 0);
    at = BLOW_CONTACT + ((BLOW.follow + BLOW.recover) * (u - 0.2 - hold)) / left;
  }
  return { ...swinging(Math.min(at, BLOW_CONTACT + BLOW.follow + BLOW.recover), 1), stretch: 1 };
}

// ---------------------------------------------------------------- ink

/** A small blot of ink in frame pixels. */
function blotAt(d: Draw, x: number, y: number, r: number, seed: number, rgb: number, alpha: number): void {
  const pts: number[] = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + seed;
    const rr = r * (0.75 + hash(i, seed) * 0.5);
    pts.push(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.7);
  }
  d.fill(pts, rgb, alpha, true);
}

/** The arc of a blade's stroke round the shoulder, from its dry start to its wet end. */
function strokeArc(sx: number, sy: number, back: boolean): { x: number; y: number; a: number }[] {
  const r = 40;
  // Forehand: from high behind the head down through the front. Backhand: from low in front up.
  const a0 = back ? 1.25 : -1.95;
  const a1 = back ? -1.45 : 0.95;
  const out: { x: number; y: number; a: number }[] = [];
  const n = 22;
  for (let i = 0; i <= n; i++) {
    const a = lerp(a0, a1, i / n);
    out.push({ x: sx + Math.cos(a) * r, y: sy + Math.sin(a) * r * 0.9 + (back ? 12 : 6), a });
  }
  return out;
}

/** The stroke whole: tapering from its wet end to under 3 px, paper showing through its first third. */
function drawStroke(d: Draw, sx: number, sy: number, back: boolean, rgb: number, seed: number): void {
  const arc = strokeArc(sx, sy, back);
  const n = arc.length - 1;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    // Dry brush: gaps in the first third.
    if (u < 0.34 && hash(i, seed) < 0.45) continue;
    const p0 = arc[i] as { x: number; y: number; a: number };
    const p1 = arc[i + 1] as { x: number; y: number; a: number };
    const w0 = lerp(2.4, 9, u ** 1.3);
    const w1 = lerp(2.4, 9, ((i + 1) / n) ** 1.3);
    const n0: P = [Math.cos(p0.a), Math.sin(p0.a)];
    const n1: P = [Math.cos(p1.a), Math.sin(p1.a)];
    d.fill(
      [
        p0.x - (n0[0] * w0) / 2,
        p0.y - (n0[1] * w0) / 2,
        p1.x - (n1[0] * w1) / 2,
        p1.y - (n1[1] * w1) / 2,
        p1.x + (n1[0] * w1) / 2,
        p1.y + (n1[1] * w1) / 2,
        p0.x + (n0[0] * w0) / 2,
        p0.y + (n0[1] * w0) / 2,
      ],
      rgb,
      1,
    );
  }
  // The wet end's rounded tip.
  const end = arc[n] as { x: number; y: number };
  blotAt(d, end.x, end.y, 4.6, seed + 5, rgb, 1);
}

/** The stroke broken into four drops along where it was, thrown a little outward. */
function strokeDrops(d: Draw, sx: number, sy: number, back: boolean, rgb: number, seed: number): void {
  const arc = strokeArc(sx, sy, back);
  const n = arc.length - 1;
  for (let i = 0; i < 4; i++) {
    const p = arc[Math.round(n * (0.45 + i * 0.17))] as { x: number; y: number; a: number };
    const out = 5 + hash(i, seed) * 5;
    blotAt(d, p.x + Math.cos(p.a) * out, p.y + Math.sin(p.a) * out, 1.8 + i * 0.6, seed + i, rgb, 1);
  }
}

/** The hit: 3 to 5 red-brown strokes across the struck body along the blow, as wide as the body. */
function drawHatch(d: Draw, x: number, y: number, w: number, h: number, dir: P, seed: number): void {
  const n = 3 + Math.floor(hash(seed, 2) * 3);
  const len = Math.hypot(dir[0], dir[1]);
  const ux = dir[0] / len;
  const uy = dir[1] / len;
  const ink = d.ink;
  d.ink = BLOW_INK;
  for (let i = 0; i < n; i++) {
    const off = (i - (n - 1) / 2) * (h / n) * 1.1;
    const cx = x - uy * off;
    const cy = y + ux * off;
    const half = w * 0.5 * (0.8 + hash(seed, i) * 0.3);
    d.line(cx - ux * half, cy - uy * half, cx + ux * half, cy + uy * half, CONTOUR, seed * 13 + i);
  }
  d.ink = ink;
  void PAPER;
}

/** A hound's contour, in shoulder heights from its feet, facing right, for the kill's strokes. */
function houndOutline(): number[] {
  return [
    -0.9, -0.55, -0.6, -0.85, -0.1, -0.9, 0.35, -0.95, 0.55, -1.25, 0.8, -1.2, 0.95, -0.95, 0.75, -0.8,
    0.6, -0.55, 0.55, -0.05, 0.35, -0.05, 0.3, -0.45, -0.4, -0.45, -0.5, -0.05, -0.7, -0.05, -0.85, -0.4,
  ];
}
