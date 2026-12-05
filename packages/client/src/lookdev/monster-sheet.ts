// The monsters' model sheets (#551): the hound, the brute and the mite, the
// hound's three builds and its leader's ridge, and each den's elite with its
// crest. Feet at the origin, facing right, in sheet units (a unit is a pixel
// when the sheet is drawn at its full size). The hound stands 120 units at
// the shoulder, the brute 210 to the top of its mane, and a mite is 100 long.
//
// Every pose of a kind has the same shapes with the same point counts, a
// shade for each facing so that it stays on the lower right, and a flat
// shadow for each facing. The hound's tail, ears and mane and the leader's
// ridge are parts on anchors, as the citizen's hats are, so one drawing of
// each serves every pose; the three builds are three sets of those parts. The
// elite's crest is built on each pose's own back. The kill's cut points are
// anchors too. The hound's stand and stalk, the brute's stand and the mite
// are the drawings signed on #543, changed only where the 2 px test found a
// thin part; the rest were drawn for #551.

import type { Draw } from "./draw.ts";
import { INK, PAPER } from "./draw.ts";
import {
  type Anchor,
  assemble,
  type Body,
  checkKind,
  drawBodies,
  type Look,
  type Pose,
  type Shape,
  seedOf,
  shape,
} from "./model.ts";

// ---------------------------------------------------------------- helpers

type P = readonly [number, number];

const f1 = (v: number): string => (Math.round(v * 10) / 10).toString();
const pt = (x: number, y: number, sharp = false): string => `${f1(x)} ${f1(y)}${sharp ? "!" : ""}`;

/**
 * A leg as a closed path of eight points: the top's two corners (hidden under the body), the
 * front edge through the knee and the ankle, the paw's toe and sole, and the back edge up
 * through the knee. `w` is its width at the top, the knee and the ankle. The paw is centred on
 * `p`, `toe` long each way, turned by `turn` from lying flat and pointing forward.
 */
export function limb(
  t: P,
  k: P,
  a: P,
  p: P,
  w: readonly [number, number, number],
  toe: number,
  turn = 0,
  pawTall = 9,
): string {
  const dir = (from: P, to: P): P => {
    const l = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    return [(to[0] - from[0]) / l, (to[1] - from[1]) / l];
  };
  // Forward of a segment running down: its direction turned a quarter, so straight down is +x.
  const fwd = (d: P): P => [d[1], -d[0]];
  const avg = (u: P, v: P): P => {
    const x = u[0] + v[0];
    const y = u[1] + v[1];
    const l = Math.hypot(x, y) || 1;
    return [x / l, y / l];
  };
  const tk = fwd(dir(t, k));
  const ka = fwd(dir(k, a));
  const ap = fwd(dir(a, p));
  const kn = avg(tk, ka);
  const an = avg(ka, ap);
  const ux = Math.cos(turn);
  const uy = Math.sin(turn);
  const tipX = p[0] + ux * toe;
  const tipY = p[1] + uy * toe;
  return [
    pt(t[0] - tk[0] * (w[0] / 2), t[1] - tk[1] * (w[0] / 2), true),
    pt(t[0] + tk[0] * (w[0] / 2), t[1] + tk[1] * (w[0] / 2), true),
    pt(k[0] + kn[0] * (w[1] / 2), k[1] + kn[1] * (w[1] / 2)),
    pt(a[0] + an[0] * (w[2] / 2), a[1] + an[1] * (w[2] / 2)),
    pt(tipX + uy * pawTall, tipY - ux * pawTall),
    pt(tipX, tipY, true),
    pt(p[0] - ux * toe, p[1] - uy * toe, true),
    pt(k[0] - kn[0] * (w[1] / 2), k[1] - kn[1] * (w[1] / 2)),
  ].join(", ");
}

/** A flat shadow on the ground from `x0` to `x1` at the feet, falling (dx, dy), with no line. */
function shadowPath(x0: number, x1: number, dx: number, dy: number): string {
  return [pt(x0, -2), pt(x1, -3), pt(x1 + dx, dy - 2), pt(x0 + dx, dy)].join(", ");
}

/** A shade for one facing, a step darker than its body. */
const shadeShape = (name: string, slot: string, src: string, face: 1 | -1): Shape =>
  shape(name, "fill", slot, src, { face });

/**
 * A shade's points that lie on its body's edge, pushed `out` units past it. The body and the
 * shade are rounded through different neighbours, so a shade drawn exactly to the edge leaves a
 * sliver of the body showing under it. The contour is grown round the shade as round every fill,
 * so the outline follows the shade where it goes past.
 */
function hug(shadeSrc: string, bodySrc: string, out = 4, near = 3): string {
  const body = shape("", "fill", "", bodySrc).pts;
  const n = body.length / 2;
  const inBody = (x: number, y: number): boolean => {
    let hit = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = body[i * 2] as number;
      const yi = body[i * 2 + 1] as number;
      const xj = body[j * 2] as number;
      const yj = body[j * 2 + 1] as number;
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  const s = shape("", "fill", "", shadeSrc);
  const parts: string[] = [];
  for (let k = 0; k < s.pts.length; k += 2) {
    const x = s.pts[k] as number;
    const y = s.pts[k + 1] as number;
    let best = Infinity;
    let q: P = [x, y];
    let e: P = [1, 0];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ax = body[i * 2] as number;
      const ay = body[i * 2 + 1] as number;
      const dx = (body[j * 2] as number) - ax;
      const dy = (body[j * 2 + 1] as number) - ay;
      const l2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
      const d = Math.hypot(x - ax - t * dx, y - ay - t * dy);
      if (d < best) {
        best = d;
        q = [ax + t * dx, ay + t * dy];
        const l = Math.sqrt(l2);
        e = [dx / l, dy / l];
      }
    }
    let px = x;
    let py = y;
    if (best < near) {
      let nx = e[1];
      let ny = -e[0];
      if (inBody(q[0] + nx, q[1] + ny)) {
        nx = -nx;
        ny = -ny;
      }
      px = q[0] + nx * out;
      py = q[1] + ny * out;
    }
    parts.push(pt(px, py, s.corners[k / 2] === true));
  }
  return parts.join(", ");
}

/** An anchor at (x, y) turned by `turn`, drawn after `after`. */
const at = (x: number, y: number, turn: number, after: string, drawing?: string): Anchor =>
  drawing === undefined ? { x, y, turn, after } : { x, y, turn, after, drawing };

/** A part's drawings, each a set of shapes with no anchors of its own. */
const part = (shapes: Shape[]): Pose => ({ shapes, anchors: {} });

/** The colours of a monster's slots. Washes are greys under 20% saturation (docs/art.md, 3). */
export const MONSTER_PALETTE: Readonly<Record<string, number>> = {
  hide: 0x9a948a,
  hideShade: 0x77716a,
  paper: PAPER,
  ink: INK,
  /** The elite's one accent (docs/art.md, 6). */
  crest: 0x9c3b22,
  shadow: 0x4a4038,
};

// ---------------------------------------------------------------- the hound

/** Units from the ground to the hound's shoulder, and to the top of its ears standing. */
export const HOUND_SHOULDER = 120;
export const HOUND_TALL = 200;

export const HOUND_POSES = [
  "lying",
  "headUp",
  "stand",
  "walkContact",
  "walkDown",
  "walkPassing",
  "walkUp",
  "hit",
  "stalk",
  "lunge",
] as const;
export type HoundPose = (typeof HOUND_POSES)[number];

interface Leg {
  readonly t: P;
  readonly k: P;
  readonly a: P;
  readonly p: P;
  readonly turn?: number;
}

interface HoundFrame {
  readonly farFore: Leg;
  readonly farHind: Leg;
  readonly nearFore: Leg;
  readonly nearHind: Leg;
  /** Body and neck, 16 points. */
  readonly torso: string;
  /** The shade facing right (chest and belly) and facing left (haunch and belly), 8 points. */
  readonly shade: string;
  readonly shadeBack: string;
  /** Skull and muzzle, 8 points; the lower jaw, 4; the mouth's line, 4; the teeth, 5. */
  readonly head: string;
  readonly jaw: string;
  readonly mouth: string;
  readonly teeth: string;
  /** The eye's middle, and its height where it is shut or narrowed. */
  readonly eye: readonly [number, number, number?];
  /** Where the tail, the ears, the mane and the leader's ridge go, and their turn. */
  readonly tail: readonly [number, number, number];
  readonly ears: readonly [number, number, number];
  readonly neck: readonly [number, number, number];
  readonly back: readonly [number, number, number];
  /** The shadow's ends on the ground and how far it falls. */
  readonly shadow: readonly [number, number, number, number];
  /** The kill's cuts: a point on the back's contour and the way the cut runs across the body. */
  readonly cuts: readonly (readonly [number, number, number])[];
}

/**
 * What closes the gap between a pair of limbs for the ring (docs/art.md, 6): down the middle of
 * one limb through its joints and up the other's, so its edge stays inside the limbs, as far down
 * as the gap between them stays under `most` units. The ring lays paper over a bridge, so one
 * across a gap of 6 px or more, or standing in open ground, shows as a pale patch on any wash.
 * Below where the gap opens it goes no further, and where the limbs are apart from the top it is
 * a line between their tops, under the body. `wide` is the two limbs' width at each joint, so
 * the gap there is how far apart the joints are less that.
 */
