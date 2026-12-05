// Mockup hack for #543 (not for main): the citizen's model sheet. Feet at the
// origin, facing right, 200 units from the feet to the top of the head and
// two and a half heads tall, so a 40 px citizen has a head 15 px across. Hats
// sit on the `head` anchor at the head's centre; tools in the `hand` anchor,
// grip at the origin, blade up.

import { checkKind, type Pose, type Shape, shape } from "./model.ts";

/** Sheet units from the feet to the top of the head. */
export const CITIZEN_TALL = 200;
/** The box a citizen's sheet is drawn in, hat included. */
export const CITIZEN_BOX = 260;

/** An arm from shoulder to wrist through the elbow, `w` across, as a closed path. */
function arm(sx: number, sy: number, ex: number, ey: number, hx: number, hy: number, w: number): string {
  const n = (ax: number, ay: number, bx: number, by: number): [number, number] => {
    const l = Math.hypot(bx - ax, by - ay) || 1;
    return [-(by - ay) / l, (bx - ax) / l];
  };
  const [ux, uy] = n(sx, sy, ex, ey);
  const [lx, ly] = n(ex, ey, hx, hy);
  const mx = (ux + lx) / 2;
  const my = (uy + ly) / 2;
  const h = w / 2;
  const p = (x: number, y: number, c = false): string => `${x.toFixed(1)} ${y.toFixed(1)}${c ? "!" : ""}`;
  return [
    p(sx + ux * h, sy + uy * h),
    p(ex + mx * h, ey + my * h),
    p(hx + lx * h, hy + ly * h, true),
    p(hx - lx * h, hy - ly * h, true),
    p(ex - mx * h, ey - my * h),
    p(sx - ux * h, sy - uy * h),
    p(sx - (ey - sy) * 0.12, sy - 10),
  ].join(",");
}

interface Frame {
  head: [number, number];
  tilt: number;
  cloak: string;
  shade: string;
  near: string;
  far: string;
  /** Shoulder, elbow and hand of the near arm and the far arm. */
  armN: [number, number, number, number, number, number];
  armF: [number, number, number, number, number, number];
  /** The tool in the near hand: its turn, and the shape it is drawn after. */
  tool: [number, string];
}

function pose(f: Frame): Pose {
  const [hx, hy] = f.head;
  const [nsx, nsy, nex, ney, nhx, nhy] = f.armN;
  const [fsx, fsy, fex, fey, fhx, fhy] = f.armF;
  const shapes: Shape[] = [
    shape("farArm", "fill", "farSleeve", arm(fsx, fsy, fex, fey, fhx, fhy, 17)),
    shape("farHand", "fill", "skin", `c ${fhx} ${fhy} 10 10`),
    shape("farLeg", "spot", "ink", f.far),
    shape("nearLeg", "spot", "ink", f.near),
    shape("cloak", "fill", "cloak", f.cloak, { line: true }),
    shape("shade", "fill", "cloakShade", f.shade),
    shape("head", "fill", "skin", `c ${hx} ${hy} 39 14`, { line: true }),
    shape("eye", "spot", "ink", `c ${hx + 20} ${hy + 1} 6.5 8 8`),
    shape("nearArm", "fill", "cloak", arm(nsx, nsy, nex, ney, nhx, nhy, 18), { line: true }),
    shape("nearHand", "fill", "skin", `c ${nhx} ${nhy} 11 10`, { line: true }),
  ];
  return {
    shapes,
    anchors: {
      head: [hx, hy, f.tilt, "head"],
      hand: [nhx, nhy, f.tool[0], f.tool[1]],
    },
  };
}

