// Mockups for #594: the citizen as an ARPG hero, in four directions. Not a
// model sheet. Each figure is put together from a pose (where the hips,
// hands and feet go) and a kit (what it wears and holds), and comes out as
// the same kind of shape list the sheets store, drawn by model.ts. The art
// director picks a direction from the stills; the one picked gets drawn
// properly as a sheet afterwards, so none of this is meant to last.
//
// Sheet units as citizen-sheet.ts has them: feet at the origin, facing
// right, 200 units from the feet to the top of the head. Helms, plumes and
// weapons stand above that.

import { INK, shade } from "./draw.ts";
import type { Role, Shape, ShapeMore } from "./model.ts";

export const TALL = 200;

export type Build = "blade" | "maul" | "spear" | "bow" | "sling" | "pots";
export const BUILDS: readonly Build[] = ["blade", "maul", "spear", "bow", "sling", "pots"];
export type Tier = 1 | 10 | 100;
export const TIERS: readonly Tier[] = [1, 10, 100];

export type Pt = readonly [number, number];
/** A point on a path, and whether it is a sharp corner. */
export type Q = readonly [number, number, boolean?];

export function S(
  name: string,
  role: Role,
  slot: string,
  pts: readonly Q[],
  more: ShapeMore = {},
): Shape {
  const flat: number[] = [];
  const corners: boolean[] = [];
  for (const [x, y, c] of pts) {
    flat.push(x, y);
    corners.push(c === true);
  }
  return { name, role, slot, pts: flat, corners, ...more };
}

export const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
export const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k];
export const mixP = (a: Pt, b: Pt, t: number): Pt => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];
const hyp = (a: Pt): number => Math.hypot(a[0], a[1]) || 1e-6;
export const unit = (a: Pt): Pt => mul(a, 1 / hyp(a));
/** Turned a right angle clockwise on screen: up becomes forward (right). */
export const cw = (a: Pt): Pt => [-a[1], a[0]];
/** The way "up" points after a turn: 0 up, a quarter turn forward, a half turn down. */
export const dirOf = (turn: number): Pt => [Math.sin(turn), -Math.cos(turn)];

/** Points drawn with "up" as their axis, turned by `turn` and put at `at`. */
export function place(local: readonly Q[], at: Pt, turn: number): Q[] {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return local.map(([x, y, k]) => [at[0] + x * c - y * s, at[1] + x * s + y * c, k] as Q);
}

export function ellipse(cx: number, cy: number, rx: number, ry: number, n = 12, turn = 0): Q[] {
  const out: Q[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    out.push([Math.cos(a) * rx, Math.sin(a) * ry]);
  }
  return place(out, [cx, cy], turn);
}

/** Two bones from `a` toward `t`: the joint between them, and where the end gets to. */
export function ik(a: Pt, t: Pt, l1: number, l2: number, bend: 1 | -1): [Pt, Pt] {
  const d0 = sub(t, a);
  const d = hyp(d0);
  const u = unit(d0);
  const dd = Math.min(d, l1 + l2 - 0.5);
  const end = add(a, mul(u, dd));
  const x = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const p = cw(u);
  return [add(add(a, mul(u, x)), mul(p, h * bend)), end];
}

/** A limb from `a` through `b` to `c` as a closed shape, with rounded ends. */
export function limb(a: Pt, b: Pt, c: Pt, wa: number, wb: number, wc: number): Q[] {
  const u1 = unit(sub(b, a));
  const u2 = unit(sub(c, b));
  const n1 = cw(u1);
  const n2 = cw(u2);
  let m: Pt = mul(add(n1, n2), 0.5);
  const bend = hyp(m);
  if (bend < 0.7) m = mul(m, 0.7 / Math.max(bend, 1e-6));
  const p = (q: Pt): Q => [q[0], q[1]];
  return [
    p(add(a, mul(n1, wa / 2))),
    p(add(b, mul(m, wb / 2))),
    p(add(c, mul(n2, wc / 2))),
    p(add(c, mul(u2, wc * 0.45))),
    p(sub(c, mul(n2, wc / 2))),
    p(sub(b, mul(m, wb / 2))),
    p(sub(a, mul(n1, wa / 2))),
    p(sub(a, mul(u1, wa * 0.4))),
  ];
}

// ---------------------------------------------------------------- the body

export interface Body {
  readonly heads: number;
  /** A head's height. */
  readonly H: number;
  readonly shoulderY: number;
  readonly hipH: number;
  readonly torso: number;
  readonly upper: number;
  readonly fore: number;
  readonly thigh: number;
  readonly shin: number;
  readonly ankle: number;
  readonly sw: number;
  readonly armW: number;
  readonly legW: number;
}

/**
 * The measures of a body `heads` tall, its hips at `legFrac` of its height and its shoulders
 * `swH` heads across. Limbs are never thinner than a 40 px citizen can show (15 units is 3 px).
 */
export function measure(heads: number, legFrac: number, swH: number, bulk = 1): Body {
  const H = TALL / heads;
  const shoulderY = -TALL + H * 1.18;
  const hipH = TALL * legFrac;
  const torso = -shoulderY - hipH;
  const seg = torso * 0.74;
  const ankle = 12;
  return {
    heads,
    H,
    shoulderY,
    hipH,
    torso,
    upper: seg,
    fore: seg,
    thigh: (hipH - ankle) / 2,
    shin: (hipH - ankle) / 2,
    ankle,
    sw: swH * H,
    armW: Math.max(17, 0.3 * H) * bulk,
    legW: Math.max(19, 0.36 * H) * bulk,
  };
}