function pairBridge(
  far: readonly P[],
  near: readonly P[],
  wide: readonly number[],
  most: number,
): string {
  const gap = (i: number): number =>
    Math.hypot((far[i] as P)[0] - (near[i] as P)[0], (far[i] as P)[1] - (near[i] as P)[1]) -
    (wide[i] as number);
  const a: P[] = [far[0] as P];
  const b: P[] = [near[0] as P];
  let open = gap(0) >= most;
  for (let i = 1; i < far.length; i++) {
    if (open) {
      a.push(a[i - 1] as P);
      b.push(b[i - 1] as P);
      continue;
    }
    const g0 = gap(i - 1);
    const g1 = gap(i);
    if (g1 < most) {
      a.push(far[i] as P);
      b.push(near[i] as P);
      continue;
    }
    // Stop where the gap reaches `most`, between this joint and the one above.
    const f = Math.max(0, (most - g0) / (g1 - g0));
    const on = (u: P, v: P): P => [u[0] + (v[0] - u[0]) * f, u[1] + (v[1] - u[1]) * f];
    a.push(on(far[i - 1] as P, far[i] as P));
    b.push(on(near[i - 1] as P, near[i] as P));
    open = true;
  }
  return [...a, ...b.reverse()].map((p) => pt(...p, true)).join(", ");
}

/**
 * The hound's bridge between a pair of legs: from their tops down to the paws where the paws
 * stand close together, else only at the tops, and nowhere past a gap of `most` units.
 */
function bridgeOf(far: Leg, near: Leg, w: readonly [number, number, number], most: number): string {
  // Where the legs stand apart there is no bridge: its edge would run across the gap as a red
  // bar at full size. It is left as a sliver at the legs' tops, under the body.
  const together =
    Math.abs(far.p[0] - near.p[0]) < 50 &&
    Math.abs(far.p[1] - near.p[1]) < 20 &&
    Math.abs(far.k[0] - near.k[0]) < 50;
  return pairBridge(
    [far.t, far.k, far.a, far.p],
    [near.t, near.k, near.a, near.p],
    [...w, PAW],
    together ? most : -Infinity,
  );
}

const FORE_W: readonly [number, number, number] = [22, 18, 16];
const HIND_W: readonly [number, number, number] = [26, 20, 16];
/** A paw's length, toe to heel. */
const PAW = 26;
/**
 * The widest gap the elite's bridge fills: 6 px at the 60 px it stands on a landing. A plain
 * hound and a leader stand under 33 px, where no pair of legs the bridge runs between is 6 px
 * apart.
 */
const ELITE_GAP = (6 / 60) * HOUND_TALL - 2;
const legOf = (l: Leg, w: readonly [number, number, number]): string =>
  limb(l.t, l.k, l.a, l.p, w, 13, l.turn ?? 0);

function houndPose(f: HoundFrame, most = Infinity): Pose {
  const shapes: Shape[] = [
    shape("shadow", "shadow", "shadow", shadowPath(...f.shadow), { face: 1 }),
    shape(
      "shadowBack",
      "shadow",
      "shadow",
      shadowPath(f.shadow[0], f.shadow[1], -f.shadow[2], f.shadow[3]),
      { face: -1 },
    ),
    shape("farFore", "spot", "ink", legOf(f.farFore, FORE_W)),
    shape("farHind", "spot", "ink", legOf(f.farHind, HIND_W)),
    shape("nearFore", "spot", "ink", legOf(f.nearFore, FORE_W)),
    shape("nearHind", "spot", "ink", legOf(f.nearHind, HIND_W)),
    shape("frontBridge", "bridge", "ink", bridgeOf(f.farFore, f.nearFore, FORE_W, most)),
    shape("hindBridge", "bridge", "ink", bridgeOf(f.farHind, f.nearHind, HIND_W, most)),
    shape("torso", "fill", "hide", f.torso),
    shadeShape("shade", "hideShade", hug(f.shade, f.torso), 1),
    shadeShape("shadeBack", "hideShade", hug(f.shadeBack, f.torso), -1),
    shape("head", "fill", "hide", f.head, { line: true }),
    shape("jaw", "fill", "hideShade", f.jaw),
    shape("mouth", "spot", "ink", f.mouth),
    shape("teeth", "fill", "paper", f.teeth),
    shape("eye", "eye", "eye", `c ${f.eye[0]} ${f.eye[1]} 8 8 ${f.eye[2] ?? 7}`),
  ];
  const anchors: Record<string, Anchor> = {
    tail: at(...f.tail, "farHind"),
    farEar: at(...f.ears, "farHind"),
    nearEar: at(...f.ears, "teeth"),
    mane: at(...f.neck, "shadeBack"),
    ridge: at(...f.back, "hindBridge"),
    // The crest is built on the torso's own points (crestOf), so it is placed as it is.
    crest: at(0, 0, 0, "torso"),
  };
  f.cuts.forEach(([x, y, turn], i) => {
    anchors[`cut${i + 1}`] = at(x, y, turn, "");
  });
  return { shapes, anchors };
}

const STAND: HoundFrame = {
  farFore: { t: [22, -82], k: [17, -44], a: [16, -14], p: [15, 0] },
  farHind: { t: [-30, -84], k: [-33, -49], a: [-16, -14], p: [-11, 0] },
  nearFore: { t: [50, -86], k: [51, -44], a: [54, -14], p: [61, 0] },
  nearHind: { t: [-64, -86], k: [-75, -49], a: [-62, -14], p: [-58, 0] },
  torso:
    "-88 -102, -72 -116, -30 -114, 10 -120, 32 -126, 50 -146, 64 -158, 84 -136, 68 -106, 60 -82, 42 -66, 10 -66, -30 -78, -54 -76, -84 -88, -92 -96",
  shade: "-60 -80, -30 -78, 10 -66, 42 -66, 60 -82, 66 -100, 40 -84, -30 -90",
  shadeBack: "-92 -96, -84 -88, -54 -76, -30 -78, 10 -66, 0 -76, -40 -90, -80 -100",
  head: "60 -160, 78 -176, 102 -168, 128 -156, 136 -148!, 112 -138, 86 -136, 70 -142",
  jaw: "96 -142, 126 -146!, 120 -138!, 92 -134",
  mouth: "100 -143!, 124 -146!, 124 -145!, 100 -142!",
  teeth: "104 -148!, 108 -148!, 112 -148!, 116 -148!, 120 -148!",
  eye: [96, -155],
  tail: [-86, -104, 0],
  ears: [74, -168, 0],
  neck: [50, -140, 0],
  back: [24, -122, -0.06],
  shadow: [-70, 72, 46, 18],
  cuts: [
    [40, -134, 1.75],
    [-36, -114, 1.6],
  ],
};

/** A path moved by (dx, dy). */
function shift(src: string, dx: number, dy: number): string {
  return src
    .split(",")
    .map((raw) => {
      const s = raw.trim();
      const sharp = s.endsWith("!");
      const [x = 0, y = 0] = (sharp ? s.slice(0, -1) : s).trim().split(/\s+/).map(Number);
      return pt(x + dx, y + dy, sharp);
    })
    .join(", ");
}

/** A path turned by `a` about (cx, cy), then moved by (dx, dy). */
function turnPath(src: string, cx: number, cy: number, a: number, dx = 0, dy = 0): string {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return src
    .split(",")
    .map((raw) => {
      const t = raw.trim();
      const sharp = t.endsWith("!");
      const [x = 0, y = 0] = (sharp ? t.slice(0, -1) : t).trim().split(/\s+/).map(Number);
      const u = x - cx;
      const v = y - cy;
      return pt(cx + u * c - v * s + dx, cy + u * s + v * c + dy, sharp);
    })
    .join(", ");
}

/** A point turned by `a` about (cx, cy), then moved by (dx, dy). */
function turnPt(p: P, cx: number, cy: number, a: number, dx = 0, dy = 0): [number, number] {
  const u = p[0] - cx;
  const v = p[1] - cy;
  return [cx + u * Math.cos(a) - v * Math.sin(a) + dx, cy + u * Math.sin(a) + v * Math.cos(a) + dy];
}

/**
 * The stand's body lowered by `dy` (raised where negative), with these legs: the walk is the
 * stand's body over four sets of legs, bobbing as the weight comes down and goes up.
 */
function walkFrame(
  dy: number,
  legs: Pick<HoundFrame, "farFore" | "farHind" | "nearFore" | "nearHind">,
  tail: number,
): HoundFrame {
  const s = STAND;
  const mv = (v: readonly [number, number, number]): [number, number, number] => [
    v[0],
    v[1] + dy,
    v[2],
  ];
  return {
    ...s,
    ...legs,
    torso: shift(s.torso, 0, dy),
    shade: shift(s.shade, 0, dy),
    shadeBack: shift(s.shadeBack, 0, dy),
    head: shift(s.head, 0, dy),
    jaw: shift(s.jaw, 0, dy),
    mouth: shift(s.mouth, 0, dy),
    teeth: shift(s.teeth, 0, dy),
    eye: [s.eye[0], s.eye[1] + dy],
    tail: [s.tail[0], s.tail[1] + dy, tail],
    ears: mv(s.ears),
    neck: mv(s.neck),
    back: mv(s.back),
    cuts: s.cuts.map(mv),
  };
}