export const CITIZEN: Readonly<Record<"stand" | "walk" | "coil" | "strike", Pose>> = {
  stand: pose({
    head: [6, -160],
    tilt: 0,
    cloak: "20 -126, 32 -116, 38 -96, 48 -38!, 6 -32, -42 -37!, -36 -92, -28 -117, -10 -127",
    shade: "38 -96, 48 -38!, 6 -32, 12 -58, 28 -90",
    near: "6 -42!, 22 -42!, 22 -12, 34 -9, 38 0!, 6 0!",
    far: "-34 -42!, -18 -42!, -18 -12, -8 -9, -5 0!, -34 0!",
    armN: [20, -112, 36, -92, 44, -74],
    armF: [-22, -112, -34, -92, -36, -72],
    tool: [0.32, "nearArm"],
  }),
  walk: pose({
    head: [16, -157],
    tilt: 0.1,
    cloak: "30 -124, 42 -113, 46 -92, 54 -40!, 8 -36, -58 -46!, -40 -88, -18 -116, 0 -126",
    shade: "46 -92, 54 -40!, 8 -36, 16 -62, 34 -88",
    near: "10 -44!, 26 -44!, 42 -14, 54 -10, 58 0!, 28 0!",
    far: "-24 -44!, -8 -44!, -18 -14, -8 -8, -6 0!, -34 -2!",
    armN: [32, -110, 46, -92, 40, -112],
    armF: [-10, -112, 18, -98, 34, -86],
    tool: [-0.85, "nearArm"],
  }),
  coil: pose({
    head: [-4, -150],
    tilt: -0.22,
    cloak: "10 -116, 24 -108, 34 -88, 52 -34!, 6 -28, -50 -32!, -46 -80, -34 -108, -20 -118",
    shade: "34 -88, 52 -34!, 6 -28, 14 -54, 26 -82",
    near: "12 -38!, 28 -38!, 46 -12, 58 -9, 62 0!, 32 0!",
    far: "-38 -38!, -22 -38!, -34 -12, -24 -9, -20 0!, -52 0!",
    armN: [-14, -104, -46, -118, -62, -152],
    armF: [-24, -104, 16, -98, 50, -104],
    tool: [-0.75, "farHand"],
  }),
  strike: pose({
    head: [34, -146],
    tilt: 0.3,
    cloak: "46 -112, 56 -98, 58 -76, 54 -34!, 8 -36, -66 -54!, -34 -88, -2 -114, 18 -122",
    shade: "58 -76, 54 -34!, 8 -36, 18 -58, 40 -76",
    near: "16 -40!, 32 -40!, 62 -14, 74 -10, 78 0!, 48 0!",
    far: "-16 -42!, 0 -42!, -36 -10, -28 -5, -26 0!, -58 -2!",
    armN: [42, -104, 66, -92, 90, -80],
    armF: [-2, -108, -14, -92, -22, -78],
    tool: [1.85, "nearArm"],
  }),
};
checkKind("citizen", CITIZEN);

/** The four hats on the head's centre, a head 39 across: pointed, cap, brimmed, cowl. */
export const HATS: readonly (readonly Shape[])[] = [
  [
    shape("crown", "fill", "hat", "-30 -26!, 28 -32!, 18 -62, 2 -88, -38 -118!, -22 -84, -30 -52"),
    shape("band", "fill", "hatShade", "-31 -26!, 29 -32!, 26 -46!, -30 -40!"),
    shape("brim", "fill", "hat", "c 2 -28 56 10 8"),
  ],
  [
    shape("cap", "fill", "hat", "-42 -12!, 44 -14!, 42 -42, 14 -60, -24 -54, -42 -32"),
    shape("peak", "fill", "hatShade", "30 -22!, 74 -16!, 70 -6!, 30 -8!"),
    shape("bob", "fill", "hatShade", "c 6 -64 10 10"),
  ],
  [
    shape("hatBrim", "fill", "hat", "c 2 -24 66 12 8"),
    shape("crown", "fill", "hat", "-30 -26!, 34 -28!, 34 -64, 24 -76!, -22 -72!, -32 -60"),
    shape("band", "fill", "hatShade", "-31 -28!, 34 -30!, 34 -42!, -31 -40!"),
  ],
  [
    shape(
      "cowl",
      "fill",
      "hat",
      "-24 40!, -46 12, -54 -22, -76 -44!, -42 -48, -8 -54, 28 -46, 46 -22!, 22 -30, 2 -34, -16 -24, -22 2, -12 38!",
    ),
    shape("fold", "fill", "hatShade", "-24 40!, -46 12, -54 -22, -76 -44!, -50 -24, -38 6, -30 40!"),
  ],
];

/** Tools, grip at the origin, pointing up. */
export const TOOLS: Readonly<Record<string, readonly Shape[]>> = {
  blade: [
    shape("blade", "fill", "steel", "-7 -10!, 7 -10!, 7 -78, 0 -94!, -7 -78"),
    shape("guard", "spot", "ink", "-17 -6!, 17 -6!, 17 -14!, -17 -14!"),
    shape("grip", "spot", "ink", "-5 14!, 5 14!, 5 -6!, -5 -6!"),
  ],
  bow: [
    shape("bow", "fill", "wood", "-4 -70!, 10 -60, 18 0, 10 60, -4 70!, 2 58, 8 0, 2 -58"),
    shape("string", "form", "ink", "-3 -68, -10 0, -3 68"),
    shape("grip", "spot", "ink", "6 -10!, 18 -10!, 18 10!, 6 10!"),
  ],
  pot: [
    shape("pot", "fill", "iron", "c 0 -26 22 12"),
    shape("lip", "spot", "ink", "-12 -50!, 12 -50!, 10 -42!, -10 -42!"),
    shape("flame", "fill", "flame", "-6 -50!, 6 -50!, 10 -62, 0 -80!, -8 -62"),
  ],
  sling: [
    shape("cord", "form", "ink", "0 0, -6 -30, -2 -56"),
    shape("pouch", "fill", "leather", "c -2 -62 12 10"),
  ],
};
