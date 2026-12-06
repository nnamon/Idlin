// The four mockup directions for #594, and their pages: two sheet pages at
// 240 px, the deck with fifteen aboard, and a landing at 40 px. Scenes
// `mock-a` to `mock-d`, one page a second.
//
//   A  open face, 3.5 heads: a stocky fighter, bare-faced under an open helm
//   B  closed helm, 4 heads: a knight, the face behind a visor slit
//   C  deep hood, 4.5 heads: a ranger, two eyes in the dark of the hood
//   D  crested helm, 5 heads: a tall hoplite, the face in the helm's T

import { GAIT_SECONDS } from "./city.ts";
import { countryScene } from "./countrydraw.ts";
import { deckCorners, drawTransitPlan, TRANSIT_TILE, TRANSIT_X, TRANSIT_Y } from "./deck.ts";
import type { Draw } from "./draw.ts";
import { lookOf } from "./figure.ts";
import { drawShaft, drawStone, drawSwing } from "./fx.ts";
import {
  type Body,
  BUILDS,
  type Build,
  type Direction,
  ellipse,
  figure,
  type HeadMaker,
  type Kit,
  measure,
  palette,
  type Q,
  S,
  type Stance,
  TALL,
  TIERS,
  type Tier,
  type Who,
} from "./mock-rig.ts";
import { drawPose, type Shape } from "./model.ts";
import {
  BRUTE_TALL,
  bruteShapes,
  drawHeap,
  drawMonster,
  HOUND_TALL,
  houndShapes,
} from "./monster-sheet.ts";
import { BRUTE_ELITE_PX, BRUTE_PX, HOUND_PX, LEADER, MITE_PX } from "./monster-sheets.ts";
import type { Scene } from "./scenes.ts";
import { drawCorners, drawFrameRule } from "./stage.ts";
import { drawTopCity, STATIONS, WALK_SPEED } from "./topcity.ts";

// ---------------------------------------------------------------- stances

/** Standing ready, by build. */
export const READY: Readonly<Record<Build, Stance>> = {
  // The blade up at guard over the shield.
  blade: {
    name: "guard",
    lean: 0.05,
    crouch: 0.07,
    footN: [0.4, 0],
    footF: [-0.34, 0],
    handN: [0.42, 0.42],
    handF: [0.6, 0.45],
    turn: 0.3,
    sweep: 0.1,
    shield: "front",
  },
  // The maul across the shoulders, the far hand loose.
  maul: {
    name: "on the shoulder",
    lean: -0.02,
    crouch: 0.04,
    footN: [0.3, 0],
    footF: [-0.28, 0],
    handN: [0.32, 0.62],
    handF: [0.15, 0.85],
    turn: -1.12,
    sweep: 0.1,
  },
  // The spear levelled at the front, side on.
  spear: {
    name: "levelled",
    lean: 0.1,
    crouch: 0.12,
    footN: [0.45, 0],
    footF: [-0.42, 0],
    handN: [0.05, 0.7],
    handF: [0, 0],
    turn: 1.4,
    both: 62,
    sweep: 0.15,
    side: 0.55,
  },
  // The bow in the front hand, an arrow on the string.
  bow: {
    name: "nocked",
    lean: 0,
    crouch: 0.04,
    footN: [0.3, 0],
    footF: [-0.28, 0],
    handN: [0.32, 0.55],
    handF: [0.95, 0.4],
    turn: 0.32,
    sweep: 0.1,
    side: 0.4,
  },
  // The sling going round at the side.
  sling: {
    name: "whirling",
    lean: 0.04,
    crouch: 0.06,
    footN: [0.32, 0],
    footF: [-0.3, 0],
    handN: [0.4, 0.45],
    handF: [0.55, 0.55],
    turn: 2.3,
    sweep: 0.15,
    whirl: true,
  },
  // A lit pot up in the near hand, more across the chest.
  pots: {
    name: "lit",
    lean: 0.02,
    crouch: 0.05,
    footN: [0.32, 0],
    footF: [-0.3, 0],
    handN: [0.4, -0.1],
    handF: [0.5, 0.55],
    turn: 0,
    sweep: 0.1,
  },
};

/** One action each: a swing, a shot or a throw. */
export const ACTION: Readonly<Record<Build, Stance>> = {
  blade: {
    name: "swing",
    lean: 0.3,
    tilt: 0.05,
    crouch: 0.16,
    footN: [0.62, 0],
    footF: [-0.55, 0],
    handN: [0.95, 0.0],
    handF: [0.3, 0.6],
    turn: 1.15,
    sweep: 0.55,
    shield: "front",
  },
  maul: {
    name: "overhead",
    lean: -0.2,
    crouch: 0.1,
    footN: [0.45, 0],
    footF: [-0.4, 0],
    handN: [0.15, -0.6],
    handF: [0, 0],
    turn: -0.3,
    both: -26,
    sweep: 0.45,
  },
  spear: {
    name: "thrust",
    lean: 0.32,
    crouch: 0.2,
    footN: [0.72, 0],
    footF: [-0.62, 0],
    handN: [0.85, 0.2],
    handF: [0, 0],
    turn: 1.52,
    both: 50,
    sweep: 0.6,
    side: 0.6,
  },
  bow: {
    name: "draw",
    lean: -0.04,
    crouch: 0.05,
    footN: [0.38, 0],
    footF: [-0.34, 0],
    handN: [-0.02, -0.4],
    handF: [1.0, -0.02],
    turn: 0,
    sweep: 0.15,
    drawn: true,
    side: 0.75,
  },
  sling: {
    name: "release",
    lean: 0.28,
    crouch: 0.12,
    footN: [0.6, 0],
    footF: [-0.5, 0.04],
    handN: [0.9, -0.35],
    handF: [-0.4, 0.55],
    turn: 1.25,
    sweep: 0.5,
    loose: true,
  },
  pots: {
    name: "throw",
    lean: 0.3,
    crouch: 0.12,
    footN: [0.6, 0],
    footF: [-0.5, 0.05],
    handN: [0.9, -0.45],
    handF: [-0.45, 0.5],
    turn: 0.9,
    sweep: 0.5,
    loose: true,
  },
};