/** Lying on its belly, forelegs out in front and the head laid on them, hind legs folded under. */
const LYING: HoundFrame = {
  farFore: { t: [38, -28], k: [58, -14], a: [104, -12], p: [122, -8], turn: 0 },
  farHind: { t: [-48, -34], k: [-70, -14], a: [-46, -10], p: [-32, -6] },
  nearFore: { t: [50, -26], k: [72, -12], a: [118, -10], p: [136, -6], turn: 0 },
  nearHind: { t: [-66, -36], k: [-92, -14], a: [-66, -9], p: [-46, -6] },
  torso:
    "-94 -36, -86 -62, -58 -74, -24 -66, 12 -70, 40 -80, 64 -74, 78 -56, 76 -36, 62 -18, 40 -6, 6 -6, -30 -6, -62 -6, -86 -12, -98 -24",
  shade: "-40 -6, 6 -6, 40 -6, 62 -18, 74 -36, 52 -34, 10 -26, -40 -26",
  shadeBack: "-98 -24, -86 -12, -62 -6, -30 -6, -6 -6, -30 -26, -62 -28, -92 -34",
  head: "64 -66, 84 -80, 108 -74, 132 -58, 142 -50!, 120 -36, 92 -32, 72 -44",
  jaw: "104 -40, 134 -48!, 128 -38!, 100 -32",
  mouth: "108 -41!, 132 -49!, 132 -48!, 108 -40!",
  teeth: "112 -52!, 116 -52!, 120 -52!, 124 -52!, 128 -52!",
  eye: [98, -60],
  tail: [-96, -34, 0.95],
  ears: [76, -72, -0.45],
  neck: [44, -72, 0.25],
  back: [-6, -72, 0.02],
  shadow: [-98, 140, 18, 8],
  cuts: [
    [30, -76, 1.7],
    [-38, -68, 1.6],
  ],
};

/** Lying still, the head raised and the ears up: heads have turned. */
const HEAD_UP: HoundFrame = {
  ...LYING,
  torso:
    "-94 -36, -86 -62, -58 -74, -24 -66, 12 -74, 36 -96, 52 -118, 76 -102, 74 -68, 64 -32, 42 -8, 6 -6, -30 -6, -62 -6, -86 -12, -98 -24",
  shade: "-40 -6, 6 -6, 42 -8, 64 -32, 72 -60, 50 -46, 14 -26, -40 -26",
  head: "54 -120, 72 -136, 96 -128, 122 -116, 130 -108!, 106 -98, 80 -96, 64 -102",
  jaw: "90 -102, 120 -106!, 114 -98!, 86 -94",
  mouth: "94 -103!, 118 -106!, 118 -105!, 94 -102!",
  teeth: "98 -108!, 102 -108!, 106 -108!, 110 -108!, 114 -108!",
  eye: [90, -116],
  ears: [64, -126, 0],
  neck: [42, -100, -0.1],
  cuts: [
    [24, -82, 1.75],
    [-38, -68, 1.6],
  ],
};

/** Hit: the spine bent up, the head thrown back with the mouth open, a foreleg off the ground. */
const HIT: HoundFrame = {
  farFore: { t: [26, -86], k: [38, -48], a: [44, -16], p: [50, 0] },
  farHind: { t: [-30, -84], k: [-50, -48], a: [-36, -14], p: [-30, 0] },
  nearFore: { t: [50, -92], k: [70, -66], a: [62, -40], p: [70, -28], turn: 0.9 },
  nearHind: { t: [-62, -86], k: [-88, -48], a: [-76, -14], p: [-72, 0] },
  torso:
    "-86 -98, -66 -124, -30 -136, 6 -134, 30 -136, 46 -152, 58 -170, 80 -154, 68 -118, 56 -92, 36 -72, 6 -72, -30 -82, -54 -76, -82 -86, -92 -92",
  shade: "-56 -78, -30 -82, 6 -72, 36 -72, 56 -92, 66 -114, 42 -98, -30 -96",
  shadeBack: "-92 -92, -82 -86, -54 -76, -30 -82, 4 -76, -4 -88, -40 -98, -80 -104",
  // The stand's head thrown back about the top of the neck, the jaw dropped a little.
  head: turnPath(STAND.head, 62, -152, -0.6, -6, -16),
  jaw: turnPath(turnPath(STAND.jaw, 94, -140, 0.22), 62, -152, -0.6, -6, -16),
  mouth: turnPath(STAND.mouth, 62, -152, -0.6, -6, -16),
  teeth: turnPath(STAND.teeth, 62, -152, -0.6, -6, -16),
  eye: [...turnPt([96, -155], 62, -152, -0.6, -6, -16), 5],
  tail: [-84, -101, -0.45],
  ears: [...turnPt([64, -164], 62, -152, -0.6, -6, -16), -0.95],
  neck: [42, -148, -0.25],
  back: [10, -134, -0.02],
  shadow: [-80, 60, 46, 18],
  cuts: [
    [38, -142, 1.85],
    [-34, -132, 1.5],
  ],
};

/** Stalking: low and long with the head down, the step it is held in. Signed on #543. */
const STALK: HoundFrame = {
  farFore: { t: [44, -68], k: [41, -36], a: [40, -12], p: [41, 0] },
  farHind: { t: [-32, -70], k: [-36, -39], a: [-18, -12], p: [-15, 0] },
  nearFore: { t: [72, -72], k: [85, -39], a: [96, -12], p: [101, 0] },
  nearHind: { t: [-68, -72], k: [-82, -41], a: [-68, -12], p: [-66, 0] },
  torso:
    "-92 -88, -78 -102, -34 -100, 8 -104, 34 -108, 62 -112, 84 -122, 98 -100, 82 -86, 74 -64, 54 -50, 16 -52, -28 -64, -56 -62, -88 -74, -96 -82",
  shade: "-56 -66, -28 -66, 16 -54, 54 -52, 74 -64, 84 -84, 52 -70, -28 -80",
  shadeBack: "-96 -82, -88 -74, -56 -62, -28 -64, 16 -52, 6 -62, -40 -76, -84 -86",
  head: "82 -124, 100 -132, 122 -124, 146 -108, 156 -100!, 132 -90, 106 -90, 92 -100",
  jaw: "116 -94, 146 -98!, 140 -90!, 112 -86",
  mouth: "120 -95!, 144 -98!, 144 -97!, 120 -94!",
  teeth: "124 -100!, 128 -100!, 132 -100!, 136 -100!, 140 -100!",
  eye: [118, -108],
  tail: [-90, -91, 0.7],
  ears: [98, -126, -0.55],
  neck: [58, -104, 0.3],
  back: [10, -104, -0.03],
  shadow: [-80, 112, 46, 18],
  cuts: [
    [50, -112, 1.65],
    [-36, -100, 1.6],
  ],
};

/**
 * The lunge, off the ground: the forelegs together reaching forward, the hind legs together
 * trailing, the jaw open as a notch with paper in it and the ears laid back along the neck.
 */
const LUNGE: HoundFrame = {
  farFore: { t: [46, -106], k: [80, -76], a: [112, -48], p: [128, -38], turn: 0.65 },
  farHind: { t: [-50, -104], k: [-86, -86], a: [-118, -64], p: [-132, -58], turn: 2.6 },
  nearFore: { t: [62, -108], k: [98, -80], a: [130, -54], p: [146, -44], turn: 0.65 },
  nearHind: { t: [-70, -106], k: [-106, -90], a: [-138, -68], p: [-152, -62], turn: 2.6 },
  torso:
    "-100 -108, -84 -124, -36 -128, 6 -132, 32 -138, 60 -152, 84 -170, 104 -148, 88 -122, 76 -100, 54 -88, 14 -88, -28 -94, -56 -92, -90 -96, -104 -102",
  shade: "-56 -94, -28 -96, 14 -90, 54 -90, 76 -102, 88 -120, 56 -106, -28 -112",
  shadeBack: "-104 -104, -90 -98, -56 -94, -28 -96, 14 -90, 0 -106, -40 -112, -90 -114",
  head: "82 -172, 100 -186, 126 -182, 154 -178, 172 -174!, 150 -162, 120 -160, 98 -158",
  jaw: "100 -154, 144 -118!, 136 -106!, 92 -138",
  mouth: "98 -158!, 116 -158!, 99 -150!, 97 -152!",
  teeth: "102 -161!, 110 -161!, 118 -161!, 126 -161!, 134 -161!",
  eye: [120, -171, 5.5],
  tail: [-104, -104, 1.45],
  ears: [100, -176, -1.3],
  neck: [59, -149, 0.6],
  back: [6, -132, -0.06],
  shadow: [-100, 120, 30, 12],
  cuts: [
    [52, -142, 1.62],
    [-36, -128, 1.55],
  ],
};

