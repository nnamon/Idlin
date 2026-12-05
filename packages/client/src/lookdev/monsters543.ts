// Mockup hack for #543 (not for main): the monsters' model sheets. Feet at
// the origin, facing right. A hound stands 120 units at the shoulder, a brute
// 210 to the top of its mane, a mite is 100 long. Legs are spot black, each
// at least 2 px across at landing size; bridges close the gaps between legs
// that are too narrow for the ring.

import { checkKind, type Pose, type Shape, shape } from "./model.ts";

export const HOUND_SHOULDER = 120;
export const HOUND_BOX = 230;
export const BRUTE_TALL = 210;
export const BRUTE_BOX = 240;
export const MITE_LONG = 100;
export const MITE_BOX = 110;

export const MONSTER_PALETTE: Readonly<Record<string, number>> = {
  hide: 0x9a948a,
  hideShade: 0x77716a,
  paper: 0xf1e6cd,
  ink: 0x2f2621,
};

interface HoundFrame {
  farFore: string;
  farHind: string;
  tail: string;
  farEar: string;
  nearFore: string;
  nearHind: string;
  frontBridge: string;
  hindBridge: string;
  torso: string;
  shade: string;
  mane: string;
  head: string;
  jaw: string;
  mouth: string;
  teeth: string;
  nearEar: string;
  eye: string;
}

const houndPose = (f: HoundFrame): Pose => ({
  shapes: [
    shape("farFore", "spot", "ink", f.farFore),
    shape("farHind", "spot", "ink", f.farHind),
    shape("tail", "fill", "hide", f.tail),
    shape("farEar", "fill", "hideShade", f.farEar),
    shape("nearFore", "spot", "ink", f.nearFore),
    shape("nearHind", "spot", "ink", f.nearHind),
    shape("frontBridge", "bridge", "ink", f.frontBridge),
    shape("hindBridge", "bridge", "ink", f.hindBridge),
    shape("torso", "fill", "hide", f.torso),
    shape("shade", "fill", "hideShade", f.shade),
    shape("mane", "spot", "ink", f.mane),
    shape("head", "fill", "hide", f.head, { line: true }),
    shape("jaw", "fill", "hideShade", f.jaw),
    shape("mouth", "spot", "ink", f.mouth),
    shape("teeth", "flat", "paper", f.teeth),
    shape("nearEar", "fill", "hide", f.nearEar, { line: true }),
    shape("eye", "eye", "eye", f.eye),
  ],
  anchors: {},
});