// ---------------------------------------------------------------- the four directions

/** A head's path at h a half-head, from points in half-heads. */
const at = (h: number, pts: readonly Q[]): Q[] => pts.map(([x, y, c]) => [x * h, y * h, c] as Q);

const PROFILE: readonly Q[] = [
  [0.05, -1.0],
  [0.6, -0.8],
  [0.8, -0.3],
  [0.95, 0.02, true],
  [0.76, 0.16],
  [0.78, 0.42],
  [0.6, 0.84, true],
  [-0.05, 0.96, true],
  [-0.6, 0.62],
  [-0.84, 0.0],
  [-0.62, -0.76],
];
const BROW: readonly Q[] = [
  [0.2, -0.36, true],
  [0.86, -0.26, true],
  [0.8, -0.08, true],
  [0.32, -0.2, true],
];

/** A: open face. The face shows whole at every tier; the helm opens round it. */
const headA: HeadMaker = (H, tier) => {
  const h = H / 2;
  const out: Shape[] = [];
  if (tier === 1)
    out.push(
      S(
        "hair",
        "fill",
        "leatherShade",
        at(h, [
          [-0.78, -0.4],
          [-0.6, -1.12, true],
          [-0.25, -0.92],
          [0.02, -1.2, true],
          [0.28, -0.96],
          [0.6, -1.06, true],
          [0.66, -0.6],
          [0, -0.5],
        ]),
      ),
    );
  out.push(S("head", "fill", "skin", at(h, PROFILE), { line: true }));
  out.push(
    S(
      "jawShade",
      "fill",
      "skinShade",
      at(h, [
        [0.6, 0.84, true],
        [-0.05, 0.96, true],
        [-0.6, 0.62],
        [0.1, 0.6],
      ]),
      { glaze: true },
    ),
  );
  out.push(S("brow", "spot", "ink", at(h, BROW)));
  out.push(S("eye", "spot", "ink", ellipse(0.52 * h, -0.06 * h, 0.1 * h, 0.13 * h, 8)));
  out.push(
    S(
      "mouth",
      "form",
      "ink",
      at(h, [
        [0.5, 0.48],
        [0.74, 0.44],
      ]),
      { from: 96 },
    ),
  );
  if (tier === 1) {
    out.push(
      S(
        "tails",
        "fill",
        "hood",
        at(h, [
          [-0.78, -0.3, true],
          [-1.45, -0.12],
          [-1.95, 0.25, true],
          [-1.45, 0.08],
          [-1.25, 0.18],
          [-1.55, 0.6, true],
          [-0.9, 0.1],
        ]),
        { line: true },
      ),
      S(
        "band",
        "fill",
        "hood",
        at(h, [
          [-0.9, -0.05, true],
          [-0.78, -0.55],
          [0.66, -0.68, true],
          [0.76, -0.42, true],
          [-0.6, -0.26],
        ]),
        { line: true },
      ),
    );
    return out;
  }
  if (tier === 100)
    out.push(
      S(
        "plume",
        "fill",
        "hood",
        at(h, [
          [0.05, -1.05, true],
          [0.35, -1.6],
          [0.12, -2.15],
          [-0.5, -2.4],
          [-1.35, -2.15],
          [-1.95, -1.45],
          [-2.2, -0.55, true],
          [-1.65, -1.05],
          [-1.15, -1.42],
          [-0.6, -1.35],
          [-0.38, -1.05],
        ]),
        { line: true },
      ),
      S(
        "plumeShade",
        "fill",
        "hoodShade",
        at(h, [
          [-2.2, -0.55, true],
          [-1.65, -1.05],
          [-1.15, -1.42],
          [-0.6, -1.35],
          [-0.9, -1.7],
          [-1.6, -1.5],
        ]),
        { glaze: true, hatch: true },
      ),
    );
  else
    out.push(
      S(
        "comb",
        "fill",
        "hood",
        at(h, [
          [-0.72, -0.82, true],
          [-0.45, -1.32],
          [0.15, -1.42],
          [0.62, -1.05, true],
          [0.35, -0.98],
          [-0.05, -1.08],
          [-0.42, -1.0],
        ]),
        { line: true },
      ),
    );
  out.push(
    S(
      "helm",
      "fill",
      "steel",
      at(h, [
        [-0.98, 0.3, true],
        [-1.0, -0.38],
        [-0.68, -0.94],
        [0.02, -1.16],
        [0.68, -0.92],
        [0.9, -0.44, true],
        [0.3, -0.44],
        [-0.2, -0.36],
        [-0.6, 0.32, true],
      ]),
      { line: true },
    ),
    S(
      "cheek",
      "fill",
      "steel",
      at(h, [
        [-0.32, -0.42, true],
        [0.08, -0.42, true],
        [0.04, 0.42, true],
        [-0.18, 0.56, true],
        [-0.4, 0.1],
      ]),
      { line: true },
    ),
    S(
      "helmShade",
      "fill",
      "steelShade",
      at(h, [
        [-0.98, 0.34, true],
        [-1.0, -0.35],
        [-0.7, -0.2],
        [-0.55, 0.36, true],
      ]),
      { glaze: true, hatch: true },
    ),
  );
  if (tier === 100)
    out.push(
      S(
        "trim",
        "fill",
        "brass",
        at(h, [
          [-0.97, -0.22, true],
          [0.0, -0.58, true],
          [0.9, -0.44, true],
          [0.84, -0.3, true],
          [0.0, -0.42, true],
          [-0.95, -0.04, true],
        ]),
      ),
    );
  return out;
};