const HOUND_FRAMES: Readonly<Record<HoundPose, HoundFrame>> = {
  lying: LYING,
  headUp: HEAD_UP,
  stand: STAND,
  // A walk in four drawings, diagonal pairs together: the near fore and far hind reaching on
  // contact, the weight down on them, the other pair passing under the body, then the push.
  walkContact: walkFrame(
    0,
    {
      farFore: { t: [22, -82], k: [14, -46], a: [4, -16], p: [2, 0], turn: -0.2 },
      farHind: { t: [-30, -84], k: [-26, -50], a: [-12, -14], p: [-6, 0] },
      nearFore: { t: [50, -86], k: [66, -48], a: [80, -16], p: [88, 0] },
      nearHind: { t: [-64, -86], k: [-86, -50], a: [-90, -18], p: [-92, -2], turn: -0.35 },
    },
    0.1,
  ),
  walkDown: walkFrame(
    5,
    {
      farFore: { t: [22, -77], k: [16, -42], a: [12, -14], p: [12, 0] },
      farHind: { t: [-30, -79], k: [-34, -46], a: [-20, -14], p: [-16, 0] },
      nearFore: { t: [50, -81], k: [62, -44], a: [72, -14], p: [78, 0] },
      nearHind: { t: [-64, -81], k: [-84, -50], a: [-82, -24], p: [-80, -12], turn: -0.6 },
    },
    0.05,
  ),
  walkPassing: walkFrame(
    0,
    {
      farFore: { t: [22, -82], k: [18, -52], a: [34, -36], p: [28, -26], turn: 2.0 },
      farHind: { t: [-30, -84], k: [-40, -48], a: [-30, -14], p: [-26, 0] },
      nearFore: { t: [50, -86], k: [54, -46], a: [56, -14], p: [60, 0] },
      nearHind: { t: [-64, -86], k: [-82, -56], a: [-62, -34], p: [-56, -22], turn: 0.5 },
    },
    0,
  ),
  walkUp: walkFrame(
    -4,
    {
      farFore: { t: [22, -86], k: [40, -58], a: [58, -38], p: [68, -28], turn: 0.6 },
      farHind: { t: [-30, -88], k: [-50, -52], a: [-44, -18], p: [-44, 0], turn: -0.3 },
      nearFore: { t: [50, -90], k: [44, -50], a: [36, -16], p: [34, 0], turn: -0.15 },
      nearHind: { t: [-64, -90], k: [-72, -56], a: [-50, -36], p: [-42, -24], turn: 0.4 },
    },
    -0.05,
  ),
  hit: HIT,
  stalk: STALK,
  lunge: LUNGE,
};

const houndPoses = (most: number): Readonly<Record<HoundPose, Pose>> =>
  Object.fromEntries(HOUND_POSES.map((p) => [p, houndPose(HOUND_FRAMES[p], most)])) as Record<
    HoundPose,
    Pose
  >;
export const HOUND = houndPoses(Infinity);
/** The elite's drawings: the hound's, with bridges for the 60 px it stands at. */
const HOUND_ELITE = houndPoses(ELITE_GAP);
checkKind("hound", HOUND);
checkKind("hound elite", HOUND_ELITE);

/** The hound's tails, root at the origin, hanging back from the rump. */
export const HOUND_TAILS: Readonly<Record<string, Pose>> = {
  brush: part([
    shape("tail", "fill", "hide", "2 -6, -16 0, -30 22, -34 46, -26 62!, -18 44, -10 20, 2 6"),
  ]),
  whip: part([
    shape(
      "tail",
      "fill",
      "hide",
      "2 -8, -26 -14, -52 -30, -74 -56!, -60 -60, -42 -44, -20 -30, 2 8",
    ),
  ]),
  crook: part([
    shape("tail", "fill", "hide", "2 -8, -14 -16, -26 -32, -22 -54!, -8 -52, -8 -34, -2 -18, 2 8"),
  ]),
};
checkKind("hound tail", HOUND_TAILS);

/**
 * The hound's ears, from between their bases, standing up: the far one, then the near. The near
 * ear is the head's colour with no line of its own, so it grows out of the head; a line beside
 * the head's would leave a sliver of head under 2 px between them at landing size.
 */
export const HOUND_EARS: Readonly<Record<string, readonly [Shape, Shape]>> = {
  prick: [
    shape("farEar", "fill", "hideShade", "-14 2, -12 -28!, 2 -4"),
    shape("nearEar", "fill", "hide", "-4 -2, 4 -34!, 16 -4"),
  ],
  torn: [
    shape("farEar", "fill", "hideShade", "-14 2, -14 -24!, 2 -4"),
    shape("nearEar", "fill", "hide", "-4 -2, 10 -24!, 16 -4"),
  ],
  broad: [
    shape("farEar", "fill", "hideShade", "-16 2, -18 -22!, 4 -4"),
    shape("nearEar", "fill", "hide", "-8 -2, -4 -28!, 20 -4"),
  ],
};

/** The hound's manes, in ink down the back of the neck, from the neck's anchor. */
export const HOUND_MANES: Readonly<Record<string, Pose>> = {
  ruff: part([
    shape(
      "mane",
      "spot",
      "ink",
      "14 -20, -2 -22!, 2 -10, -16 -10!, -10 0, -30 4!, -20 14, -6 22, 14 12, 24 -6",
    ),
  ]),
  spiky: part([
    shape(
      "mane",
      "spot",
      "ink",
      "14 -20, -6 -30!, 2 -12, -24 -16!, -10 0, -38 0!, -20 14, -6 22, 14 12, 24 -6",
    ),
  ]),
  short: part([
    shape(
      "mane",
      "spot",
      "ink",
      "14 -20, 4 -18!, 4 -10, -8 -8!, -6 0, -18 4!, -14 12, -4 18, 12 10, 22 -6",
    ),
  ]),
};
checkKind("hound mane", HOUND_MANES);

/** A build: which tail, ears and mane it has. */
export interface HoundBuild {
  readonly tail: string;
  readonly ears: string;
  readonly mane: string;
}

export const HOUND_BUILDS: readonly HoundBuild[] = [
  { tail: "brush", ears: "prick", mane: "ruff" },
  { tail: "whip", ears: "torn", mane: "spiky" },
  { tail: "crook", ears: "broad", mane: "short" },
];

/**
 * A tail's own turn on `lying`, where the pose's turn would not lay it along the ground behind
 * the rump: the whip curls up at its end, so on the brush's turn it stands straight up from a
 * sleeping hound. Head-up keeps the pose's turn, which raises it.
 */
const LYING_TAIL: Readonly<Record<string, number>> = { whip: -1 };

/** The leader's notched ridge down the back, in ink, centred on the back's anchor. */
export const RIDGE: readonly Shape[] = [
  shape(
    "ridge",
    "spot",
    "ink",
    "-62 8, -54 -10!, -44 2, -32 -12!, -22 2, -10 -12!, 0 2, 12 -12!, 22 2, 34 -10!, 44 6, 40 14, -58 14",
  ),
];

/**
 * The crest's top edge, from the hips to the skull: its height at eleven even stations along the
 * back, as a share of the tallest. Tallest over the shoulder, three notches, none deeper than a
 * third of the sail (docs/art.md, 6).
 */
export const CREST_PROFILE: readonly number[] = [
  0.3, 0.48, 0.4, 0.64, 0.54, 0.84, 0.72, 1, 0.88, 0.66, 0.34,
];
/** How far the crest is raked back from the head, in radians (25 degrees). */
const CREST_RAKE = (25 * Math.PI) / 180;
/** Where along the sail its four ribs run up from. */
const RIBS = [0.24, 0.43, 0.61, 0.78];

/**
 * The elite's crest for one pose (docs/art.md, 6): one sail along the back from the hips to the
 * skull, built on the torso's own points `from` to `to`, so its foot follows the back in every
 * pose. It is a flat accent wash with its own ink line, laid over the body 3 units down from the
 * back's edge, so the line falls where sail and back meet; its ribs are form lines.
 */