/** Where a figure's hands, feet and weapon go. Hands are from their shoulder in arm lengths. */
export interface Stance {
  readonly name: string;
  readonly lean: number;
  readonly tilt?: number;
  /** How far the hips drop, as a share of the leg. */
  readonly crouch: number;
  /** Feet from under the hips, in leg lengths, and how far each is off the ground. */
  readonly footN: readonly [number, number];
  readonly footF: readonly [number, number];
  readonly handN: Pt;
  readonly handF: Pt;
  /** The weapon's turn in the near hand. */
  readonly turn: number;
  /** For a weapon held in both hands: the far hand this far along it from the near hand. */
  readonly both?: number;
  /** The cape's sweep back, 0 hanging. */
  readonly sweep: number;
  /** The shield on the far arm: in front of the body, or slung at its side. */
  readonly shield?: "front" | "side";
  /** The bow: drawn back to the near hand, or held. */
  readonly drawn?: boolean;
  /** The sling's stone or the pot gone from the hand. */
  readonly loose?: boolean;
  /** The sling going round the hand. */
  readonly whirl?: boolean;
  /** How far the body is turned side on: 0 three-quarters, 1 in profile. */
  readonly side?: number;
}

/** What a figure wears, for one direction at one tier. */
export interface Kit {
  /** The chest's slot. */
  readonly chest: string;
  /** 0 none, 1 to the hips, 2 to the knees. */
  readonly tabard: 0 | 1 | 2;
  /** The pauldron's size, 0 for none, and its slot; layered adds a second plate and a trim. */
  readonly pauldron: number;
  readonly pauldronSlot: string;
  readonly layered: boolean;
  /** The cape's hem: 0 none, else its height from the ground as a share of the leg. */
  readonly cape: number;
  readonly capeW: number;
  /** A mantle over the shoulders in the hood's colour. */
  readonly mantle: boolean;
  readonly legs: string;
  readonly boots: string;
  /** The forearm's guard: "" for none. */
  readonly bracer: string;
  readonly hands: string;
  readonly skirt: string;
  readonly belt: boolean;
  /** The shield's size against the head, 0 for none. Only a blade carries one. */
  readonly shield: number;
  readonly shieldShape: "round" | "kite" | "heater";
  /** The weapon's size against its tier 10 drawing, and whether its edge glows. */
  readonly weapon: number;
  readonly glow: boolean;
  /** Pots across the chest, for the thrower. */
  readonly pots: number;
}

/** A figure's head, with its face, helm or hood, laid on the head's middle, upright. */
export type HeadMaker = (H: number, tier: Tier, build: Build) => Shape[];

export interface Who {
  readonly id: number;
  readonly cloak: number;
  readonly hood: number;
}

export function palette(who: Who): Record<string, number> {
  return {
    cloak: who.cloak,
    cloakShade: shade(who.cloak, 0.24),
    cloakDeep: shade(who.cloak, 0.4),
    hood: who.hood,
    hoodShade: shade(who.hood, 0.3),
    mark: shade(who.hood, 0.35),
    skin: 0xf2dcc0,
    skinShade: 0xd9b996,
    steel: 0xb4b9bb,
    steelShade: 0x868c90,
    iron: 0x7d756c,
    ironShade: 0x5e574f,
    leather: 0x9a7350,
    leatherShade: 0x775739,
    cloth: 0xcdbb98,
    brassShade: 0xa87c30,
    clothShade: 0xae9b78,
    legs: 0x6d5f55,
    wood: 0x9c7048,
    brass: 0xd8a446,
    glow: 0xf7d35a,
    flame: 0xe8a23a,
    dark: 0x2f2621,
    eyeLight: 0xf5e7b0,
    shadow: 0x4a4038,
    ink: INK,
  };
}

// ---------------------------------------------------------------- weapons

/** A weapon's drawings with the grip at the origin, pointing up. */
function sword(k: number, glow: boolean, tier: Tier): Shape[] {
  const L = 104 * k;
  const w = (tier === 1 ? 12 : 15) * Math.sqrt(k);
  const g = tier === 1 ? 26 : 38 * Math.sqrt(k);
  const out: Shape[] = [
    S(
      "blade",
      "fill",
      "steel",
      [
        [-w / 2, -10, true],
        [w / 2, -10, true],
        [w / 2 + (tier === 1 ? 2 : 0), -L * 0.7],
        [w / 2, -L + w * 1.3],
        [0, -L, true],
        [-w / 2, -L + w * 1.3],
        [-w / 2, -L * 0.6],
      ],
      { line: true },
    ),
  ];
  if (glow)
    out.push(
      S("edge", "fill", "glow", [
        [w / 2 - 5, -16, true],
        [w / 2 - 0.5, -16, true],
        [w / 2 - 0.5, -L + w * 1.3],
        [0, -L + 2, true],
        [w / 2 - 5, -L + w * 1.6],
      ]),
    );
  out.push(
    S(
      "fuller",
      "form",
      "ink",
      [
        [0, -18],
        [0, -L * 0.72],
      ],
      { from: 96 },
    ),
  );
  out.push(
    S(
      "guard",
      "fill",
      tier === 100 ? "brass" : "iron",
      tier === 100
        ? [
            [-g / 2 - 4, -18, true],
            [-g / 2, -10],
            [g / 2, -10],
            [g / 2 + 4, -18, true],
            [g / 2 + 2, -4],
            [-g / 2 - 2, -4],
          ]
        : [
            [-g / 2, -11, true],
            [g / 2, -11, true],
            [g / 2, -3, true],
            [-g / 2, -3, true],
          ],
      { line: true },
    ),
  );
  out.push(
    S("grip", "spot", "ink", [
      [-4, -4, true],
      [4, -4, true],
      [4, 15, true],
      [-4, 15, true],
    ]),
  );
  out.push(S("pommel", "fill", tier === 100 ? "brass" : "iron", ellipse(0, 19, 6.5, 6.5, 8)));
  return out;
}