/** B: a closed helm at every tier, the face behind its slit. */
const headB: HeadMaker = (H, tier) => {
  const h = H / 2;
  const out: Shape[] = [];
  if (tier === 100)
    out.push(
      S(
        "wingBack",
        "fill",
        "hood",
        at(h, [
          [-0.35, -0.75, true],
          [-0.7, -1.5],
          [-1.05, -2.3, true],
          [-1.15, -1.85],
          [-1.45, -1.95, true],
          [-1.38, -1.42],
          [-1.7, -1.38, true],
          [-1.35, -0.95],
          [-0.85, -0.45, true],
        ]),
        { line: true },
      ),
    );
  out.push(
    S(
      "scarf",
      "fill",
      "hood",
      at(h, [
        [-0.75, 0.55],
        [0.75, 0.55],
        [0.82, 1.0, true],
        [-0.82, 1.0, true],
      ]),
      { line: true },
    ),
  );
  if (tier === 1) {
    out.push(
      S(
        "helm",
        "fill",
        "iron",
        at(h, [
          [-0.84, 0.78, true],
          [-0.92, -0.1],
          [-0.86, -0.98, true],
          [0.82, -1.04, true],
          [0.92, -0.1],
          [0.86, 0.74, true],
          [0, 0.84],
        ]),
        { line: true },
      ),
      S(
        "slit",
        "spot",
        "ink",
        at(h, [
          [0.12, -0.26, true],
          [0.94, -0.28, true],
          [0.94, -0.1, true],
          [0.12, -0.08, true],
        ]),
      ),
      S(
        "dent",
        "form",
        "ink",
        at(h, [
          [-0.4, -0.7],
          [-0.2, -0.5],
          [-0.35, -0.3],
        ]),
        { from: 96 },
      ),
    );
    return out;
  }
  out.push(
    S(
      "helm",
      "fill",
      "steel",
      at(h, [
        [-0.86, 0.82, true],
        [-0.96, 0.0],
        [-0.9, -0.82],
        [-0.5, -1.06, true],
        [0.55, -1.06, true],
        [0.92, -0.82],
        [1.0, 0.0],
        [0.92, 0.82, true],
        [0.0, 0.94],
      ]),
      { line: true },
    ),
    S(
      "helmShade",
      "fill",
      "steelShade",
      at(h, [
        [0.92, 0.82, true],
        [0.0, 0.94],
        [-0.86, 0.82, true],
        [-0.6, 0.55],
        [0.6, 0.5],
      ]),
      { glaze: true, hatch: true },
    ),
    S(
      "visor",
      "spot",
      "ink",
      at(h, [
        [0.05, -0.3, true],
        [1.02, -0.32, true],
        [1.02, -0.13, true],
        [0.66, -0.13, true],
        [0.66, 0.5, true],
        [0.52, 0.5, true],
        [0.52, -0.13, true],
        [0.05, -0.12, true],
      ]),
    ),
  );
  if (tier === 10)
    out.push(
      S(
        "torse",
        "fill",
        "hood",
        at(h, [
          [-0.62, -1.0, true],
          [0.64, -1.0, true],
          [0.7, -1.24],
          [0, -1.34],
          [-0.7, -1.24],
        ]),
        {
          line: true,
        },
      ),
    );
  else
    out.push(
      S(
        "crown",
        "fill",
        "brass",
        at(h, [
          [-0.64, -0.98, true],
          [-0.66, -1.32, true],
          [-0.4, -1.14, true],
          [-0.2, -1.4, true],
          [0, -1.14, true],
          [0.22, -1.4, true],
          [0.42, -1.14, true],
          [0.66, -1.32, true],
          [0.64, -0.98, true],
        ]),
        { line: true },
      ),
      S("glint", "fill", "glow", ellipse(0.78 * h, -0.22 * h, 0.12 * h, 0.06 * h, 8)),
      S(
        "wing",
        "fill",
        "hood",
        at(h, [
          [0.3, -0.8, true],
          [0.6, -1.45],
          [1.0, -2.05, true],
          [1.02, -1.65],
          [1.25, -1.62, true],
          [1.05, -1.15],
          [0.75, -0.62, true],
        ]),
        { line: true },
      ),
    );
  return out;
};