export function crestOf(
  torso: readonly number[],
  from: number,
  to: number,
  high: number,
  u0 = 0,
  u1 = 1,
): Shape[] {
  const back: P[] = [];
  for (let i = from; i <= to; i++) back.push([torso[i * 2] as number, torso[i * 2 + 1] as number]);
  const lengths = [0];
  for (let i = 1; i < back.length; i++) {
    const a = back[i - 1] as P;
    const b = back[i] as P;
    lengths.push((lengths[i - 1] as number) + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = lengths[lengths.length - 1] as number;
  // A point on the back at a share of its length, the way it runs (hips to skull) and up from it.
  const at = (v: number): { p: P; t: P; n: P } => {
    const s = (u0 + (u1 - u0) * v) * total;
    let i = 1;
    while (i < back.length - 1 && (lengths[i] as number) < s) i++;
    const a = back[i - 1] as P;
    const b = back[i] as P;
    const l = (lengths[i] as number) - (lengths[i - 1] as number) || 1;
    const k = (s - (lengths[i - 1] as number)) / l;
    const t: P = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    // Facing right with the hips behind, up from the back is the run turned a quarter left.
    const n: P = [t[1], -t[0]];
    return { p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], t, n };
  };
  // One way up for the whole sail, square to the line from its first station to its last and
  // leaned toward the hips by the rake, so its ribs never close up on a back that bends.
  const a0 = at(0).p;
  const a1 = at(1).p;
  const cl = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]) || 1;
  const ct: P = [(a1[0] - a0[0]) / cl, (a1[1] - a0[1]) / cl];
  const r: P = [
    ct[1] * Math.cos(CREST_RAKE) - ct[0] * Math.sin(CREST_RAKE),
    -ct[0] * Math.cos(CREST_RAKE) - ct[1] * Math.sin(CREST_RAKE),
  ];
  const top = CREST_PROFILE.map((h, i) => {
    const { p } = at(i / (CREST_PROFILE.length - 1));
    const peak = i > 0 && i < CREST_PROFILE.length - 1 && h > (CREST_PROFILE[i - 1] as number);
    return pt(
      p[0] + r[0] * h * high,
      p[1] + r[1] * h * high,
      peak || i === 0 || i === CREST_PROFILE.length - 1,
    );
  });
  // The foot, from the skull end back to the hips, 3 units inside the back.
  const foot = [1, 0.75, 0.5, 0.25, 0].map((v) => {
    const { p, n } = at(v);
    return pt(p[0] - n[0] * 3, p[1] - n[1] * 3);
  });
  // Each rib from the spine up into the line along the top edge, so the sail between two ribs is
  // a whole piece of colour.
  const ribs = RIBS.map((u, i) => {
    const { p } = at(u);
    const s = u * (CREST_PROFILE.length - 1);
    const lo = CREST_PROFILE[Math.floor(s)] as number;
    const hi = CREST_PROFILE[Math.ceil(s)] as number;
    const h = (lo + (hi - lo) * (s - Math.floor(s))) * high + 2;
    return shape(
      `rib${i + 1}`,
      "form",
      "ink",
      `${pt(p[0] - r[0] * 3, p[1] - r[1] * 3)}, ${pt(p[0] + r[0] * h, p[1] + r[1] * h)}`,
    );
  });
  return [shape("sail", "fill", "crest", [...top, ...foot].join(", "), { line: true }), ...ribs];
}

/**
 * The hound's crest: on its torso's back from the rump (point 1) to the top of the neck (point
 * 5), starting a little in from the tail and ending where the mane begins.
 */
export const HOUND_CREST_HIGH = 36;
const houndCrest = (name: HoundPose): Shape[] =>
  crestOf(
    (HOUND[name].shapes.find((s) => s.name === "torso") as Shape).pts,
    1,
    5,
    HOUND_CREST_HIGH,
    0.06,
    0.84,
  );

/** What a monster wears beyond its kind's drawing. */
export interface Extras {
  readonly leader?: boolean;
  readonly elite?: boolean;
}

/** A hound's shapes in a pose, in a build, with a leader's ridge or an elite's crest. */
export function houndShapes(name: HoundPose, build: number, extras: Extras = {}): Shape[] {
  const p = (extras.elite ? HOUND_ELITE : HOUND)[name];
  const b = HOUND_BUILDS[((build % 3) + 3) % 3] as HoundBuild;
  const [farEar, nearEar] = HOUND_EARS[b.ears] as readonly [Shape, Shape];
  const parts: Record<string, readonly Shape[] | undefined> = {
    tail: HOUND_TAILS[b.tail]?.shapes,
    farEar: [farEar],
    nearEar: [nearEar],
    mane: HOUND_MANES[b.mane]?.shapes,
  };
  if (extras.leader) parts.ridge = RIDGE;
  if (extras.elite) parts.crest = houndCrest(name);
  const lie = name === "lying" ? LYING_TAIL[b.tail] : undefined;
  const tail = p.anchors.tail as Anchor;
  return assemble(
    p,
    parts,
    lie === undefined ? p.anchors : { ...p.anchors, tail: { ...tail, turn: lie } },
  );
}

// ---------------------------------------------------------------- the brute

/** Units from the ground to the top of the brute's mane, standing. */
export const BRUTE_TALL = 210;

export const BRUTE_POSES = [
  "lying",
  "headUp",
  "stand",
  "walkContact",
  "walkDown",
  "walkPassing",
  "walkUp",
  "hit",
  "rear",
  "contact",
] as const;
export type BrutePose = (typeof BRUTE_POSES)[number];

const unit = (from: P, to: P): P => {
  const l = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
  return [(to[0] - from[0]) / l, (to[1] - from[1]) / l];
};
/** Forward of a direction running down the limb: straight down is +x. */
const ahead = (d: P): P => [d[1], -d[0]];
const add = (p: P, d: P, k: number): [number, number] => [p[0] + d[0] * k, p[1] + d[1] * k];

/** A hind leg in nine points: hip, knee and ankle, front and back, and the foot flat on `foot`. */
function hindLeg(
  hip: P,
  knee: P,
  ankle: P,
  foot: P,
  w: readonly [number, number, number] = [32, 36, 22],
  toe = 23,
): string {
  const a = ahead(unit(hip, knee));
  const b = ahead(unit(knee, ankle));
  const c = ahead(unit(ankle, foot));
  const kn = unit([0, 0], [a[0] + b[0], a[1] + b[1]]);
  const an = unit([0, 0], [b[0] + c[0], b[1] + c[1]]);
  return [
    pt(...add(hip, a, -w[0] / 2)),
    pt(...add(hip, a, w[0] / 2)),
    pt(...add(knee, kn, w[1] / 2)),
    pt(...add(ankle, an, w[2] / 2)),
    pt(foot[0] + toe * 0.8, foot[1] - 12),
    pt(foot[0] + toe, foot[1], true),
    pt(foot[0] - toe, foot[1], true),
    pt(...add(ankle, an, -w[2] / 2)),
    pt(...add(knee, kn, -w[1] / 2)),
  ].join(", ");
}

/** A limb's joints from the top down: hip, knee, ankle and the foot on the ground. */
type Joints = readonly [P, P, P, P];

/** Both hind legs' width at the hip, the knee and the ankle, and a foot's length. */
const HIND_WIDE = [32, 36, 22, 46];
/**
 * The widest gap a brute's bridge fills: under 6 px at the sheet's full size, a pixel a unit, so
 * no paper shows between its legs at any size. Its legs are filled shapes, whose ring lays paper
 * 3 px out from each, so a gap under 6 px at landing size closes without a bridge.
 */
const BRUTE_GAP = 5;

/** Both hind legs from their joints, and the bridge between them for the ring. */
function hinds(far: Joints, near: Joints): Pick<BruteFrame, "farHind" | "nearHind" | "bridge"> {
  return {
    farHind: hindLeg(...far),
    nearHind: hindLeg(...near),
    bridge: pairBridge(far, near, HIND_WIDE, BRUTE_GAP),
  };
}

/** An upper arm in six points from the shoulder to the elbow, swelling at the middle. */
function upperArm(s: P, e: P, ws = 36, wm = 42, we = 24): string {
  const d = unit(s, e);
  const a = ahead(d);
  const m: P = [(s[0] + e[0]) / 2, (s[1] + e[1]) / 2];
  const end = add(e, d, 6);
  return [
    pt(...add(s, a, -ws / 2)),
    pt(...add(s, a, ws / 2)),
    pt(...add(m, a, wm / 2)),
    pt(...add(end, a, we / 2)),
    pt(...add(end, a, -we / 2)),
    pt(...add(m, a, -wm / 2)),
  ].join(", ");
}

/**
 * A forearm in nine points from the elbow to the fist: narrowing by half to the wrist and the
 * fist wider again (docs/art.md, 6). The fist's knuckles are at `fist`, its flat on the far side.
 */
function forearm(e: P, w: P, fist: P, we = 28, ww = 20, wf = 44): string {
  const d = unit(e, w);
  const a = ahead(d);
  const g = unit(w, fist);
  const ga = ahead(g);
  const m: P = [(e[0] + w[0]) / 2, (e[1] + w[1]) / 2];
  const wm = (we + ww) / 2 + 2;
  return [
    pt(...add(e, a, -we / 2), true),
    pt(...add(e, a, we / 2), true),
    pt(...add(m, a, wm / 2)),
    pt(...add(w, a, ww / 2)),
    pt(...add(add(fist, g, -14), ga, wf / 2)),
    pt(...add(add(fist, g, 12), ga, wf / 2), true),
    pt(...add(add(fist, g, 12), ga, -wf / 2), true),
    pt(...add(w, a, -ww / 2)),
    pt(...add(m, a, -wm / 2)),
  ].join(", ");
}