function maul(k: number, glow: boolean, tier: Tier): Shape[] {
  const L = 128 * k;
  const hw = (tier === 1 ? 38 : 52) * k;
  const hh = (tier === 1 ? 30 : 36) * k;
  const head = tier === 1 ? "wood" : "iron";
  const out: Shape[] = [
    S(
      "haft",
      "fill",
      "wood",
      [
        [-5, 32, true],
        [5, 32, true],
        [5, -L, true],
        [-5, -L, true],
      ],
      { line: true },
    ),
    S(
      "head",
      "fill",
      head,
      [
        [-hw / 2, -L + hh / 2, true],
        [hw / 2, -L + hh / 2, true],
        [hw / 2 + 4, -L, true],
        [hw / 2, -L - hh / 2, true],
        [-hw / 2, -L - hh / 2, true],
        [-hw / 2 - 4, -L, true],
      ],
      { line: true },
    ),
  ];
  if (tier !== 1)
    out.push(
      S("band", "fill", tier === 100 ? "brass" : "ironShade", [
        [-6, -L + hh / 2, true],
        [6, -L + hh / 2, true],
        [6, -L - hh / 2, true],
        [-6, -L - hh / 2, true],
      ]),
    );
  if (tier === 100) {
    out.push(
      S(
        "spike",
        "fill",
        "iron",
        [
          [-8, -L - hh / 2 + 1, true],
          [8, -L - hh / 2 + 1, true],
          [0, -L - hh / 2 - 24, true],
        ],
        {
          line: true,
        },
      ),
    );
    if (glow)
      out.push(
        S("runes", "fill", "glow", [
          [hw / 2 - 9, -L + hh / 2 - 5, true],
          [hw / 2 - 3, -L + hh / 2 - 5, true],
          [hw / 2 - 3, -L - hh / 2 + 5, true],
          [hw / 2 - 9, -L - hh / 2 + 5, true],
        ]),
      );
  }
  out.push(
    S("wrap", "spot", "ink", [
      [-5.5, 6, true],
      [5.5, 6, true],
      [5.5, 30, true],
      [-5.5, 30, true],
    ]),
  );
  return out;
}

function spear(k: number, glow: boolean, tier: Tier): Shape[] {
  const L = 168 * k;
  const hl = (tier === 1 ? 30 : 40) * k;
  const hw = (tier === 1 ? 13 : 17) * k;
  const out: Shape[] = [
    S(
      "shaft",
      "fill",
      "wood",
      [
        [-4.5, 64, true],
        [4.5, 64, true],
        [4.5, -L, true],
        [-4.5, -L, true],
      ],
      { line: true },
    ),
  ];
  if (tier !== 1)
    out.push(
      S(
        "tassel",
        "fill",
        "hood",
        [
          [-4, -L + 2, true],
          [4, -L + 2, true],
          [-10, -L + 30],
          [-22, -L + 44, true],
          [-14, -L + 22],
        ],
        { line: true },
      ),
    );
  out.push(
    S(
      "point",
      "fill",
      "steel",
      tier === 100
        ? [
            [-5, -L + 2, true],
            [-hw, -L - 6, true],
            [-5, -L - 10],
            [-hw / 2, -L - hl * 0.5],
            [0, -L - hl, true],
            [hw / 2, -L - hl * 0.5],
            [5, -L - 10],
            [hw, -L - 6, true],
            [5, -L + 2, true],
          ]
        : [
            [-4, -L + 2, true],
            [4, -L + 2, true],
            [hw / 2, -L - hl * 0.35],
            [0, -L - hl, true],
            [-hw / 2, -L - hl * 0.35],
          ],
      { line: true },
    ),
  );
  if (glow)
    out.push(
      S("edge", "fill", "glow", [
        [0.5, -L - 12, true],
        [hw / 2 - 3, -L - hl * 0.5],
        [0.5, -L - hl + 4, true],
      ]),
    );
  return out;
}