/** C: a deep hood at every tier, a dark face and two eyes. */
const headC: HeadMaker = (H, tier) => {
  const h = H / 2;
  const point = tier === 1 ? 1.15 : 1.5;
  const out: Shape[] = [
    S(
      "hood",
      "fill",
      "hood",
      at(h, [
        [-0.15, -1.18],
        [0.55, -1.02],
        [0.95, -0.45],
        [1.05, 0.2],
        [0.9, 0.88, true],
        [0.2, 1.0],
        [-0.65, 0.98],
        [-1.02, 0.42],
        [-1.08, -0.32],
        [-0.98, -0.9],
        [-1.0 - point * 0.4, -1.0 - point * 0.35, true],
        [-0.7, -1.2],
      ]),
      { line: true },
    ),
    S(
      "hoodShade",
      "fill",
      "hoodShade",
      at(h, [
        [0.9, 0.88, true],
        [0.2, 1.0],
        [-0.65, 0.98],
        [-0.85, 0.6],
        [-0.1, 0.7],
        [0.6, 0.6],
      ]),
      { glaze: true, hatch: true },
    ),
    S(
      "dark",
      "spot",
      "ink",
      at(h, [
        [0.22, -0.66],
        [0.8, -0.52],
        [1.0, 0.0],
        [0.88, 0.66, true],
        [0.4, 0.62],
        [0.18, 0.0],
      ]),
    ),
    // Narrow eyes slanted to a frown, so the hood reads as a fighter's and not a monk's.
    S(
      "eyeNear",
      "fill",
      tier === 100 ? "glow" : "eyeLight",
      at(h, [
        [0.56, -0.2, true],
        [0.9, -0.08, true],
        [0.84, 0.0, true],
        [0.56, -0.08, true],
      ]),
    ),
    S(
      "eyeFar",
      "fill",
      tier === 100 ? "glow" : "eyeLight",
      at(h, [
        [0.28, -0.08, true],
        [0.46, -0.18, true],
        [0.48, -0.08, true],
        [0.3, -0.0, true],
      ]),
    ),
  ];
  if (tier === 1)
    out.push(
      S(
        "rag",
        "fill",
        "cloth",
        at(h, [
          [0.2, 0.3, true],
          [1.0, 0.25, true],
          [0.95, 0.7, true],
          [0.25, 0.75, true],
        ]),
        { line: true },
      ),
    );
  if (tier === 100)
    out.push(
      S(
        "hornBack",
        "fill",
        "cloth",
        at(h, [
          [-0.35, -0.98, true],
          [-0.65, -1.5],
          [-0.5, -2.05, true],
          [-0.9, -1.65],
          [-0.95, -1.05, true],
        ]),
        { line: true },
      ),
      S(
        "horn",
        "fill",
        "cloth",
        at(h, [
          [0.3, -1.0, true],
          [0.55, -1.48],
          [0.42, -2.0, true],
          [0.82, -1.55],
          [0.78, -0.9, true],
        ]),
        { line: true },
      ),
      S(
        "circlet",
        "fill",
        "brass",
        at(h, [
          [-0.2, -0.95, true],
          [0.82, -0.6, true],
          [0.9, -0.44, true],
          [-0.15, -0.78, true],
        ]),
        { line: true },
      ),
    );
  return out;
};

/** D: the face in the helm's T, under a crest. Tier 1 shows the whole face under a nasal cap. */
const headD: HeadMaker = (H, tier) => {
  const h = H / 2;
  if (tier === 1)
    return [
      S("head", "fill", "skin", at(h, PROFILE), { line: true }),
      S("brow", "spot", "ink", at(h, BROW)),
      S("eye", "spot", "ink", ellipse(0.52 * h, -0.06 * h, 0.1 * h, 0.13 * h, 8)),
      S(
        "cap",
        "fill",
        "iron",
        at(h, [
          [-0.92, 0.05, true],
          [-0.88, -0.6],
          [-0.42, -1.04],
          [0.3, -1.06],
          [0.8, -0.62],
          [0.92, -0.28, true],
          [-0.2, -0.24],
          [-0.78, 0.1, true],
        ]),
        { line: true },
      ),
      S(
        "nasal",
        "fill",
        "iron",
        at(h, [
          [0.62, -0.34, true],
          [0.8, -0.34, true],
          [0.88, 0.14, true],
          [0.7, 0.14, true],
        ]),
        { line: true },
      ),
    ];
  const big = tier === 100 ? 1.3 : 1;
  const out: Shape[] = [
    S(
      "crest",
      "fill",
      "hood",
      at(h, [
        [0.5, -0.92, true],
        [0.62, -1.0 - 0.3 * big],
        [0.2, -1.0 - 0.65 * big],
        [-0.5, -1.0 - 0.72 * big],
        [-1.15, -1.0 - 0.4 * big],
        [-1.55 * big, -0.5 * big, true],
        [-1.0, -0.82],
        [-0.55, -1.02],
        [0, -1.08],
      ]),
      { line: true },
    ),
    S(
      "crestShade",
      "fill",
      "hoodShade",
      at(h, [
        [-1.55 * big, -0.5 * big, true],
        [-1.0, -0.82],
        [-0.55, -1.02],
        [-0.4, -1.0 - 0.4 * big],
        [-1.0, -1.0 - 0.2 * big],
      ]),
      { glaze: true, hatch: true },
    ),
    S(
      "helm",
      "fill",
      tier === 100 ? "brass" : "steel",
      at(h, [
        [-0.9, 0.92, true],
        [-1.02, 0.0],
        [-0.86, -0.76],
        [-0.3, -1.08],
        [0.42, -1.0],
        [0.86, -0.6],
        [0.98, -0.1],
        [0.92, 0.55],
        [0.6, 0.96, true],
        [0.0, 1.0],
      ]),
      { line: true },
    ),
    S(
      "helmShade",
      "fill",
      tier === 100 ? "brassShade" : "steelShade",
      at(h, [
        [0.6, 0.96, true],
        [0.0, 1.0],
        [-0.9, 0.92, true],
        [-0.7, 0.6],
        [0.2, 0.62],
      ]),
      { glaze: true, hatch: true },
    ),
    S(
      "face",
      "fill",
      "skin",
      at(h, [
        [0.28, -0.34, true],
        [1.0, -0.32, true],
        [1.0, 0.92, true],
        [0.8, 0.92, true],
        [0.72, -0.06, true],
        [0.28, -0.1, true],
      ]),
    ),
    S("eye", "spot", "ink", ellipse(0.58 * h, -0.22 * h, 0.12 * h, 0.08 * h, 8)),
  ];
  if (tier === 100)
    out.push(
      S(
        "brow",
        "fill",
        "steel",
        at(h, [
          [0.2, -0.36, true],
          [0.98, -0.34, true],
          [0.98, -0.5, true],
          [0.3, -0.62, true],
        ]),
        { line: true },
      ),
    );
  return out;
};