interface BruteFrame {
  readonly farHind: string;
  readonly farUpper: string;
  readonly farFore: string;
  readonly torso: string;
  readonly shade: string;
  readonly shadeBack: string;
  readonly nearHind: string;
  readonly mane: string;
  readonly head: string;
  readonly jaw: string;
  readonly teeth: string;
  readonly nearUpper: string;
  readonly nearFore: string;
  readonly eyes: readonly [P, P];
  /** The gap between the hind legs closed for the ring, or between the forearms lying. */
  readonly bridge: string;
  readonly shadow: readonly [number, number, number, number];
  readonly cuts: readonly (readonly [number, number, number])[];
}

function brutePose(f: BruteFrame): Pose {
  const shapes: Shape[] = [
    shape("shadow", "shadow", "shadow", shadowPath(...f.shadow), { face: 1 }),
    shape(
      "shadowBack",
      "shadow",
      "shadow",
      shadowPath(f.shadow[0], f.shadow[1], -f.shadow[2], f.shadow[3]),
      { face: -1 },
    ),
    shape("farHind", "fill", "hideShade", f.farHind),
    shape("farUpper", "fill", "hideShade", f.farUpper),
    shape("farFore", "spot", "ink", f.farFore),
    shape("bridge", "bridge", "ink", f.bridge),
    shape("torso", "fill", "hide", f.torso),
    shadeShape("shade", "hideShade", hug(f.shade, f.torso), 1),
    shadeShape("shadeBack", "hideShade", hug(f.shadeBack, f.torso), -1),
    shape("nearHind", "fill", "hide", f.nearHind, { line: true }),
    shape("mane", "spot", "ink", f.mane),
    shape("head", "fill", "hide", f.head, { line: true }),
    shape("jaw", "fill", "hideShade", f.jaw, { line: true }),
    shape("teeth", "fill", "paper", f.teeth),
    shape("nearUpper", "fill", "hide", f.nearUpper, { line: true }),
    shape("nearFore", "spot", "ink", f.nearFore),
    shape("eyeA", "eye", "eye", `c ${f.eyes[0][0]} ${f.eyes[0][1]} 5.5 8`),
    shape("eyeB", "eye", "eye", `c ${f.eyes[1][0]} ${f.eyes[1][1]} 5 8`),
  ];
  const anchors: Record<string, Anchor> = { crest: at(0, 0, 0, "torso") };
  f.cuts.forEach(([x, y, turn], i) => {
    anchors[`cut${i + 1}`] = at(x, y, turn, "");
  });
  return { shapes, anchors };
}

/**
 * Standing, the far forelimb off the ground. Signed on #543, and changed only where the 2 px test
 * found a thin part: the far hind foot 6 units forward, the mane's notches out to the back's
 * edge, and the eyes smaller and further from the brow.
 */
const B_STAND: BruteFrame = {
  farHind: "-44 -100, -12 -106, 2 -64, -4 -30, 20 -12, 24 0!, -22 0!, -26 -30, -36 -64",
  farUpper: "20 -176, 52 -180, 72 -134, 66 -104, 46 -102, 34 -136",
  farFore: "44 -112!, 70 -114!, 100 -86, 118 -76, 140 -72, 144 -48!, 108 -44!, 100 -60, 52 -90",
  torso:
    "-70 -96, -66 -124, -40 -160, 0 -194, 30 -204, 66 -196, 96 -170, 104 -138, 86 -110, 50 -96, 10 -86, -28 -74, -60 -76",
  shade: "-28 -74, 10 -86, 50 -96, 86 -110, 104 -138, 96 -150, 70 -124, 20 -108, -24 -90",
  shadeBack: "-70 -96, -60 -76, -28 -74, 10 -86, 30 -92, 0 -100, -30 -96, -54 -98, -66 -110",
  nearHind: "-74 -100, -40 -106, -26 -64, -34 -30, -10 -12, -6 0!, -54 0!, -56 -30, -66 -64",
  mane: "84 -168, 92 -184!, 76 -194, 66 -208!, 50 -204, 30 -220!, 14 -204, -8 -208!, -16 -190, -38 -186!, -34 -168, -10 -176, 30 -188, 66 -180",
  head: "92 -156, 112 -168, 140 -160, 154 -142!, 146 -130, 120 -128, 96 -132",
  jaw: "100 -130, 150 -128!, 156 -108!, 130 -98, 104 -110",
  teeth:
    "106 -130!, 150 -128!, 148 -120!, 143 -126!, 137 -118!, 131 -126!, 125 -118!, 119 -126!, 113 -118!, 108 -126!",
  nearUpper: "40 -178, 76 -180, 100 -130, 96 -100, 74 -96, 58 -130",
  nearFore: "72 -108!, 100 -110!, 104 -60, 108 -40, 128 -30, 132 -2!, 88 0!, 86 -30, 80 -60",
  eyes: [
    [118, -146],
    [136, -144],
  ],
  // Down the middle of each hind leg as drawn above, through its hip, knee, ankle and foot.
  bridge: pairBridge(
    [
      [-28, -103],
      [-17, -64],
      [-15, -30],
      [1, 0],
    ],
    [
      [-57, -103],
      [-46, -64],
      [-45, -30],
      [-30, 0],
    ],
    HIND_WIDE,
    BRUTE_GAP,
  ),
  shadow: [-56, 132, 52, 20],
  cuts: [
    [60, -196, 1.9],
    [10, -198, 1.75],
    [-44, -152, 1.5],
  ],
};

/** The stand's upper body (torso, mane, head, arms' roots) moved and turned about the hips. */
function upperOf(
  s: BruteFrame,
  a: number,
  dx: number,
  dy: number,
): Pick<BruteFrame, "torso" | "shade" | "shadeBack" | "mane" | "head" | "jaw" | "teeth" | "eyes"> {
  const T = (src: string): string => turnPath(src, -50, -96, a, dx, dy);
  return {
    torso: T(s.torso),
    shade: T(s.shade),
    shadeBack: T(s.shadeBack),
    mane: T(s.mane),
    head: T(s.head),
    jaw: T(s.jaw),
    teeth: T(s.teeth),
    eyes: [turnPt(s.eyes[0], -50, -96, a, dx, dy), turnPt(s.eyes[1], -50, -96, a, dx, dy)],
  };
}

/** A walk frame: the stand's body lowered by `dy`, its four limbs set anew. */
function bruteWalk(
  dy: number,
  limbs: {
    farHind: [P, P, P, P];
    nearHind: [P, P, P, P];
    far: [P, P, P, P];
    near: [P, P, P, P];
  },
): BruteFrame {
  const s = B_STAND;
  const [fs, fe, fw, ff] = limbs.far;
  const [ns, ne, nw, nf] = limbs.near;
  return {
    ...s,
    ...upperOf(s, 0, 0, dy),
    ...hinds(limbs.farHind, limbs.nearHind),
    farUpper: upperArm(fs, fe),
    farFore: forearm(fe, fw, ff),
    nearUpper: upperArm(ns, ne),
    nearFore: forearm(ne, nw, nf),
    cuts: s.cuts.map(([x, y, t]) => [x, y + dy, t]),
  };
}

/** Lying on its belly, its forearms folded in front and its head laid on them. */
const B_LYING: BruteFrame = {
  farHind: hindLeg([-50, -40], [-14, -16], [-64, -12], [-88, 0], [30, 30, 22], 20),
  farUpper: upperArm([56, -100], [66, -36]),
  farFore: forearm([66, -36], [112, -32], [138, -30], 28, 20, 40),
  // Shoulders high at the front and the hips low behind, as it stands: a wedge, not a dome.
  torso:
    "-98 -14, -96 -40, -78 -62, -40 -78, 0 -100, 40 -124, 76 -128, 104 -106, 112 -72, 100 -36, 70 -10, 10 -6, -50 -6",
  shade: "10 -6, 70 -10, 100 -36, 112 -72, 108 -92, 90 -60, 60 -28, 20 -16, -20 -14",
  shadeBack: "-98 -14, -50 -6, 10 -6, 40 -8, 20 -16, -10 -20, -40 -22, -70 -26, -90 -28",
  nearHind: hindLeg([-64, -38], [-24, -16], [-74, -12], [-100, 0], [32, 30, 22], 20),
  // The mane on the shoulders and the neck, as on the stand.
  mane: turnPath(B_STAND.mane, 30, -204, 0.3, 26, 86),
  head: "112 -78, 132 -92, 160 -86, 174 -68!, 166 -54, 140 -50, 116 -56",
  jaw: "120 -54, 170 -54!, 174 -40!, 150 -34, 124 -42",
  teeth:
    "126 -54!, 170 -54!, 168 -48!, 163 -52!, 157 -48!, 151 -52!, 145 -48!, 139 -52!, 133 -48!, 128 -52!",
  nearUpper: upperArm([62, -96], [76, -30]),
  nearFore: forearm([76, -30], [124, -20], [154, -16], 28, 20, 40),
  eyes: [
    [138, -68],
    [156, -66],
  ],
  // Between the forearms, elbow to fist; the hind legs folded under lie on each other.
  bridge: pairBridge(
    [
      [66, -36],
      [112, -32],
      [138, -30],
      [138, -30],
    ],
    [
      [76, -30],
      [124, -20],
      [154, -16],
      [154, -16],
    ],
    [28, 20, 44, 44],
    BRUTE_GAP,
  ),
  shadow: [-110, 176, 22, 10],
  cuts: [
    [82, -124, 1.9],
    [28, -118, 1.75],
    [-36, -80, 1.55],
  ],
};

