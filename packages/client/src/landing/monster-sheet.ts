// The monster sheet's pages in the landing set (`?landing=monsters`, and the
// pages after it): the four families drawn from lookdev/c-monster.ts and
// baked as the live landing bakes them (page.ts), on the meadow and on the
// sand path. They show every drawing the live viewer uses, the hound's builds,
// the groups the sim lays, and the silhouette test: each family filled black
// at 12 px tall beside a citizen, a den, a crag, a scrap heap and a standing
// stone (docs/art.md, section 6).

import { bake } from "../citizen/atlas.ts";
import { type Look, lookOf, NEWCOMER } from "../citizen/look.ts";
import {
  awakePoses,
  BUILDS_OF,
  FACINGS,
  type Facing,
  type Family,
  LEADER,
  LYING_FACINGS,
  LYING_POSES,
  type Pose,
} from "../lookdev/c-monster.ts";
import { bakeDrawing, context2d } from "./draw.ts";
import { bakeMonster, type Ink, type Page, W } from "./page.ts";
import { dusked, MEADOW } from "./palette.ts";
import { type PlaceKind, placeDrawing } from "./places.ts";

type PageFn = (p: Page) => void;

const PX = 40;
const NAMES: Readonly<Record<Family, string>> = {
  fodder: "fodder: the one-eyed spider",
  hunter: "pack: the hound",
  brute: "brute: the horned hulk",
  elite: "elite: the hound's elite",
};
const BUILD_NAMES = ["lean", "heavy in the shoulder", "long in the back", "leader"];
/** The scale citizen the other landing pages stand beside their drawings. */
const SCALE_LOOK: Look = lookOf("jen");

interface Baked {
  readonly canvas: HTMLCanvasElement;
  readonly ax: number;
  readonly ay: number;
}

/** A bitmap filled flat with `colour` where it is drawn, scaled to `tall` px tall if given. */
function solid(b: Baked, colour: string, tall?: number): Baked {
  const { width, height } = b.canvas;
  const mask = document.createElement("canvas");
  mask.width = width;
  mask.height = height;
  const g = context2d(mask);
  g.drawImage(b.canvas, 0, 0);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = colour;
  g.fillRect(0, 0, width, height);
  if (tall === undefined) return { canvas: mask, ax: b.ax, ay: b.ay };
  // How tall the drawing is: its rows with anything in them.
  const data = g.getImageData(0, 0, width, height).data;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if ((data[(y * width + x) * 4 + 3] as number) > 0) {
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        break;
      }
  const k = tall / Math.max(1, bottom - top + 1);
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.ceil(width * k));
  out.height = Math.max(1, Math.ceil(height * k));
  const o = context2d(out);
  o.imageSmoothingEnabled = true;
  o.drawImage(mask, 0, 0, out.width, out.height);
  // Filled solid: every pixel at least half covered is the colour, the rest is ground.
  const img = o.getImageData(0, 0, out.width, out.height);
  const r = Number.parseInt(colour.slice(1, 3), 16);
  const gg = Number.parseInt(colour.slice(3, 5), 16);
  const bb = Number.parseInt(colour.slice(5, 7), 16);
  for (let i = 0; i < img.data.length; i += 4) {
    const on = (img.data[i + 3] as number) >= 128;
    img.data[i] = r;
    img.data[i + 1] = gg;
    img.data[i + 2] = bb;
    img.data[i + 3] = on ? 255 : 0;
  }
  o.putImageData(img, 0, 0);
  return { canvas: out, ax: b.ax * k, ay: b.ay * k };
}

/** A bitmap with its ground anchor at (x, y), `s` times. */
function put(p: Page, b: Baked, x: number, y: number, s = 1): void {
  p.image(b.canvas, Math.round(x - b.ax * s), Math.round(y - b.ay * s), s);
}