/** What each direction wears at each tier. */
const base: Kit = {
  chest: "cloak",
  tabard: 0,
  pauldron: 0,
  pauldronSlot: "steel",
  layered: false,
  cape: 0,
  capeW: 0,
  mantle: false,
  legs: "legs",
  boots: "leather",
  bracer: "",
  hands: "skin",
  skirt: "",
  belt: true,
  shield: 0,
  shieldShape: "round",
  weapon: 1,
  glow: false,
  pots: 0,
};

const kitA = (tier: Tier, build: Build): Kit =>
  tier === 1
    ? {
        ...base,
        pauldron: 0.7,
        pauldronSlot: "leather",
        bracer: "leather",
        shield: build === "blade" ? 1.0 : 0,
        weapon: 0.85,
        pots: build === "pots" ? 1 : 0,
      }
    : tier === 10
      ? {
          ...base,
          chest: "steel",
          tabard: 1,
          pauldron: 1.05,
          cape: 0.45,
          capeW: 40,
          bracer: "steel",
          boots: "iron",
          skirt: "leather",
          shield: build === "blade" ? 1.35 : 0,
          shieldShape: "heater",
          pots: build === "pots" ? 3 : 0,
        }
      : {
          ...base,
          chest: "steel",
          tabard: 2,
          pauldron: 1.35,
          layered: true,
          cape: 0.06,
          capeW: 80,
          bracer: "steel",
          hands: "steel",
          boots: "steel",
          legs: "steel",
          skirt: "steel",
          shield: build === "blade" ? 1.55 : 0,
          shieldShape: "kite",
          weapon: 1.2,
          glow: true,
          pots: build === "pots" ? 5 : 0,
        };

const kitB = (tier: Tier, build: Build): Kit =>
  tier === 1
    ? {
        ...base,
        chest: "cloth",
        tabard: 1,
        boots: "ink",
        shield: build === "blade" ? 1.1 : 0,
        shieldShape: "heater",
        weapon: 0.85,
        pots: build === "pots" ? 1 : 0,
      }
    : tier === 10
      ? {
          ...base,
          chest: "iron",
          tabard: 1,
          pauldron: 0.95,
          cape: 0.5,
          capeW: 36,
          bracer: "steel",
          boots: "iron",
          skirt: "iron",
          shield: build === "blade" ? 1.4 : 0,
          shieldShape: "heater",
          pots: build === "pots" ? 3 : 0,
        }
      : {
          ...base,
          chest: "steel",
          tabard: 1,
          pauldron: 1.4,
          layered: true,
          cape: 0.05,
          capeW: 90,
          bracer: "steel",
          hands: "steel",
          boots: "steel",
          legs: "steel",
          skirt: "steel",
          shield: build === "blade" ? 1.6 : 0,
          shieldShape: "kite",
          weapon: 1.25,
          glow: true,
          pots: build === "pots" ? 5 : 0,
        };

const kitC = (tier: Tier, build: Build): Kit =>
  tier === 1
    ? { ...base, shield: build === "blade" ? 0.9 : 0, weapon: 0.85, pots: build === "pots" ? 1 : 0 }
    : tier === 10
      ? {
          ...base,
          chest: "leather",
          tabard: 1,
          mantle: true,
          pauldron: 0.75,
          pauldronSlot: "leather",
          cape: 0.35,
          capeW: 50,
          bracer: "leather",
          shield: build === "blade" ? 1.1 : 0,
          pots: build === "pots" ? 3 : 0,
        }
      : {
          ...base,
          chest: "leather",
          tabard: 1,
          mantle: true,
          pauldron: 1.3,
          layered: true,
          cape: 0.02,
          capeW: 110,
          bracer: "steel",
          hands: "leather",
          legs: "leather",
          boots: "steel",
          shield: build === "blade" ? 1.3 : 0,
          weapon: 1.2,
          glow: true,
          pots: build === "pots" ? 5 : 0,
        };