export const HOUND: Readonly<Record<"stand" | "stalk" | "lunge", Pose>> = {
  stand: houndPose({
    farFore: "12 -82!, 32 -82!, 26 -44, 18 -12, 28 -6, 28 2!, 2 2!, 8 -44",
    farHind: "-42 -84!, -18 -84!, -24 -50, -10 -10, 2 -6, 2 2!, -24 2!, -42 -48",
    tail: "-84 -110, -102 -104, -116 -82, -120 -58, -112 -42!, -104 -60, -96 -84, -84 -98",
    farEar: "60 -166, 62 -196!, 76 -172",
    nearFore: "40 -86!, 60 -86!, 60 -44, 60 -12, 74 -6, 74 2!, 48 2!, 42 -44",
    nearHind: "-76 -86!, -52 -86!, -64 -50, -58 -10, -44 -6, -44 2!, -72 2!, -86 -48",
    frontBridge: "28 -82!, 44 -86!, 50 2!, 26 2!",
    hindBridge: "-54 -86!, -40 -84!, -24 2!, -46 2!",
    torso:
      "-88 -102, -72 -116, -30 -114, 10 -120, 32 -126, 50 -146, 64 -158, 84 -136, 68 -106, 60 -82, 42 -66, 10 -66, -30 -78, -54 -76, -84 -88, -92 -96",
    shade: "-84 -88, -54 -76, -30 -78, 10 -66, 42 -66, 30 -78, -30 -90, -76 -98",
    mane: "64 -160, 48 -162!, 52 -150, 34 -150!, 40 -140, 20 -136!, 30 -126, 44 -118, 64 -128, 74 -146",
    head: "60 -160, 78 -176, 102 -168, 128 -156, 136 -148!, 112 -138, 86 -136, 70 -142",
    jaw: "96 -142, 126 -146!, 120 -138!, 92 -134",
    mouth: "100 -143!, 124 -146!, 124 -145!, 100 -142!",
    teeth: "104 -144!, 108 -144!, 112 -144!, 116 -144!, 120 -144!",
    nearEar: "70 -170, 78 -202!, 90 -172",
    eye: "c 98 -160 6.5 8 5.5",
  }),
  stalk: houndPose({
    farFore: "34 -68!, 54 -68!, 50 -36, 44 -10, 54 -4, 54 2!, 28 2!, 32 -36",
    farHind: "-44 -70!, -20 -70!, -26 -40, -14 -10, -2 -6, -2 2!, -28 2!, -46 -38",
    tail: "-88 -96, -110 -96, -134 -88, -156 -76, -168 -66!, -148 -70, -124 -80, -94 -86",
    farEar: "86 -122, 70 -142!, 96 -128",
    nearFore: "62 -72!, 82 -72!, 94 -40, 100 -12, 114 -6, 114 2!, 88 2!, 76 -38",
    nearHind: "-80 -72!, -56 -72!, -70 -42, -66 -10, -52 -6, -52 2!, -80 2!, -94 -40",
    frontBridge: "50 -68!, 66 -72!, 90 2!, 52 2!",
    hindBridge: "-60 -72!, -42 -70!, -28 2!, -52 2!",
    torso:
      "-92 -88, -78 -102, -34 -100, 8 -104, 34 -108, 62 -112, 84 -122, 98 -100, 82 -86, 74 -64, 54 -50, 16 -52, -28 -64, -56 -62, -88 -74, -96 -82",
    shade: "-88 -74, -56 -62, -28 -64, 16 -52, 54 -50, 42 -62, -28 -76, -80 -84",
    mane: "82 -124, 64 -130!, 66 -116, 46 -124!, 48 -112, 26 -118!, 34 -106, 46 -98, 70 -102, 88 -110",
    head: "82 -124, 100 -132, 122 -124, 146 -108, 156 -100!, 132 -90, 106 -90, 92 -100",
    jaw: "116 -94, 146 -98!, 140 -90!, 112 -86",
    mouth: "120 -95!, 144 -98!, 144 -97!, 120 -94!",
    teeth: "124 -96!, 128 -96!, 132 -96!, 136 -96!, 140 -96!",
    nearEar: "94 -126, 80 -148!, 106 -130",
    eye: "c 120 -116 6.5 8 5.5",
  }),
  lunge: houndPose({
    farFore: "40 -104!, 60 -108!, 96 -74, 124 -50, 140 -44, 138 -34!, 116 -34!, 86 -64",
    farHind: "-50 -106!, -28 -100!, -58 -74, -88 -52, -106 -44, -112 -54!, -104 -62!, -76 -84",
    tail: "-94 -116, -118 -122, -146 -122, -170 -116, -186 -108!, -162 -104, -134 -104, -100 -106",
    farEar: "84 -164, 62 -176!, 92 -170",
    nearFore: "60 -110!, 80 -114!, 120 -82, 150 -66, 168 -60, 166 -50!, 144 -50!, 110 -74",
    nearHind: "-74 -106!, -52 -98!, -82 -72, -112 -50, -130 -42, -136 -52!, -128 -60!, -100 -82",
    frontBridge: "58 -108!, 64 -110!, 100 -76!, 94 -72!",
    hindBridge: "-54 -100!, -50 -104!, -78 -82!, -84 -78!",
    torso:
      "-98 -108, -82 -124, -36 -126, 6 -132, 32 -138, 62 -150, 84 -164, 102 -142, 86 -120, 78 -100, 56 -90, 14 -92, -28 -102, -56 -98, -90 -102, -100 -104",
    shade: "-90 -102, -56 -98, -28 -102, 14 -92, 56 -90, 44 -102, -28 -114, -82 -112",
    mane: "82 -166, 64 -172!, 66 -158, 46 -164!, 48 -150, 26 -154!, 34 -138, 48 -132, 72 -142, 90 -152",
    head: "80 -166, 98 -176, 122 -170, 150 -164, 162 -156!, 132 -150, 108 -148, 92 -150",
    jaw: "104 -146, 146 -128!, 142 -120!, 98 -136",
    mouth: "100 -150!, 158 -156!, 146 -128!, 100 -140!",
    teeth: "116 -152!, 122 -144!, 128 -152!, 134 -145!, 142 -153!",
    nearEar: "92 -168, 70 -182!, 102 -172",
    eye: "c 118 -164 6.5 8 5.5",
  }),
};
checkKind("hound", HOUND);

interface BruteFrame {
  farHind: string;
  farUpper: string;
  farFore: string;
  torso: string;
  shade: string;
  nearHind: string;
  mane: string;
  head: string;
  jaw: string;
  teeth: string;
  nearUpper: string;
  nearFore: string;
  eyeA: string;
  eyeB: string;
}