const monsterBaked = (
  fam: Family,
  pose: Pose,
  facing: Facing,
  ink: Ink = "awake",
  build = 0,
): Baked => bakeMonster(fam, pose, facing, PX, ink, build);
const citizenBaked = (): Baked => bake(SCALE_LOOK, NEWCOMER, "stand", "SE", PX);
const placeBaked = (kind: PlaceKind, build: number): Baked =>
  bakeDrawing(placeDrawing(kind, build, PX));

/** The two grounds every page shows its drawings on. */
const GROUNDS: readonly [string, string][] = [
  ["meadow", MEADOW.open],
  ["sand path", MEADOW.path],
];

/** Each family standing in its eight facings, twice size on the meadow and 1:1 on the sand. */
const overview: PageFn = (p) => {
  p.title(
    "The monsters at landing scale (citizen 40 px): stand in the eight facings, N to NW, twice size on the meadow and 1:1 on the sand path",
  );
  const rows: { fam: Family; build: number; label: string }[] = [
    { fam: "fodder", build: 0, label: NAMES.fodder },
    ...[0, 1, 2, LEADER].map((b) => ({
      fam: "hunter" as Family,
      build: b,
      label: `${NAMES.hunter}, ${BUILD_NAMES[b]}`,
    })),
    { fam: "brute", build: 0, label: NAMES.brute },
    { fam: "elite", build: 0, label: NAMES.elite },
  ];
  // Each row's height at twice size, the drawing's top to its foot and a little air.
  const tall = (r: (typeof rows)[number]): number =>
    r.fam === "fodder"
      ? 62
      : r.fam === "brute"
        ? 178
        : r.fam === "elite"
          ? 165
          : r.build === LEADER
            ? 128
            : 116;
  let y = 50;
  p.block(MEADOW.open, 0, 44, 1380, 1036);
  p.block(MEADOW.path, 1380, 44, W - 1380, 1036);
  for (const r of rows) {
    const h = tall(r);
    p.text(r.label, 24, y + 16, 15);
    FACINGS.forEach((facing, i) => {
      put(p, monsterBaked(r.fam, "stand", facing, "awake", r.build), 150 + i * 150, y + h - 4, 2);
      put(p, monsterBaked(r.fam, "stand", facing, "awake", r.build), 1410 + i * 62, y + h * 0.6, 1);
    });
    y += h + 4;
  }
  put(p, citizenBaked(), 1410 + 8 * 62 - 30, 1060, 1);
};

/**
 * Every drawing the live viewer uses for a family, 1:1: the awake ones in eight facings and the
 * lying ones in four, on the meadow and again on the sand path.
 */
function everyFrame(fam: Family, build = 0): PageFn {
  return (p) => {
    // A row a waking pose in its eight facings, then the lying poses two to a row in their four.
    const lying = (poses: readonly Pose[]): [Pose, Facing][] =>
      poses.flatMap((pose) => LYING_FACINGS.map((f) => [pose, f] as [Pose, Facing]));
    const rows: { label: string; items: [Pose, Facing][] }[] = [
      ...awakePoses(fam).map((pose) => ({
        label: pose as string,
        items: FACINGS.map((f) => [pose, f] as [Pose, Facing]),
      })),
      ...[0, 2, 4].map((i) => {
        const poses = LYING_POSES.slice(i, i + 2);
        return { label: poses.join(", "), items: lying(poses) };
      }),
    ];
    const step = fam === "fodder" ? 60 : fam === "hunter" ? 76 : fam === "brute" ? 80 : 84;
    const cell = fam === "elite" ? 104 : 96;
    p.title(
      `${NAMES[fam]}${fam === "hunter" ? `, ${BUILD_NAMES[build]}` : ""}: every drawing the live viewer uses, 1:1, on the meadow and the sand path`,
    );
    GROUNDS.forEach(([name, colour], g) => {
      const x0 = g * (W / 2);
      p.block(colour, x0, 44, W / 2, 1036);
      p.text(name, x0 + 12, 64, 14);
    });
    let y = 52 + step;
    for (const r of rows) {
      for (let g = 0; g < 2; g++) {
        const x0 = g * (W / 2);
        if (g === 0) p.text(r.label, x0 + 12, y - 4, 13);
        r.items.forEach(([pose, facing], i) => {
          put(p, monsterBaked(fam, pose, facing, "awake", build), x0 + 100 + i * cell, y);
        });
      }
      y += step;
    }
  };
}