/** The bow: grip at the origin, its limbs up and down, belly forward. `pull` draws the string back. */
function bow(k: number, glow: boolean, tier: Tier, pull: number): Shape[] {
  const h = 84 * k;
  const b = 18 * k;
  const bend = pull > 0 ? 6 : 0;
  const recurve = tier === 1 ? 0 : 8 * k;
  const out: Shape[] = [
    S(
      "bow",
      "fill",
      tier === 100 ? "dark" : "wood",
      [
        [-6 - bend + recurve, -h, true],
        [6 - bend, -h * 0.82],
        [b + 2, 0],
        [6 - bend, h * 0.82],
        [-6 - bend + recurve, h, true],
        [-2 - bend, h * 0.78],
        [b - 7, 0],
        [-2 - bend, -h * 0.78],
      ],
      { line: true },
    ),
    S("string", "form", "ink", [
      [-5 - bend + recurve, -h + 3],
      [-8 - pull, 0],
      [-5 - bend + recurve, h - 3],
    ]),
    S("grip", "fill", tier === 100 ? "brass" : "leather", [
      [b - 8, -11, true],
      [b + 4, -11, true],
      [b + 4, 11, true],
      [b - 8, 11, true],
    ]),
  ];
  if (glow)
    out.push(
      S("edge", "fill", "glow", [
        [b - 4, -20, true],
        [6 - bend, -h * 0.7],
        [b - 4, -h * 0.3],
      ]),
      S("edge2", "fill", "glow", [
        [b - 4, 20, true],
        [6 - bend, h * 0.7],
        [b - 4, h * 0.3],
      ]),
    );
  return out;
}

/** The arrow on the string, from the near hand forward past the bow. */
function arrow(from: Pt, to: Pt): Shape[] {
  const u = unit(sub(to, from));
  const n = cw(u);
  const tip = add(to, mul(u, 26));
  const q = (p: Pt): Q => [p[0], p[1], true];
  return [
    S(
      "shaft",
      "fill",
      "wood",
      [
        q(add(from, mul(n, 3))),
        q(add(to, mul(n, 3))),
        q(sub(to, mul(n, 3))),
        q(sub(from, mul(n, 3))),
      ],
      { line: true },
    ),
    S("head", "fill", "steel", [q(add(to, mul(n, 8))), q(tip), q(sub(to, mul(n, 8)))]),
    S("fletch", "fill", "hood", [
      q(add(from, mul(n, 8))),
      q(add(from, mul(u, 22))),
      q(sub(from, mul(n, 8))),
    ]),
  ];
}

function pot(r: number, tier: Tier): Shape[] {
  return [
    S("pot", "fill", tier === 100 ? "dark" : "iron", ellipse(0, 0, r, r, 12), { line: true }),
    S("hoop", "fill", tier === 100 ? "brass" : "ironShade", [
      [-r * 0.95, -2, true],
      [r * 0.95, -2, true],
      [r * 0.95, 3, true],
      [-r * 0.95, 3, true],
    ]),
    S("lip", "spot", "ink", [
      [-r * 0.45, -r - 4, true],
      [r * 0.45, -r - 4, true],
      [r * 0.4, -r + 2, true],
      [-r * 0.4, -r + 2, true],
    ]),
    S("flame", "fill", "flame", [
      [-r * 0.4, -r - 4, true],
      [r * 0.4, -r - 4, true],
      [r * 0.6, -r - 14],
      [0, -r - 28, true],
      [-r * 0.5, -r - 14],
    ]),
  ];
}

// ---------------------------------------------------------------- the figure

export interface Direction {
  readonly name: string;
  readonly body: Body;
  readonly kit: (tier: Tier, build: Build) => Kit;
  readonly head: HeadMaker;
}

/**
 * The figure's shapes in a stance, back to front: shadow, cape, far leg, far arm, near leg,
 * skirt, chest, tabard, shield in front, head, weapon, near arm, pauldron, near hand.
 */