const brutePose = (f: BruteFrame): Pose => ({
  shapes: [
    shape("farHind", "fill", "hideShade", f.farHind),
    shape("farUpper", "fill", "hideShade", f.farUpper),
    shape("farFore", "spot", "ink", f.farFore),
    shape("torso", "fill", "hide", f.torso),
    shape("shade", "fill", "hideShade", f.shade),
    shape("nearHind", "fill", "hide", f.nearHind, { line: true }),
    shape("mane", "spot", "ink", f.mane),
    shape("head", "fill", "hide", f.head, { line: true }),
    shape("jaw", "fill", "hideShade", f.jaw, { line: true }),
    shape("teeth", "flat", "paper", f.teeth),
    shape("nearUpper", "fill", "hide", f.nearUpper, { line: true }),
    shape("nearFore", "spot", "ink", f.nearFore),
    shape("eyeA", "eye", "eye", f.eyeA),
    shape("eyeB", "eye", "eye", f.eyeB),
  ],
  anchors: {},
});

export const BRUTE: Readonly<Record<"stand" | "rear", Pose>> = {
  stand: brutePose({
    farHind: "-50 -100, -18 -106, -4 -64, -10 -30, 14 -12, 18 0!, -28 0!, -32 -30, -42 -64",
    farUpper: "20 -176, 52 -180, 72 -134, 66 -104, 46 -102, 34 -136",
    farFore: "44 -112!, 70 -114!, 100 -86, 118 -76, 140 -72, 144 -48!, 108 -44!, 100 -60, 52 -90",
    torso:
      "-70 -96, -66 -124, -40 -160, 0 -194, 30 -204, 66 -196, 96 -170, 104 -138, 86 -110, 50 -96, 10 -86, -28 -74, -60 -76",
    shade: "-60 -76, -28 -74, 10 -86, 50 -96, 86 -110, 70 -120, 20 -108, -30 -92, -62 -92",
    nearHind: "-74 -100, -40 -106, -26 -64, -34 -30, -10 -12, -6 0!, -54 0!, -56 -30, -66 -64",
    mane: "84 -168, 92 -184!, 74 -182, 66 -206!, 50 -196, 30 -218!, 14 -200, -8 -206!, -14 -186, -38 -184!, -34 -168, -10 -176, 30 -188, 66 -180",
    head: "92 -156, 112 -168, 140 -160, 154 -142!, 146 -130, 120 -128, 96 -132",
    jaw: "100 -130, 150 -128!, 156 -108!, 130 -98, 104 -110",
    teeth: "106 -130!, 150 -128!, 148 -120!, 143 -126!, 137 -118!, 131 -126!, 125 -118!, 119 -126!, 113 -118!, 108 -126!",
    nearUpper: "40 -178, 76 -180, 100 -130, 96 -100, 74 -96, 58 -130",
    nearFore: "72 -108!, 100 -110!, 104 -60, 108 -40, 128 -30, 132 -2!, 88 0!, 86 -30, 80 -60",
    eyeA: "c 124 -150 6.5 8",
    eyeB: "c 140 -148 5.5 8",
  }),
  rear: brutePose({
    farHind: "-46 -98, -14 -104, 2 -64, 0 -30, 22 -12, 26 0!, -20 0!, -24 -30, -36 -64",
    farUpper: "-56 -226, -24 -236, -26 -300, -44 -306, -58 -296, -60 -260",
    farFore: "-50 -286!, -34 -310!, 0 -326, 20 -332, 44 -346, 64 -326, 50 -302, 20 -308, -14 -294",
    torso:
      "-70 -96, -74 -128, -82 -180, -60 -226, -20 -250, 20 -244, 50 -218, 58 -184, 44 -140, 28 -112, 4 -94, -30 -82, -60 -82",
    shade: "-60 -80, -30 -80, 0 -92, 24 -110, 44 -136, 30 -140, 6 -112, -26 -96, -60 -94",
    nearHind: "-84 -100, -50 -106, -40 -64, -52 -30, -34 -12, -30 0!, -80 0!, -80 -30, -84 -64",
    mane: "36 -238, 44 -256!, 26 -254, 18 -272!, 4 -258, -16 -270!, -24 -250, -46 -248!, -46 -230, -66 -218!, -58 -204, -40 -224, -10 -240, 20 -244",
    head: "40 -246, 62 -262, 90 -256, 104 -240!, 96 -228, 72 -224, 46 -228",
    jaw: "50 -226, 98 -222!, 100 -196!, 76 -188, 52 -206",
    teeth: "56 -226!, 98 -222!, 96 -214!, 91 -220!, 85 -212!, 79 -220!, 73 -212!, 67 -220!, 61 -212!, 58 -220!",
    nearUpper: "-6 -224, 26 -236, 14 -304, -4 -312, -18 -302, -16 -262",
    nearFore: "-8 -288!, 8 -316!, 44 -330, 62 -336, 88 -352, 110 -330, 94 -306, 64 -312, 30 -300",
    eyeA: "c 74 -246 6.5 8",
    eyeB: "c 88 -244 5.5 8",
  }),
};
checkKind("brute", BRUTE);