/** Lying, the head lifted off its forearms to look. */
const B_HEAD_UP: BruteFrame = {
  ...B_LYING,
  head: "98 -124, 118 -138, 146 -132, 162 -114!, 154 -100, 128 -96, 102 -102",
  jaw: "106 -100, 156 -100!, 160 -84!, 136 -78, 110 -86",
  teeth:
    "112 -100!, 156 -100!, 154 -94!, 149 -98!, 143 -94!, 137 -98!, 131 -94!, 125 -98!, 119 -94!, 114 -98!",
  eyes: [
    [124, -114],
    [142, -112],
  ],
};

/** The stand's head, jaw, teeth and eyes moved with the upper body, then turned at the neck. */
function headOf(
  a: number,
  dx: number,
  dy: number,
  neck: number,
  open = 0,
): Pick<BruteFrame, "head" | "jaw" | "teeth" | "eyes"> {
  const s = B_STAND;
  const [nx, ny] = turnPt([96, -150], -50, -96, a, dx, dy);
  const T = (src: string): string => turnPath(turnPath(src, -50, -96, a, dx, dy), nx, ny, neck);
  const J = (src: string): string => T(turnPath(src, 102, -130, open));
  const E = (p: P): [number, number] => turnPt(turnPt(p, -50, -96, a, dx, dy), nx, ny, neck);
  return {
    head: T(s.head),
    jaw: J(s.jaw),
    teeth: J(s.teeth),
    eyes: [E(s.eyes[0]), E(s.eyes[1])],
  };
}

/** Struck: rocked back on its heels, the head flung up and both arms thrown back. */
const B_HIT: BruteFrame = {
  ...B_STAND,
  ...upperOf(B_STAND, -0.35, -14, 6),
  ...headOf(-0.35, -14, 6, -0.45, 0.25),
  ...hinds(
    [
      [-46, -98],
      [-72, -60],
      [-60, -24],
      [-50, 0],
    ],
    [
      [-70, -96],
      [-36, -70],
      [-18, -40],
      [-2, -28],
    ],
  ),
  farUpper: upperArm([-11, -196], [-52, -160]),
  farFore: forearm([-52, -160], [-92, -150], [-118, -158]),
  nearUpper: upperArm([9, -205], [-22, -262]),
  nearFore: forearm([-22, -262], [-60, -282], [-86, -288]),
  shadow: [-80, 60, 52, 20],
  cuts: [
    [36, -218, 1.75],
    [-10, -222, 1.6],
    [-52, -198, 1.3],
  ],
};

/**
 * Rearing to strike (docs/art.md, 6): the hind legs planted, the spine tipped back past upright,
 * both forelimbs up over the head and bent, with paper between them and between each and the
 * head, which sits on the shoulders.
 */
const B_REAR: BruteFrame = (() => {
  const up = upperOf(B_STAND, -1.3, -6, -8);
  // The head on the shoulders, facing the target, the jaw dropped.
  const H = (src: string): string => shift(src, -212, -150);
  const J = (src: string): string => turnPath(H(src), -112, -280, 0.12);
  return {
    ...B_STAND,
    torso: up.torso,
    // The turned stand's shade would face the target; light is still from the upper left.
    shade: "-39 -89, -29 -119, -30 -159, -31 -190, -50 -170, -56 -140, -60 -112, -62 -96, -52 -88",
    shadeBack:
      "-61 -85, -87 -96, -115 -131, -126 -158, -110 -148, -92 -124, -74 -108, -60 -98, -50 -90",
    mane: up.mane,
    ...hinds(
      [
        [-58, -100],
        [-90, -58],
        [-78, -22],
        [-66, 0],
      ],
      [
        [-36, -98],
        [2, -60],
        [-6, -22],
        [10, 0],
      ],
    ),
    head: H(B_STAND.head),
    jaw: J(B_STAND.jaw),
    teeth: J(B_STAND.teeth),
    eyes: [
      [-94, -296],
      [-76, -294],
    ],
    farUpper: upperArm([-140, -226], [-190, -290]),
    farFore: forearm([-190, -290], [-178, -346], [-152, -368]),
    nearUpper: upperArm([-46, -206], [10, -250]),
    nearFore: forearm([10, -250], [12, -320], [-16, -350]),
    shadow: [-96, 34, 70, 26],
    // The stand's cuts, turned with the torso, so each starts on the back's contour.
    cuts: B_STAND.cuts.map(([x, y, t]): [number, number, number] => [
      ...turnPt([x, y], -50, -96, -1.3, -6, -8),
      t - 1.3,
    ]),
  };
})();

/** The blow's contact: pitched forward, both fists driven into the ground ahead of the head. */
const B_CONTACT: BruteFrame = {
  ...B_STAND,
  ...upperOf(B_STAND, 0.22, 26, 16),
  head: shift(B_STAND.head, 44, 10),
  jaw: turnPath(shift(B_STAND.jaw, 44, 10), 146, -120, 0.3),
  teeth: turnPath(shift(B_STAND.teeth, 44, 10), 146, -120, 0.3),
  eyes: [
    [162, -136],
    [180, -134],
  ],
  ...hinds(
    [
      [-46, -96],
      [-30, -56],
      [-60, -26],
      [-74, 0],
    ],
    [
      [-62, -94],
      [-60, -56],
      [-98, -28],
      [-112, 0],
    ],
  ),
  farUpper: upperArm([78, -152], [110, -100]),
  farFore: forearm([110, -100], [154, -48], [170, -14]),
  nearUpper: upperArm([96, -150], [128, -96]),
  nearFore: forearm([128, -96], [176, -44], [196, -12]),
  shadow: [-110, 230, 52, 18],
  cuts: [
    [110, -154, 1.9],
    [60, -168, 1.8],
    [10, -146, 1.55],
  ],
};

export const BRUTE: Readonly<Record<BrutePose, Pose>> = {
  lying: brutePose(B_LYING),
  headUp: brutePose(B_HEAD_UP),
  stand: brutePose(B_STAND),
  // A knuckle walk in four drawings: the near forelimb reaching on contact, the weight coming
  // down onto it, the far forelimb passing it, and the push off the near one.
  walkContact: brutePose(
    bruteWalk(0, {
      farHind: [
        [-34, -103],
        [-14, -64],
        [-18, -28],
        [-2, 0],
      ],
      nearHind: [
        [-58, -103],
        [-70, -64],
        [-80, -28],
        [-74, 0],
      ],
      far: [
        [42, -178],
        [58, -104],
        [70, -40],
        [72, -10],
      ],
      near: [
        [58, -178],
        [94, -108],
        [124, -48],
        [140, -12],
      ],
    }),
  ),
  walkDown: brutePose(
    bruteWalk(6, {
      farHind: [
        [-34, -97],
        [-20, -60],
        [-28, -26],
        [-14, 0],
      ],
      nearHind: [
        [-58, -97],
        [-74, -60],
        [-70, -26],
        [-60, 0],
      ],
      far: [
        [42, -172],
        [52, -104],
        [56, -40],
        [56, -10],
      ],
      near: [
        [58, -172],
        [88, -104],
        [110, -44],
        [122, -12],
      ],
    }),
  ),
  walkPassing: brutePose(
    bruteWalk(0, {
      farHind: [
        [-30, -103],
        [-22, -64],
        [-28, -28],
        [-16, 0],
      ],
      nearHind: [
        [-58, -103],
        [-48, -66],
        [-66, -38],
        [-50, -20],
      ],
      far: [
        [42, -178],
        [78, -112],
        [104, -70],
        [118, -50],
      ],
      near: [
        [58, -178],
        [80, -104],
        [92, -40],
        [96, -10],
      ],
    }),
  ),
  walkUp: brutePose(
    bruteWalk(-6, {
      farHind: [
        [-36, -109],
        [-62, -70],
        [-70, -30],
        [-66, 0],
      ],
      nearHind: [
        [-56, -109],
        [-30, -76],
        [-36, -44],
        [-18, -26],
      ],
      far: [
        [42, -186],
        [86, -126],
        [116, -82],
        [134, -62],
      ],
      near: [
        [62, -186],
        [72, -110],
        [72, -42],
        [72, -10],
      ],
    }),
  ),
  hit: brutePose(B_HIT),
  rear: brutePose(B_REAR),
  contact: brutePose(B_CONTACT),
};
checkKind("brute", BRUTE);

/** The brute's crest: on its torso's back from the hips (point 1) to the neck (point 5). */
export const BRUTE_CREST_HIGH = 44;

/** A brute's shapes in a pose, as an elite with its crest where `elite` is set. */
export function bruteShapes(name: BrutePose, extras: Extras = {}): Shape[] {
  const p = BRUTE[name];
  if (!extras.elite) return assemble(p, {});
  const torso = (p.shapes.find((s) => s.name === "torso") as Shape).pts;
  return assemble(p, { crest: crestOf(torso, 1, 5, BRUTE_CREST_HIGH) });
}