export function figure(dir: Direction, build: Build, tier: Tier, st: Stance): Shape[] {
  const B = dir.body;
  // Turned side on, the shoulders and the chest show narrower.
  const SW = B.sw * (1 - 0.45 * (st.side ?? 0));
  const kit = dir.kit(tier, build);
  const leg = B.thigh + B.shin;
  const L = B.upper + B.fore;
  // The hips: dropped by the crouch, and no higher than both feet can reach.
  const fN: Pt = [st.footN[0] * leg, -st.footN[1] * leg];
  const fF: Pt = [st.footF[0] * leg, -st.footF[1] * leg];
  const reach = (f: Pt): number => {
    const dx = f[0];
    const r = leg - 1;
    return Math.sqrt(Math.max(0, r * r - dx * dx)) + B.ankle - f[1];
  };
  const hipY = -Math.min(B.hipH * (1 - st.crouch), reach(fN), reach(fF));
  const hip: Pt = [0, hipY];
  const up = dirOf(st.lean);
  const fwd = cw(up);
  const sC = add(hip, mul(up, B.torso));
  const sN = add(sC, mul(fwd, SW / 2));
  const sF = sub(sC, mul(fwd, SW / 2));
  const tilt = st.lean + (st.tilt ?? 0);
  const headC = add(sC, mul(dirOf(tilt), B.H * 0.62 + B.H * 0.12));
  const hN = add(hip, mul(fwd, SW * 0.16));
  const hF = sub(hip, mul(fwd, SW * 0.16));

  // Legs to the ankles.
  const aN: Pt = [fN[0], fN[1] - B.ankle];
  const aF: Pt = [fF[0], fF[1] - B.ankle];
  const [kN, eN] = ik(hN, aN, B.thigh, B.shin, -1);
  const [kF, eF] = ik(hF, aF, B.thigh, B.shin, -1);

  // Hands, and the weapon's way.
  const wdir = dirOf(st.turn);
  const handN0 = add(sN, mul(st.handN, L));
  const [elN, handN] = ik(sN, handN0, B.upper, B.fore, 1);
  const handF0 = st.both !== undefined ? add(handN, mul(wdir, st.both)) : add(sF, mul(st.handF, L));
  const [elF, handF] = ik(sF, handF0, B.upper, B.fore, 1);

  const out: Shape[] = [];
  const W = B.legW;
  // The shadow on the ground under the feet, both facings.
  const x0 = Math.min(fN[0], fF[0], 0) - W * 0.8;
  const x1 = Math.max(fN[0], fF[0], 0) + W * 1.2;
  const shadow = (dx: number): Q[] => [
    [x0 - 2, -2],
    [x1, -3],
    [x1 + dx, 16],
    [x0 + dx, 18],
  ];
  out.push(S("shadow", "shadow", "shadow", shadow(40), { face: 1 }));
  out.push(S("shadowBack", "shadow", "shadow", shadow(-40), { face: -1 }));

  // The cape, behind everything, hung from the shoulders and swept back.
  if (kit.cape > 0) {
    const hem = -leg * kit.cape;
    const back = -(SW * 0.5 + kit.capeW * 0.5 + st.sweep * 60);
    const front = SW * 0.12;
    const lift = st.sweep * 30;
    const top = add(sC, mul(up, 6));
    const midY = (top[1] + hem) / 2;
    const cape: Q[] = [
      [sN[0] - 4, sN[1] - 6],
      [front + hip[0], midY],
      [front + hip[0] + 4, hem],
      [front * 0.3 + back * 0.25, hem - 10 - lift * 0.3],
      [back * 0.55, hem + 2 - lift * 0.6],
      [back * 0.85, hem - 12 - lift * 0.8],
      [back, hem - lift, true],
      [back * 0.78 + sF[0] * 0.2, midY - lift * 0.4],
      [sF[0] - 10, sF[1] + 4],
      [sF[0] + 2, sF[1] - 8],
    ];
    out.push(S("cape", "fill", "cloak", cape));
    out.push(
      S(
        "capeFold",
        "fill",
        "cloakShade",
        [
          [back * 0.35, midY, true],
          [back * 0.55, hem + 2 - lift * 0.6, true],
          [back * 0.85, hem - 12 - lift * 0.8, true],
          [back * 0.7, midY + 10],
        ],
        { glaze: true, hatch: true },
      ),
    );
  }

  // The far leg and its boot.
  const legShape = (name: string, h: Pt, k: Pt, e: Pt): Shape =>
    S(name, "fill", kit.legs, limb(h, k, e, W * 1.15, W, W * 0.86), { line: true });
  const boot = (name: string, e: Pt, f: Pt): Shape => {
    const w = W * 0.62;
    const cuff = tier === 1 ? 8 : 16;
    const toe = f[0] + W * 1.05;
    return S(
      name,
      kit.boots === "ink" ? "spot" : "fill",
      kit.boots,
      [
        [e[0] - w, e[1] - cuff, true],
        [e[0] + w, e[1] - cuff, true],
        [e[0] + w, f[1] - 9],
        [toe, f[1] - 6],
        [toe + 2, f[1], true],
        [e[0] - w - 2, f[1], true],
      ],
      kit.boots === "ink" ? {} : { line: true },
    );
  };
  const footOf = (e: Pt, f: Pt): Pt => [e[0], Math.max(f[1], e[1] + B.ankle)];
  out.push(legShape("farLeg", hF, kF, eF));
  out.push(boot("farBoot", eF, footOf(eF, fF)));

  // The far pauldron, behind the chest.
  const pauldron = (name: string, at: Pt, flip: number, elbow: Pt): Shape[] => {
    // It caps the shoulder on the side away from the upper arm, so it rides up with a raised arm
    // and stays off the face.
    const u = unit(sub(elbow, at));
    const turn = 0.6 * Math.atan2(-u[0], u[1]) + 0.4 * st.lean + flip * 0.15;
    if (kit.pauldron <= 0) return [];
    const r = B.sw * 0.25 * kit.pauldron;
    const c = add(at, mul(up, r * 0.15));
    const plate: Q[] = place(
      [
        [-r * 1.05, r * 0.55, true],
        [-r * 0.95, -r * 0.25],
        [0, -r * 0.8],
        [r * 0.95, -r * 0.25],
        [r * 1.05, r * 0.55, true],
        [0, r * 0.3],
      ],
      c,
      turn,
    );
    const shapes = [S(name, "fill", kit.pauldronSlot, plate, { line: true })];
    if (kit.layered) {
      const lame: Q[] = place(
        [
          [-r * 1.1, r * 0.95, true],
          [-r, r * 0.35],
          [0, r * 0.05],
          [r, r * 0.35],
          [r * 1.1, r * 0.95, true],
          [0, r * 0.7],
        ],
        c,
        turn,
      );
      shapes.unshift(S(`${name}Lame`, "fill", kit.pauldronSlot, lame, { line: true }));
      shapes.push(
        S(
          `${name}Trim`,
          "fill",
          "brass",
          place(
            [
              [-r * 0.98, -r * 0.18, true],
              [0, -r * 0.72, true],
              [r * 0.98, -r * 0.18, true],
              [r * 0.9, -r * 0.02, true],
              [0, -r * 0.52, true],
              [-r * 0.9, -r * 0.02, true],
            ],
            c,
            turn,
          ),
        ),
      );
    }
    return shapes;
  };
  out.push(...pauldron("farPauldron", sF, -1, elF));

  // The far arm; its hand now unless the weapon or the bow is in it.
  const armSlot = kit.chest === "steel" && tier === 100 ? "steel" : "legs";
  out.push(
    S(
      "farArm",
      "fill",
      armSlot === "steel" ? "steelShade" : "cloakDeep",
      limb(sF, elF, handF, B.armW * 1.2, B.armW * 0.95, B.armW * 0.78),
    ),
  );
  const fistR = B.armW * 0.5;
  // Bare hands at tier 1, gloves or gauntlets after.
  const handSlot = tier === 1 ? "skin" : kit.hands === "skin" ? "leather" : kit.hands;
  const farHand = S("farHand", "fill", handSlot, ellipse(handF[0], handF[1], fistR, fistR, 10), {
    line: true,
  });
  const holdsFar = st.both !== undefined || build === "bow";
  if (!holdsFar && st.shield !== "front") out.push(farHand);

  // The near leg.
  out.push(legShape("nearLeg", hN, kN, eN));
  out.push(boot("nearBoot", eN, footOf(eN, fN)));

  // The skirt over the hips.
  const waist = add(hip, mul(up, B.torso * 0.14));
  if (kit.skirt) {
    const drop = B.thigh * 0.4;
    out.push(
      S(
        "skirt",
        "fill",
        kit.skirt,
        [
          [...add(waist, mul(fwd, SW * 0.29)), true] as Q,
          [...add(add(hip, mul(fwd, SW * 0.36)), mul(up, -drop)), true] as Q,
          [...add(hip, mul(up, -drop - 3))] as Q,
          [...add(sub(hip, mul(fwd, SW * 0.36)), mul(up, -drop)), true] as Q,
          [...sub(waist, mul(fwd, SW * 0.29)), true] as Q,
        ],
        { line: true },
      ),
    );
  }

  // The chest: shoulders to hips, narrow at the waist.
  const q = (p: Pt, c = false): Q => [p[0], p[1], c];
  const chest: Q[] = [
    q(add(sN, mul(up, 4))),
    q(add(sN, mul(fwd, 3))),
    q(add(add(hip, mul(up, B.torso * 0.45)), mul(fwd, SW * 0.32))),
    q(add(hip, mul(fwd, SW * 0.28)), true),
    q(sub(hip, mul(fwd, SW * 0.28)), true),
    q(sub(add(hip, mul(up, B.torso * 0.45)), mul(fwd, SW * 0.32))),
    q(sub(sF, mul(fwd, 3))),
    q(add(sF, mul(up, 4))),
    q(add(sC, mul(up, 8))),
  ];
  out.push(S("chest", "fill", kit.chest, chest, { line: true }));
  const shadeSlot = `${kit.chest}Shade`;
  out.push(
    S(
      "chestShade",
      "fill",
      shadeSlot,
      [
        q(add(sN, mul(fwd, 3)), true),
        q(add(add(hip, mul(up, B.torso * 0.45)), mul(fwd, SW * 0.32))),
        q(add(hip, mul(fwd, SW * 0.28)), true),
        q(add(hip, mul(fwd, SW * 0.12)), true),
        q(add(add(hip, mul(up, B.torso * 0.5)), mul(fwd, SW * 0.2))),
      ],
      { glaze: true, hatch: true, face: 1 },
    ),
  );
  out.push(
    S(
      "chestShadeBack",
      "fill",
      shadeSlot,
      [
        q(sub(sF, mul(fwd, 3)), true),
        q(sub(add(hip, mul(up, B.torso * 0.45)), mul(fwd, SW * 0.32))),
        q(sub(hip, mul(fwd, SW * 0.28)), true),
        q(sub(hip, mul(fwd, SW * 0.12)), true),
        q(sub(add(hip, mul(up, B.torso * 0.5)), mul(fwd, SW * 0.2))),
      ],
      { glaze: true, hatch: true, face: -1 },
    ),
  );

  // The tabard down the front, in the cloak's colour, with the mark from the deck size.
  if (kit.tabard) {
    const top = add(sC, mul(up, -B.torso * 0.12));
    // Its length down the body: to the upper thigh, or to above the knee.
    const len = B.torso * 0.88 + (kit.tabard === 2 ? B.thigh * 0.75 : B.thigh * 0.4);
    const w0 = SW * 0.3;
    const w1 = SW * 0.3;
    const base = add(top, mul(up, -len));
    const c = add(fwd, [0, 0]);
    const off = mul(c, SW * 0.06);
    out.push(
      S(
        "tabard",
        "fill",
        "cloak",
        [
          q(add(add(top, off), mul(fwd, w0)), true),
          q(add(add(base, off), mul(fwd, w1)), true),
          q(add(add(base, off), mul(up, 6))),
          q(sub(add(base, off), mul(fwd, w1)), true),
          q(sub(add(top, off), mul(fwd, w0)), true),
        ],
        { line: true },
      ),
    );
    out.push(
      S(
        "tabardShade",
        "fill",
        "cloakShade",
        [
          q(add(add(top, off), mul(fwd, w0)), true),
          q(add(add(base, off), mul(fwd, w1)), true),
          q(add(add(base, off), mul(fwd, w1 * 0.35)), true),
          q(add(add(top, off), mul(fwd, w0 * 0.4)), true),
        ],
        { glaze: true, hatch: true },
      ),
    );
    const mc = add(add(top, off), mul(up, -len * 0.3));
    out.push(
      S(
        "mark",
        "fill",
        "hood",
        place(
          [
            [0, -12, true],
            [9, 0, true],
            [0, 12, true],
            [-9, 0, true],
          ],
          mc,
          st.lean,
        ),
      ),
    );
  }

  // A mantle over the shoulders.
  if (kit.mantle) {
    const m = SW * 0.62;
    const deep = B.torso * 0.5;
    out.push(
      S(
        "mantle",
        "fill",
        "hood",
        [
          q(add(sC, mul(up, 10))),
          q(add(add(sN, mul(fwd, 8)), mul(up, 2))),
          q(add(add(sC, mul(fwd, m)), mul(up, -deep * 0.8)), true),
          q(add(add(sC, mul(fwd, m * 0.45)), mul(up, -deep * 0.95))),
          q(add(sC, mul(up, -deep)), true),
          q(add(sub(sC, mul(fwd, m * 0.45)), mul(up, -deep * 0.95))),
          q(add(sub(sC, mul(fwd, m)), mul(up, -deep * 0.8)), true),
          q(add(sub(sF, mul(fwd, 8)), mul(up, 2))),
        ],
        { line: true },
      ),
    );
    out.push(
      S(
        "mantleShade",
        "fill",
        "hoodShade",
        [
          q(add(add(sC, mul(fwd, m)), mul(up, -deep * 0.8)), true),
          q(add(add(sC, mul(fwd, m * 0.45)), mul(up, -deep * 0.95))),
          q(add(sC, mul(up, -deep)), true),
          q(add(add(sC, mul(fwd, m * 0.35)), mul(up, -deep * 0.5)), true),
        ],
        { glaze: true, hatch: true },
      ),
    );
  }

  // The belt, and the thrower's pots on a strap across the chest.
  if (kit.belt)
    out.push(
      S(
        "belt",
        "fill",
        "leather",
        [
          q(add(add(hip, mul(up, B.torso * 0.24)), mul(fwd, SW * 0.3)), true),
          q(add(add(hip, mul(up, B.torso * 0.1)), mul(fwd, SW * 0.29)), true),
          q(sub(add(hip, mul(up, B.torso * 0.1)), mul(fwd, SW * 0.29)), true),
          q(sub(add(hip, mul(up, B.torso * 0.24)), mul(fwd, SW * 0.3)), true),
        ],
        { line: true },
      ),
      S(
        "buckle",
        "fill",
        tier === 100 ? "brass" : "iron",
        ellipse(...add(add(hip, mul(up, B.torso * 0.17)), mul(fwd, SW * 0.1)), 5, 5, 8),
        {
          line: true,
        },
      ),
    );
  if (kit.pots > 0) {
    const a = add(sN, mul(up, -4));
    const b = add(hip, mul(fwd, -SW * 0.3));
    out.push(
      S(
        "strap",
        "fill",
        "leather",
        [
          q(add(a, [-4, -4]), true),
          q(add(a, [5, 3]), true),
          q(add(b, [5, 3]), true),
          q(add(b, [-4, -4]), true),
        ],
        { line: true },
      ),
    );
    for (let i = 0; i < kit.pots; i++) {
      const p = mixP(a, b, 0.2 + (0.65 * i) / Math.max(1, kit.pots - 1));
      out.push(S(`belted${i}`, "fill", "iron", ellipse(p[0], p[1], 8, 8, 8), { line: true }));
    }
  }

  // The shield in front of the body.
  const shieldShapes = (at: Pt, turn: number): Shape[] => {
    if (kit.shield <= 0) return [];
    const r = B.H * kit.shield * 0.42;
    const pts: Q[] =
      kit.shieldShape === "round"
        ? ellipse(0, 0, r * 0.82, r, 16)
        : kit.shieldShape === "kite"
          ? [
              [-r * 0.75, -r * 0.85, true],
              [0, -r * 1.0],
              [r * 0.75, -r * 0.85, true],
              [r * 0.62, r * 0.1],
              [0, r * 1.35, true],
              [-r * 0.62, r * 0.1],
            ]
          : [
              [-r * 0.7, -r * 0.8, true],
              [r * 0.7, -r * 0.8, true],
              [r * 0.66, r * 0.15],
              [0, r * 0.95, true],
              [-r * 0.66, r * 0.15],
            ];
    const shapes = [
      S("shield", "fill", tier === 1 ? "wood" : "hood", place(pts, at, turn), { line: true }),
    ];
    if (tier !== 1) {
      const inner = pts.map(
        ([x, y, c]) => [x * 0.55, y * 0.55 + (kit.shieldShape === "round" ? 0 : -r * 0.05), c] as Q,
      );
      shapes.push(
        S("shieldField", "fill", tier === 100 ? "cloak" : "hoodShade", place(inner, at, turn), {
          glaze: tier !== 100,
          line: tier === 100,
        }),
      );
    }
    shapes.push(
      S(
        "boss",
        "fill",
        tier === 100 ? "brass" : "iron",
        ellipse(at[0], at[1], r * 0.2, r * 0.2, 10),
        { line: true },
      ),
    );
    return shapes;
  };

  // The head.
  const head = dir.head(B.H, tier, build).map((s) => ({
    ...s,
    pts: place(
      Array.from(
        { length: s.pts.length / 2 },
        (_, i) => [s.pts[i * 2] as number, s.pts[i * 2 + 1] as number] as Q,
      ),
      headC,
      tilt,
    ).flatMap(([x, y]) => [x, y]),
  }));

  // The weapon and what goes with it.
  const k = kit.weapon;
  const turned = (shapes: Shape[], at: Pt, turn: number): Shape[] =>
    shapes.map((s) => ({
      ...s,
      pts: place(
        Array.from(
          { length: s.pts.length / 2 },
          (_, i) => [s.pts[i * 2] as number, s.pts[i * 2 + 1] as number] as Q,
        ),
        at,
        turn,
      ).flatMap(([x, y]) => [x, y]),
    }));
  const weapon: Shape[] = [];
  const front: Shape[] = [];
  if (build === "blade") weapon.push(...turned(sword(k, kit.glow, tier), handN, st.turn));
  else if (build === "maul") weapon.push(...turned(maul(k, kit.glow, tier), handN, st.turn));
  else if (build === "spear") weapon.push(...turned(spear(k, kit.glow, tier), handN, st.turn));
  else if (build === "bow") {
    const pull = st.drawn ? Math.max(0, handF[0] - handN[0] - 14) : 0;
    front.push(...turned(bow(k, kit.glow, tier, pull), handF, st.turn));
    if (st.drawn) front.push(...arrow(handN, add(handF, [16, 0])));
  } else if (build === "sling") {
    const r = 62 * k;
    const a0 = st.turn - Math.PI / 2;
    const pouch: Pt = st.whirl
      ? [handN[0] + Math.cos(a0) * r, handN[1] + Math.sin(a0) * r * 0.5]
      : add(handN, mul(dirOf(st.turn), r));
    weapon.push(S("cord", "form", "ink", [q(handN), q(mixP(handN, pouch, 0.5)), q(pouch)]));
    weapon.push(
      S("pouch", "fill", "leather", ellipse(pouch[0], pouch[1], 12, 9, 10, st.turn), {
        line: true,
      }),
    );
    const stone = st.loose ? add(handN, mul(dirOf(st.turn), r * 1.5)) : pouch;
    weapon.push(S("stone", "spot", "ink", ellipse(stone[0], stone[1] - 1, 6, 6, 8)));
    if (st.whirl) {
      // The whirl's path round the hand, as a line behind the pouch.
      const arc: Q[] = [];
      for (let i = 0; i <= 9; i++) {
        const a = a0 - 0.35 - i * 0.5;
        arc.push([handN[0] + Math.cos(a) * r, handN[1] + Math.sin(a) * r * 0.5]);
      }
      weapon.unshift(S("whirl", "form", "ink", arc));
    }
  } else if (build === "pots") {
    const r = tier === 100 ? 15 : 13;
    const at = st.loose ? add(handN, mul(dirOf(st.turn), 50)) : add(handN, [0, -r - 2]);
    weapon.push(...turned(pot(r, tier), at, st.loose ? 0.6 : 0.15));
  }

  const nearArm = S(
    "nearArm",
    "fill",
    armSlot === "steel" ? "steel" : "cloakShade",
    limb(sN, elN, handN, B.armW * 1.2, B.armW * 0.95, B.armW * 0.78),
    { line: true },
  );
  const bracer: Shape[] = kit.bracer
    ? [
        S(
          "bracer",
          "fill",
          kit.bracer,
          limb(
            mixP(elN, handN, 0.25),
            mixP(elN, handN, 0.55),
            mixP(elN, handN, 0.85),
            B.armW * 1.12,
            B.armW * 1.1,
            B.armW * 1.05,
          ).slice(0, 8),
          { line: true },
        ),
      ]
    : [];
  const nearHand = S("nearHand", "fill", handSlot, ellipse(handN[0], handN[1], fistR, fistR, 10), {
    line: true,
  });

  // Shield in front of the chest, then the head, then the weapon.
  if (st.shield === "front") {
    out.push(...shieldShapes(handF, st.lean + 0.08));
    out.push(farHand);
  } else if (st.shield === "side" && kit.shield > 0) {
    // Slung on the back, its rim showing behind the far shoulder.
  }
  const weaponBehind = build === "maul" && !st.loose && st.both === undefined;
  if (weaponBehind) out.push(...weapon);
  out.push(...head);
  if (!weaponBehind) out.push(...weapon);
  out.push(...front);
  if (holdsFar) out.push(farHand);
  out.push(nearArm, ...bracer);
  out.push(...pauldron("nearPauldron", sN, 1, elN));
  out.push(nearHand);
  return out;
}