interface MiteFrame {
  far: [string, string, string];
  near: [string, string, string];
  body: string;
  shell: string;
  head: string;
  mand: string;
  eye: string;
}

const mitePose = (f: MiteFrame): Pose => ({
  shapes: [
    ...f.far.map((s, i) => shape(`far${i}`, "spot", "ink", s)),
    shape("body", "fill", "hide", f.body),
    shape("shell", "spot", "ink", f.shell),
    shape("head", "fill", "hideShade", f.head, { line: true }),
    shape("mand", "spot", "ink", f.mand),
    shape("eye", "eye", "eye", f.eye),
    ...f.near.map((s, i) => shape(`near${i}`, "spot", "ink", s)),
  ],
  anchors: {},
});

/** One mite, in its three builds: as drawn, long and low, and humped. */
const MITE_BASE: MiteFrame = {
  far: [
    "36 -34!, 46 -36!, 70 -28, 80 -2!, 70 -2!, 58 -22",
    "8 -30!, 18 -30!, 30 -20, 30 -2!, 20 -2!, 20 -16",
    "-24 -34!, -14 -32!, -26 -22, -38 -2!, -48 -2!, -38 -20",
  ],
  near: [
    "26 -30!, 36 -34!, 56 -22, 62 2!, 52 2!, 46 -18",
    "-6 -26!, 4 -26!, 12 -14, 10 2!, 0 2!, 2 -14",
    "-34 -30!, -24 -28!, -40 -16, -52 2!, -62 2!, -50 -18",
  ],
  body: "-52 -26, -54 -50, -26 -74, 18 -74, 44 -56, 50 -34, 22 -22, -22 -20",
  shell: "-48 -50, -26 -72, 14 -72, 34 -58, 8 -54, -22 -50",
  head: "c 54 -38 17 10",
  mand: "66 -30!, 84 -24!, 80 -16!, 64 -24!",
  eye: "c 60 -44 5 8",
};

const scaled = (src: string, sx: number, sy: number): string =>
  src
    .split(",")
    .map((raw) => {
      const t = raw.trim();
      if (t.startsWith("c ")) {
        const [x, y, r, n] = t.slice(2).trim().split(/\s+/).map(Number) as number[];
        return `c ${(x as number) * sx} ${(y as number) * sy} ${(r as number) * Math.sqrt(sx * sy)} ${n}`;
      }
      const sharp = t.endsWith("!");
      const [x, y] = (sharp ? t.slice(0, -1) : t).trim().split(/\s+/).map(Number) as [number, number];
      return `${(x * sx).toFixed(1)} ${(y * sy).toFixed(1)}${sharp ? "!" : ""}`;
    })
    .join(",");

const miteBuild = (sx: number, sy: number): Pose =>
  mitePose({
    far: MITE_BASE.far.map((s) => scaled(s, sx, 1)) as [string, string, string],
    near: MITE_BASE.near.map((s) => scaled(s, sx, 1)) as [string, string, string],
    body: scaled(MITE_BASE.body, sx, sy),
    shell: scaled(MITE_BASE.shell, sx, sy),
    head: scaled(MITE_BASE.head, sx, sy),
    mand: scaled(MITE_BASE.mand, sx, sy),
    eye: scaled(MITE_BASE.eye, sx, sy),
  });

export const MITE: readonly Pose[] = [miteBuild(1, 1), miteBuild(1.14, 0.84), miteBuild(0.9, 1.16)];
checkKind("mite", { a: MITE[0] as Pose, b: MITE[1] as Pose, c: MITE[2] as Pose });

/** Nine mites in a swarm: where each stands in mite lengths, its build and its facing. */
export const SWARM9: readonly [number, number, number, number][] = [
  [-1.15, -0.32, 0, 1],
  [-0.2, -0.42, 2, 1],
  [0.78, -0.3, 1, 1],
  [-1.5, 0.08, 1, 1],
  [-0.62, 0.02, 0, -1],
  [0.3, 0.06, 0, 1],
  [1.22, 0.1, 2, 1],
  [-0.95, 0.42, 2, 1],
  [0.0, 0.44, 1, 1],
];

export type { Shape };