/** The silhouette test: each family filled black at landing scale and at 12 px tall. */
const silhouettes: PageFn = (p) => {
  p.title(
    "Silhouettes: each family and the things it must not be taken for, in colour, in black at landing scale, and in black 12 px tall (1:1 and four times)",
  );
  type Item = { label: string; baked: Baked };
  const items: Item[] = [
    { label: "fodder E", baked: monsterBaked("fodder", "stand", "E") },
    { label: "fodder SE", baked: monsterBaked("fodder", "stand", "SE") },
    { label: "pack E", baked: monsterBaked("hunter", "stand", "E") },
    { label: "pack SE", baked: monsterBaked("hunter", "stand", "SE") },
    { label: "brute E", baked: monsterBaked("brute", "stand", "E") },
    { label: "brute SE", baked: monsterBaked("brute", "stand", "SE") },
    { label: "elite E", baked: monsterBaked("elite", "stand", "E") },
    { label: "elite SE", baked: monsterBaked("elite", "stand", "SE") },
    { label: "citizen", baked: citizenBaked() },
    { label: "den", baked: placeBaked("den", 0) },
    { label: "crag", baked: placeBaked("rock", 2) },
    { label: "scrap heap", baked: placeBaked("heap", 0) },
    { label: "standing stone", baked: placeBaked("stone", 0) },
  ];
  const col = (W - 80) / items.length;
  GROUNDS.forEach(([name, colour], g) => {
    const top = 50 + g * 515;
    p.block(colour, 0, top, W, 505);
    p.text(name, 24, top + 22, 15);
    items.forEach((it, i) => {
      const x = 60 + col * i + col / 2;
      p.text(it.label, x, top + 44, 13, "center");
      put(p, it.baked, x, top + 160);
      put(p, solid(it.baked, "#000000"), x, top + 270);
      const small = solid(it.baked, "#000000", 12);
      put(p, small, x, top + 320);
      put(p, small, x, top + 470, 4);
    });
  });
};

/** A spot for each of a swarm's spiders, overlapping a third to a half, by its place. */
const HEAP: readonly [number, number][] = [
  [0, 0],
  [11, -3],
  [-10, -4],
  [5, -9],
  [-4, 6],
  [14, 5],
  [-14, 4],
  [3, 9],
  [20, -6],
  [-20, -2],
  [9, 13],
  [-8, 12],
];
const REST: readonly [Pose, Facing][] = [
  ["rest", "SE"],
  ["rest-low", "SW"],
  ["rest", "NE"],
  ["rest-low", "SE"],
  ["rest", "SW"],
  ["rest", "NW"],
  ["rest-low", "NE"],
  ["rest-up", "SE"],
  ["rest", "SE"],
  ["rest-low", "NW"],
  ["rest", "SW"],
  ["rest-low", "SE"],
];
const AWAKE: readonly [Pose, Facing][] = [
  ["stand", "SE"],
  ["walk0", "E"],
  ["stand", "S"],
  ["walk1", "SE"],
  ["stand", "E"],
  ["walk0", "S"],
  ["stand", "SW"],
  ["walk1", "E"],
  ["stand", "SE"],
  ["walk0", "SE"],
  ["stand", "E"],
  ["walk1", "S"],
];

/** A swarm, drawn as the live landing draws it: each spider whole, far to near. */
function swarm(
  p: Page,
  x: number,
  y: number,
  drawings: readonly [Pose, Facing][],
  s: number,
): void {
  const spots = HEAP.map(([dx, dy], i) => ({
    dx,
    dy,
    d: drawings[i % drawings.length] as [Pose, Facing],
  })).sort((a, b) => a.dy - b.dy);
  for (const { dx, dy, d } of spots)
    put(p, monsterBaked("fodder", d[0], d[1]), x + dx * s, y + dy * s, s);
}