const kitD = (tier: Tier, build: Build): Kit =>
  tier === 1
    ? {
        ...base,
        cape: 0.55,
        capeW: 30,
        shield: build === "blade" ? 1.25 : 0,
        weapon: 0.9,
        pots: build === "pots" ? 1 : 0,
      }
    : tier === 10
      ? {
          ...base,
          chest: "steel",
          skirt: "cloak",
          pauldron: 0.8,
          cape: 0.3,
          capeW: 60,
          legs: "leather",
          boots: "iron",
          bracer: "leather",
          shield: build === "blade" ? 1.7 : 0,
          pots: build === "pots" ? 3 : 0,
        }
      : {
          ...base,
          chest: "steel",
          skirt: "cloak",
          pauldron: 1.3,
          layered: true,
          cape: 0.02,
          capeW: 100,
          legs: "steel",
          boots: "steel",
          bracer: "steel",
          hands: "steel",
          shield: build === "blade" ? 1.9 : 0,
          weapon: 1.25,
          glow: true,
          pots: build === "pots" ? 5 : 0,
        };

export const DIRECTIONS: Readonly<Record<string, Direction>> = {
  a: { name: "A: open face, 3.5 heads", body: measure(3.5, 0.4, 1.5, 1.1), kit: kitA, head: headA },
  b: {
    name: "B: closed helm, 4 heads",
    body: measure(4, 0.43, 1.55, 1.05),
    kit: kitB,
    head: headB,
  },
  c: { name: "C: deep hood, 4.5 heads", body: measure(4.5, 0.46, 1.45), kit: kitC, head: headC },
  d: { name: "D: crested helm, 5 heads", body: measure(5, 0.48, 1.7), kit: kitD, head: headD },
};

// ---------------------------------------------------------------- drawing

const who = (id: number): Who => {
  const l = lookOf(id);
  return { id, cloak: l.cloak, hood: l.hood };
};

/** One mockup figure, feet at (x, y), `px` from its feet to the top of its head. */
export function drawMock(
  d: Draw,
  dir: Direction,
  w: Who,
  build: Build,
  tier: Tier,
  st: Stance,
  x: number,
  y: number,
  px: number,
  face: 1 | -1,
  black = false,
): void {
  const shapes = figure(dir, build, tier, st);
  drawPose(d, shapes, x, y, px, TALL, face, w.id * 31 + st.name.length, {
    palette: palette(w),
    black,
    washes: true,
  });
}

function label(d: Draw, s: string, x: number, y: number, size = 20): void {
  d.text(s, x, y, { face: "italic", size, align: 0.5, alpha: 0.7 });
}

const BIG = TALL;
const SMALL = 40;
/** Where each build stands on a 240 px row: the spear needs room ahead of it, the bow behind. */
const ROW_X: Readonly<Record<Build, number>> = {
  blade: 150,
  maul: 430,
  spear: 650,
  bow: 1080,
  sling: 1390,
  pots: 1680,
};

/** Page 1: the six builds standing ready at 240 px in colour, in black, and all of it at 40 px. */
function readyPage(d: Draw, dir: Direction): void {
  label(
    d,
    `${dir.name}: the six builds standing ready at 240 px, tier 10, then in black`,
    960,
    40,
    24,
  );
  BUILDS.forEach((b, i) => {
    const x = ROW_X[b];
    drawMock(d, dir, who(3 + i * 5), b, 10, READY[b], x, 330, BIG, 1);
    label(d, `${b}, ${READY[b].name}`, x, 362);
    drawMock(d, dir, who(3 + i * 5), b, 10, READY[b], x, 668, BIG, 1, true);
  });
  smallRows(d, dir, READY, 790, "standing ready");
}

/** The six builds at each tier at 40 px: colour, black, and facing left on a wood's wash. */
function smallRows(
  d: Draw,
  dir: Direction,
  set: Readonly<Record<Build, Stance>>,
  y0: number,
  what: string,
): void {
  label(
    d,
    `at 40 px, ${what}: each build at tier 1, 10 and 100, in colour, in black, and facing left on a wood's wash`,
    960,
    y0 - 70,
  );
  d.fill(d.box(40, y0 + 95, 1880, y0 + 190), 0x98b47e, 0.45);
  BUILDS.forEach((b, i) => {
    TIERS.forEach((t, j) => {
      const x = 90 + (i * 3 + j) * 100 + (b === "spear" ? 0 : 0);
      const w = who(40 + i * 3 + j);
      drawMock(d, dir, w, b, t, set[b], x, y0, SMALL, 1);
      drawMock(d, dir, w, b, t, set[b], x, y0 + 70, SMALL, 1, true);
      drawMock(d, dir, w, b, t, set[b], x + 30, y0 + 165, SMALL, -1);
    });
  });
}