// ---------------------------------------------------------------- the mite

/** Units from a mite's tail to its jaws. */
export const MITE_LONG = 100;

export const MITE_POSES = ["walkA", "walkB"] as const;
export type MitePose = (typeof MITE_POSES)[number];

/** A mite's leg in six points: its top's two corners, the knee and the foot, front and back. */
function miteLeg(t: P, k: P, f: P, w = 12): string {
  const a = ahead(unit(t, k));
  const b = ahead(unit(k, f));
  const kn = unit([0, 0], [a[0] + b[0], a[1] + b[1]]);
  return [
    pt(...add(t, a, -w / 2), true),
    pt(...add(t, a, w / 2), true),
    pt(...add(k, kn, w / 2)),
    pt(...add(f, b, w / 2), true),
    pt(...add(f, b, -w / 2), true),
    pt(...add(k, kn, -w / 2)),
  ].join(", ");
}

type MiteLegs = readonly [readonly [P, P, P], readonly [P, P, P], readonly [P, P, P]];

interface MiteFrame {
  readonly far: MiteLegs;
  readonly near: MiteLegs;
  /** How far the body rides up off its stance. */
  readonly lift: number;
}

/** The mite's body, signed on #543 as the swarm's: a round back under a black shell. */
const MITE_BODY = {
  body: "-52 -26, -54 -50, -26 -74, 18 -74, 44 -56, 50 -34, 22 -22, -22 -20",
  shade: "-22 -20, 22 -22, 50 -34, 46 -46, 24 -34, -12 -30",
  shadeBack: "-52 -26, -22 -20, 10 -24, -2 -32, -30 -34, -52 -40",
  // Out to the back's edge, so no sliver of the body shows above it.
  shell: "-52 -50, -28 -78, 16 -78, 40 -60, 8 -54, -22 -50",
  head: "c 54 -38 17 10",
  mand: "66 -32!, 86 -26!, 82 -14!, 62 -22!",
};

function mitePose(f: MiteFrame): Pose {
  const up = (src: string): string => (src.startsWith("c ") ? src : shift(src, 0, -f.lift));
  const head = `c 54 ${-38 - f.lift} 18 10`;
  return {
    shapes: [
      shape("shadow", "shadow", "shadow", shadowPath(-56, 60, 18, 10), { face: 1 }),
      shape("shadowBack", "shadow", "shadow", shadowPath(-56, 60, -18, 10), { face: -1 }),
      ...f.far.map((l, i) => shape(`far${i}`, "spot", "ink", miteLeg(l[0], l[1], l[2]))),
      shape("body", "fill", "hide", up(MITE_BODY.body)),
      shadeShape("shade", "hideShade", hug(up(MITE_BODY.shade), up(MITE_BODY.body)), 1),
      shadeShape("shadeBack", "hideShade", hug(up(MITE_BODY.shadeBack), up(MITE_BODY.body)), -1),
      shape("shell", "spot", "ink", up(MITE_BODY.shell)),
      shape("head", "fill", "hideShade", head, { line: true }),
      shape("mand", "spot", "ink", up(MITE_BODY.mand)),
      shape("eye", "eye", "eye", `c 55 ${-39 - f.lift} 5.5 8`),
      ...f.near.map((l, i) => shape(`near${i}`, "spot", "ink", miteLeg(l[0], l[1], l[2]))),
    ],
    anchors: {},
  };
}

/** Two walk drawings: the legs in two tripods, each planted while the other swings. */
export const MITE: Readonly<Record<MitePose, Pose>> = {
  walkA: mitePose({
    lift: 0,
    far: [
      [
        [41, -35],
        [64, -26],
        [75, 0],
      ],
      [
        [13, -30],
        [25, -18],
        [25, 0],
      ],
      [
        [-19, -33],
        [-32, -21],
        [-43, 0],
      ],
    ],
    near: [
      [
        [31, -32],
        [51, -20],
        [57, 0],
      ],
      [
        [-1, -26],
        [7, -14],
        [5, 0],
      ],
      [
        [-29, -29],
        [-45, -17],
        [-57, 0],
      ],
    ],
  }),
  walkB: mitePose({
    lift: 3,
    far: [
      [
        [41, -38],
        [58, -34],
        [62, -10],
      ],
      [
        [13, -33],
        [30, -22],
        [38, 0],
      ],
      [
        [-19, -36],
        [-26, -28],
        [-30, -8],
      ],
    ],
    near: [
      [
        [31, -35],
        [56, -24],
        [70, 0],
      ],
      [
        [-1, -29],
        [2, -20],
        [-8, -6],
      ],
      [
        [-29, -32],
        [-50, -20],
        [-66, 0],
      ],
    ],
  }),
};
checkKind("mite", MITE);

/** A path stretched by (sx, sy) about the feet. Circles keep their place's stretch. */
function stretch(s: Shape, sx: number, sy: number): Shape {
  return { ...s, pts: s.pts.map((v, i) => (i % 2 === 0 ? v * sx : v * sy)) };
}

/**
 * A mite in one of its three builds, as the swarm signed on #543 has them: as drawn, long and
 * low, and humped. The legs keep their width and only their spread changes.
 */
export function miteShapes(name: MitePose, build: number): Shape[] {
  const [sx, sy] = (
    [
      [1, 1],
      [1.14, 0.84],
      [0.9, 1.16],
    ] as const
  )[((build % 3) + 3) % 3] as [number, number];
  return MITE[name].shapes.map((s) =>
    s.role === "spot" && /^(far|near)\d$/.test(s.name) ? stretch(s, sx, 1) : stretch(s, sx, sy),
  );
}

/** The heap of nine: where each mite stands in mite lengths, its build, facing and pose. */
export const HEAP: readonly (readonly [number, number, number, 1 | -1, MitePose])[] = [
  [-1.15, -0.32, 0, 1, "walkA"],
  [-0.2, -0.42, 2, 1, "walkB"],
  [0.78, -0.3, 1, 1, "walkA"],
  [-1.5, 0.08, 1, 1, "walkB"],
  [-0.62, 0.02, 0, -1, "walkA"],
  [0.3, 0.06, 0, 1, "walkB"],
  [1.22, 0.1, 2, 1, "walkB"],
  [-0.95, 0.42, 2, 1, "walkA"],
  [0.0, 0.44, 1, 1, "walkA"],
];

/** The heap's one shadow, in mite lengths: under the whole heap, falling to the lower right. */
const HEAP_SHADOW = shadowPath(
  -1.9 * MITE_LONG,
  1.8 * MITE_LONG,
  0.3 * MITE_LONG,
  0.14 * MITE_LONG,
);

/**
 * The heap as one drawing: its bodies from the back row to the front, one shared outline round
 * them all and one shadow under them, with the middle of its front row at (x, y), `px` a mite.
 */
export function heapBodies(x: number, y: number, px: number, zoom = 1): Body[] {
  const k = px / MITE_LONG / (zoom || 1);
  const step = px / (zoom || 1);
  const shadow: Body = {
    shapes: [
      shape("shadow", "shadow", "shadow", HEAP_SHADOW, { face: 1 }),
      shape("shadowBack", "shadow", "shadow", HEAP_SHADOW, { face: -1 }),
    ],
    x,
    y,
    k,
    face: 1,
    seed: 0,
  };
  const bodies = [...HEAP]
    .sort((a, b) => a[1] - b[1])
    .map(
      ([mx, my, build, face, pose], i): Body => ({
        shapes: miteShapes(pose, build).filter((s) => s.role !== "shadow"),
        x: x + mx * step,
        y: y + my * step,
        k,
        face,
        seed: seedOf(i + 1, pose),
      }),
    );
  return [shadow, ...bodies];
}

// ---------------------------------------------------------------- drawing

/** How a monster is drawn: how awake (0 at rest to 2 awake), and whether in solid black. */
export interface Wake {
  readonly wake: number;
  readonly black?: boolean;
}

export const monsterLook = (w: Wake): Look => ({
  palette: MONSTER_PALETTE,
  wake: w.wake,
  ring: !w.black && w.wake >= 1.75 ? 1 : 0,
  black: w.black ?? false,
});

/**
 * Shapes drawn feet at (x, y), `px` on screen for `tall` sheet units, facing right for 1 and
 * left for -1, seeded by who is drawn and the pose's name.
 */
export function drawMonster(
  d: Draw,
  shapes: readonly Shape[],
  x: number,
  y: number,
  px: number,
  tall: number,
  face: 1 | -1,
  id: number,
  pose: string,
  w: Wake,
): void {
  const k = px / tall / (d.zoom || 1);
  const body: Body = { shapes, x, y, k, face, seed: seedOf(id, pose) };
  drawBodies(d, [body], monsterLook(w), px);
}

/** The heap of nine as one drawing, `px` a mite, the middle of its front row at (x, y). */
export function drawHeap(d: Draw, x: number, y: number, px: number, w: Wake): void {
  drawBodies(d, heapBodies(x, y, px, d.zoom), monsterLook(w), px);
}