/** The groups the sim lays, at rest and awake: a swarm, a pack with its leader, a brute's pack. */
const groups: PageFn = (p) => {
  p.title(
    "Groups at landing scale, 1:1 and twice: a swarm at rest and awake, a pack of four at rest with its sentinel up, and a brute with its pack",
  );
  GROUNDS.forEach(([name, colour], g) => {
    const top = 50 + g * 515;
    p.block(colour, 0, top, W, 505);
    p.text(name, 24, top + 22, 15);
    for (const [s, y] of [
      [1, top + 110],
      [2, top + 330],
    ] as const) {
      swarm(p, 120 * s - 40, y, REST, s);
      swarm(p, 120 * s + 200 * s - 40, y, AWAKE, s);
      // The pack at rest: three builds lying their own ways, the leader up as sentinel.
      const pack: [Pose, Facing, number, number, number][] = [
        ["rest-up", "SW", LEADER, 0, 0],
        ["rest", "SE", 0, -38, -14],
        ["rest-low", "NE", 1, 34, -10],
        ["rest", "NW", 2, 4, 18],
      ];
      const px0 = s === 1 ? 640 : 1000;
      for (const [pose, facing, b, dx, dy] of [...pack].sort((a, c) => a[4] - c[4]))
        put(p, monsterBaked("hunter", pose, facing, "awake", b), px0 + dx * s, y + dy * s, s);
      // The brute standing over its pack, awake, with a citizen for scale.
      const bx = s === 1 ? 860 : 1500;
      put(p, monsterBaked("hunter", "stalk", "SW", "awake", 0), bx - 50 * s, y - 6 * s, s);
      put(p, monsterBaked("hunter", "stand", "W", "awake", 2), bx + 52 * s, y - 10 * s, s);
      put(p, monsterBaked("brute", "stand", "SW"), bx, y, s);
      put(p, monsterBaked("hunter", "stalk", "SW", "awake", 1), bx + 10 * s, y + 20 * s, s);
      put(p, monsterBaked("elite", "stand", "SW"), bx + 150 * s, y, s);
      put(p, citizenBaked(), bx + 230 * s, y, s);
    }
  });
};

/** The horde's ink: the same drawings as the live landing draws the horde, on the meadow at dusk. */
const horde: PageFn = (p) => {
  p.title(
    "The horde's ink, 1:1 and twice, on the meadow at dusk: spiders, hounds and brutes walking in, near-black with a warm rim and orange eyes",
  );
  p.block(dusked("#93bf55"), 0, 44, W, 1036);
  const kinds: [Family, Pose][] = [
    ["fodder", "walk0"],
    ["fodder", "walk1"],
    ["hunter", "walk0"],
    ["hunter", "walk2"],
    ["hunter", "stalk"],
    ["brute", "walk0"],
    ["brute", "walk2"],
    ["brute", "stalk"],
  ];
  for (const [s, y0] of [
    [1, 160],
    [2, 520],
  ] as const) {
    kinds.forEach(([fam, pose], i) => {
      ["SE", "NW"].forEach((facing, j) => {
        put(
          p,
          monsterBaked(fam, pose, facing as Facing, "horde"),
          100 + (i * 2 + j) * (s === 1 ? 70 : 115),
          y0 + (fam === "brute" ? 0 : -10) * s,
          s,
        );
      });
    });
  }
  put(p, citizenBaked(), 1820, 1000, 2);
};

export const MONSTER_PAGES: Readonly<Record<string, PageFn>> = {
  monsters: overview,
  "monsters-black": silhouettes,
  "monsters-groups": groups,
  "monsters-horde": horde,
  "monsters-fodder": everyFrame("fodder"),
  ...Object.fromEntries(
    Array.from({ length: BUILDS_OF.hunter }, (_, b) => [
      b === 0 ? "monsters-hunter" : `monsters-hunter-${b}`,
      everyFrame("hunter", b),
    ]),
  ),
  "monsters-brute": everyFrame("brute"),
  "monsters-elite": everyFrame("elite"),
};