/** Page 2: the six in action, the blade at tier 1, 10 and 100 in colour and black, and 40 px. */
function actionPage(d: Draw, dir: Direction): void {
  label(
    d,
    `${dir.name}: one action each at 240 px (tier 10), and the blade at hour 1, 10 and 100`,
    960,
    40,
    24,
  );
  const xs: Readonly<Record<Build, number>> = {
    blade: 130,
    maul: 450,
    spear: 640,
    bow: 1100,
    sling: 1390,
    pots: 1690,
  };
  BUILDS.forEach((b, i) => {
    drawMock(d, dir, who(3 + i * 5), b, 10, ACTION[b], xs[b], 365, BIG, 1);
    label(d, `${b}, ${ACTION[b].name}`, xs[b], 395);
  });
  TIERS.forEach((t, j) => {
    const x = 150 + j * 300;
    drawMock(d, dir, who(7), "blade", t, READY.blade, x, 690, BIG, 1);
    label(d, `hour ${t}`, x, 722);
    drawMock(d, dir, who(7), "blade", t, READY.blade, 1060 + j * 300, 690, BIG, 1, true);
  });
  // The same citizen's maul and bow at the three tiers at 80 px, in a row under the blade.
  label(
    d,
    "the same citizen at hour 1, 10 and 100 at 80 px: maul, spear, bow, sling, pots; and the six actions at 40 px",
    960,
    760,
  );
  (["maul", "spear", "bow", "sling", "pots"] as const).forEach((b, i) => {
    TIERS.forEach((t, j) => {
      const x = 80 + i * 300 + j * 82 + (b === "spear" ? -20 : 0);
      drawMock(d, dir, who(7), b, t, READY[b], x, 900, 80, 1);
    });
  });
  BUILDS.forEach((b, i) => {
    TIERS.forEach((t, j) => {
      const x = 100 + (i * 3 + j) * 100;
      drawMock(d, dir, who(60 + i * 3 + j), b, t, ACTION[b], x, 1020, SMALL, j === 1 ? -1 : 1);
    });
  });
}

/** Fifteen aboard: who, build, tier, and whether they are in action. */
const CREW: readonly [number, Build, Tier, boolean][] = [
  [1, "pots", 10, false],
  [2, "maul", 100, false],
  [3, "blade", 10, false],
  [4, "bow", 1, false],
  [5, "spear", 10, false],
  [6, "sling", 10, false],
  [7, "blade", 100, false],
  [8, "bow", 10, true],
  [9, "maul", 1, false],
  [10, "spear", 100, false],
  [11, "blade", 1, false],
  [12, "pots", 100, false],
  [13, "bow", 100, false],
  [14, "sling", 1, false],
  [15, "blade", 10, true],
];

/** The deck in transit as deck.ts draws it, with the fifteen drawn from the mockup. */
function deckPage(d: Draw, dir: Direction, t: number): void {
  const crowd = CREW.map(([id]) => lookOf(id));
  const city = {
    ox: TRANSIT_X,
    oy: TRANSIT_Y,
    T: TRANSIT_TILE,
    t,
    gait: t / GAIT_SECONDS,
    walk: 1,
    settle: 0,
    ramp: 0,
    rampSide: 1 as const,
    detail: 1,
    size: 120,
    crew: [],
    lantern: 0,
    more: (P: (x: number, y: number, z: number) => [number, number], H: number) =>
      CREW.map(([id, build, tier, acting], i) => {
        const s = STATIONS[i];
        const spot = s && s.z <= 0 ? s : { x: 3.9, y: 1.6, face: -1 };
        // The gunners stand clear of their guns, inboard.
        const x = spot.x < -6 ? -6.0 : spot.x > 6 ? 6.0 : spot.x;
        return {
          y: spot.y,
          draw: () => {
            const [fx, fy] = P(x, spot.y, H);
            const st = acting ? ACTION[build] : READY[build];
            drawMock(d, dir, who(id), build, tier, st, fx, fy, 120, spot.face >= 0 ? 1 : -1);
          },
        };
      }),
  };
  drawTransitPlan(d, city.ox, city.oy, city.T, t * WALK_SPEED, 1);
  drawTopCity(d, city);
  drawCorners(d, deckCorners(crowd, 15, t));
  drawFrameRule(d);
}

/** A fight on the landing: citizens round a pack, at 40 px. */
interface Fighter {
  readonly id: number;
  readonly build: Build;
  readonly tier: Tier;
  readonly act: boolean;
  readonly x: number;
  readonly y: number;
  readonly face: 1 | -1;
}

/** Fifteen out on the landing in four fights, on four sides of the city. */
const FIGHTERS: readonly Fighter[] = [
  // Upper left: three hounds and their leader.
  { id: 1, build: "blade", tier: 10, act: true, x: 395, y: 300, face: 1 },
  { id: 2, build: "spear", tier: 1, act: false, x: 360, y: 345, face: 1 },
  { id: 3, build: "bow", tier: 10, act: true, x: 362, y: 250, face: 1 },
  { id: 4, build: "maul", tier: 100, act: false, x: 470, y: 380, face: 1 },
  // Upper right: a brute.
  { id: 5, build: "maul", tier: 10, act: true, x: 1500, y: 300, face: -1 },
  { id: 6, build: "sling", tier: 10, act: true, x: 1590, y: 250, face: -1 },
  { id: 7, build: "blade", tier: 100, act: false, x: 1545, y: 360, face: -1 },
  // Lower left: the mites' heap and a hound.
  { id: 8, build: "pots", tier: 10, act: true, x: 390, y: 790, face: 1 },
  { id: 9, build: "blade", tier: 1, act: false, x: 470, y: 830, face: 1 },
  { id: 10, build: "spear", tier: 100, act: true, x: 455, y: 760, face: 1 },
  { id: 11, build: "bow", tier: 1, act: false, x: 360, y: 845, face: 1 },
  // Lower right: the brute's elite and two hounds.
  { id: 12, build: "blade", tier: 10, act: true, x: 1420, y: 800, face: 1 },
  { id: 13, build: "bow", tier: 100, act: true, x: 1340, y: 760, face: 1 },
  { id: 14, build: "pots", tier: 100, act: false, x: 1375, y: 860, face: 1 },
  { id: 15, build: "sling", tier: 1, act: false, x: 1440, y: 880, face: 1 },
];

/** Where each fight is moved to on the landing, off the river and clear of the city. */
const GROUP_AT: readonly (readonly [number, number])[] = [
  [175, 175],
  [0, 0],
  [215, -10],
  [0, 0],
];

/** The fight of each fighter and each monster call, by where it stands before the move. */
const groupOf = (x: number, y: number): number => (y < 600 ? (x < 960 ? 0 : 1) : x < 960 ? 2 : 3);

/** The landing, with every fight moved to its place. */
function landingMoved(d: Draw, dir: Direction, land: Scene): void {
  land.draw(d, 2);
  for (let g = 0; g < 4; g++) drawGroup(d, dir, g);
}

/**
 * One fight: its monsters, the blows and shots in the air, then its citizens (a monster is never
 * drawn over a citizen). Everything is moved by the fight's offset by hand: the effects lay some of
 * their marks straight on the surface, past the transform.
 */
function drawGroup(d: Draw, dir: Direction, g: number): void {
  const [ox, oy] = GROUP_AT[g] as readonly [number, number];
  const awake = { wake: 2 };
  const c = (id: number): number => lookOf(id).cloak;
  const hound = (
    pose: Parameters<typeof houndShapes>[0],
    build: number,
    x: number,
    y: number,
    id: number,
    leader = false,
  ): void =>
    drawMonster(
      d,
      houndShapes(pose, build, leader ? { leader: true } : {}),
      x + ox,
      y + oy,
      HOUND_PX * (leader ? LEADER : 1),
      HOUND_TALL,
      -1,
      id,
      pose,
      awake,
    );
  if (g === 0) {
    hound("lunge", 0, 450, 300, 201);
    hound("stalk", 1, 520, 335, 202);
    hound("stand", 2, 560, 285, 203, true);
    hound("walkContact", 1, 520, 395, 204);
  } else if (g === 1) {
    drawMonster(
      d,
      bruteShapes("rear"),
      1440 + ox,
      320 + oy,
      BRUTE_PX,
      BRUTE_TALL,
      1,
      205,
      "rear",
      awake,
    );
  } else if (g === 2) {
    drawHeap(d, 530 + ox, 805 + oy, MITE_PX, awake);
    hound("lunge", 2, 520, 860, 206);
  } else {
    drawMonster(
      d,
      bruteShapes("contact", { elite: true }),
      1520 + ox,
      830 + oy,
      BRUTE_ELITE_PX,
      BRUTE_TALL,
      -1,
      207,
      "contact",
      awake,
    );
    hound("stalk", 0, 1490, 760, 208);
    hound("walkUp", 2, 1500, 900, 209);
  }
  if (g === 0) {
    drawSwing(d, 418 + ox, 282 + oy, 22, -0.3, 2.2, 0.05, c(1), 11);
    drawShaft(d, 400 + ox, 262 + oy, 24, 1, 0.12, c(3), false, 14);
  } else if (g === 1) {
    drawSwing(d, 1478 + ox, 288 + oy, 24, Math.PI + 0.4, -2.2, 0.08, c(5), 12);
    drawStone(d, 1530 + ox, 280 + oy, 24);
  } else if (g === 3) {
    drawSwing(d, 1444 + ox, 790 + oy, 22, -0.4, 2.1, 0.04, c(12), 13);
    drawShaft(d, 1420 + ox, 762 + oy, 26, 1, 0.05, c(13), false, 15);
  }
  for (const f of FIGHTERS) {
    if (groupOf(f.x, f.y) !== g) continue;
    const st = f.act ? ACTION[f.build] : READY[f.build];
    drawMock(d, dir, who(f.id), f.build, f.tier, st, f.x + ox, f.y + oy, SMALL, f.face);
  }
}

export function mockScene(key: string): Scene {
  const dir = DIRECTIONS[key] ?? (DIRECTIONS.a as Direction);
  const land = countryScene("Medium");
  return {
    duration: 4,
    paper: { pale: 0.5 },
    draw(d: Draw, t: number): void {
      const page = Math.floor(t);
      if (page === 0) readyPage(d, dir);
      else if (page === 1) actionPage(d, dir);
      else if (page === 2) deckPage(d, dir, 2.2);
      else landingMoved(d, dir, land);
    },
  };
}

export type { Body };
