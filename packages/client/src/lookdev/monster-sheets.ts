// The monsters' model sheet pages (#551), one a second, laid out as the
// citizen's (model-sheets.ts): each drawing at full size in colour and in
// solid black, then at landing size at rest, alert and awake, in black and
// facing left. Then the mite and its heap, the hound's builds with its
// leader and elite, the brute's elite, the kill's cut points, and every kind
// at landing size beside citizens on the landing's washes.

import { type CitizenPose, drawSheetCitizen, kitAt } from "./citizen-sheet.ts";
import type { Draw } from "./draw.ts";
import { PAPER } from "./draw.ts";
import { lookOf } from "./figure.ts";
import type { Shape } from "./model.ts";
import {
  BRUTE,
  BRUTE_POSES,
  BRUTE_TALL,
  type BrutePose,
  bruteShapes,
  drawHeap,
  drawMonster,
  type Extras,
  HOUND,
  HOUND_POSES,
  HOUND_SHOULDER,
  HOUND_TALL,
  type HoundPose,
  houndShapes,
  MITE_LONG,
  MITE_POSES,
  type MitePose,
  miteShapes,
} from "./monster-sheet.ts";
import type { Scene } from "./scenes.ts";

/** A hound at landing size: 17 px at the shoulder, as on #543's round. */
export const HOUND_PX = (17 / HOUND_SHOULDER) * HOUND_TALL;
/** A brute at landing size: 59 px to the top of its mane. */
export const BRUTE_PX = 59;
/** A mite at landing size: 21 px long. */
export const MITE_PX = 21;
/** The elites at landing size, a citizen and a half and two citizens tall (docs/art.md, 6). */
export const HOUND_ELITE_PX = 60;
export const BRUTE_ELITE_PX = 80;
/** A leader is a head taller than its pack. */
export const LEADER = 1.15;
const CITIZEN_PX = 40;

const TITLE = 24;

function label(d: Draw, s: string, x: number, y: number, size = 20): void {
  d.text(s, x, y, { face: "italic", size, align: 0.5, alpha: 0.7 });
}

/** One kind's drawings by name: its shapes in a pose for a build, and its measure. */
interface Kind {
  readonly shapes: (pose: string, build: number) => Shape[];
  readonly tall: number;
}

const kindOf = (shapes: (pose: string, build: number) => Shape[], tall: number): Kind => ({
  shapes,
  tall,
});
const HOUNDS = kindOf((p, b) => houndShapes(p as HoundPose, b), HOUND_TALL);
const HOUND_ELITE = kindOf((p, b) => houndShapes(p as HoundPose, b, { elite: true }), HOUND_TALL);
const HOUND_LEADER = kindOf((p, b) => houndShapes(p as HoundPose, b, { leader: true }), HOUND_TALL);
const BRUTES = kindOf((p) => bruteShapes(p as BrutePose), BRUTE_TALL);
const BRUTE_ELITE = kindOf((p) => bruteShapes(p as BrutePose, { elite: true }), BRUTE_TALL);
const MITES = kindOf((p, b) => miteShapes(p as MitePose, b), MITE_LONG);

/** Drawings at full size, colour above and black below, each with its name. */
function bigRows(
  d: Draw,
  kind: Kind,
  poses: readonly string[],
  xs: readonly number[],
  y0: number,
  y1: number,
  build = 0,
  size = kind.tall,
  names: readonly string[] = poses,
): void {
  poses.forEach((p, i) => {
    const x = xs[i] as number;
    const s = kind.shapes(p, build);
    drawMonster(d, s, x, y0, size, kind.tall, 1, 3 + i, p, { wake: 2 });
    label(d, names[i] as string, x, y0 + 36);
    drawMonster(d, s, x, y1, size, kind.tall, 1, 3 + i, p, { wake: 2, black: true });
  });
}

/** Poses at landing size: at rest, alert and awake, in black, then awake facing left. */
function landingRows(
  d: Draw,
  kind: Kind,
  px: number,
  poses: readonly string[],
  x0: number,
  step: number,
  y0: number,
  dy: number,
): void {
  poses.forEach((p, i) => {
    const x = x0 + i * step;
    const s = kind.shapes(p, i);
    for (let w = 0; w < 3; w++)
      drawMonster(d, s, x, y0 + w * dy, px, kind.tall, 1, 9 + i, p, { wake: w });
    drawMonster(d, s, x, y0 + 3 * dy, px, kind.tall, 1, 9 + i, p, { wake: 2, black: true });
    drawMonster(d, s, x, y0 + 4 * dy, px, kind.tall, -1, 9 + i, p, { wake: 2 });
  });
}

const HOUND_A: readonly HoundPose[] = ["lying", "headUp", "stand", "stalk", "lunge"];
const HOUND_B: readonly HoundPose[] = ["walkContact", "walkDown", "walkPassing", "walkUp", "hit"];
const BRUTE_A: readonly BrutePose[] = ["lying", "headUp", "stand", "rear", "contact"];
const BRUTE_B: readonly BrutePose[] = ["walkContact", "walkDown", "walkPassing", "walkUp", "hit"];
const XS = [220, 590, 960, 1330, 1700];

function houndPage(d: Draw, poses: readonly HoundPose[], title: string): void {
  label(d, title, 960, 44, TITLE);
  bigRows(d, HOUNDS, poses, XS, 320, 640);
  label(d, "at landing size: at rest, alert, awake, black, then awake facing left", 960, 700);
  landingRows(d, HOUNDS, HOUND_PX, poses, 560, 90, 770, 56);
}

function brutePage(d: Draw, poses: readonly BrutePose[], title: string): void {
  label(d, title, 960, 30, TITLE);
  bigRows(d, BRUTES, poses, [200, 560, 930, 1300, 1660], 420, 840);
}

function bruteLandingPage(d: Draw): void {
  label(
    d,
    "brute at landing size, 59 px: at rest, alert, awake, black, then awake facing left",
    960,
    44,
    TITLE,
  );
  landingRows(d, BRUTES, BRUTE_PX, BRUTE_A, 180, 150, 210, 125);
  landingRows(d, BRUTES, BRUTE_PX, BRUTE_B, 1000, 150, 210, 125);
}

/** The mite's two walk drawings, its heap of nine, and both at landing size. */
function mitePage(d: Draw): void {
  label(d, "mite at 240 px long: walk A and B, colour and black; the heap of nine", 960, 44, TITLE);
  const big = 240;
  MITE_POSES.forEach((p, i) => {
    const x = 190 + i * 420;
    const s = MITES.shapes(p, 0);
    drawMonster(d, s, x, 300, big, MITE_LONG, 1, 3 + i, p, { wake: 2 });
    label(d, p, x, 336);
    drawMonster(d, s, x, 560, big, MITE_LONG, 1, 3 + i, p, { wake: 2, black: true });
  });
  label(d, "heap: awake, at rest, black", 1400, 100);
  drawHeap(d, 1400, 290, 120, { wake: 2 });
  drawHeap(d, 1180, 520, 80, { wake: 0 });
  drawHeap(d, 1620, 520, 80, { wake: 2, black: true });
  label(
    d,
    "at landing size, 21 px long: the three builds, at rest, alert, awake, black, left",
    560,
    640,
  );
  for (let b = 0; b < 3; b++)
    MITE_POSES.forEach((p, i) => {
      const x = 260 + (b * 2 + i) * 90;
      const s = MITES.shapes(p, b);
      for (let w = 0; w < 3; w++)
        drawMonster(d, s, x, 700 + w * 50, MITE_PX, MITE_LONG, 1, 20 + b, p, { wake: w });
      drawMonster(d, s, x, 850, MITE_PX, MITE_LONG, 1, 20 + b, p, { wake: 2, black: true });
      drawMonster(d, s, x, 900, MITE_PX, MITE_LONG, -1, 20 + b, p, { wake: 2 });
    });
  label(d, "the heap at landing size: awake, alert, at rest, black, with a citizen", 1400, 640);
  [2, 1, 0].forEach((w, i) => {
    drawHeap(d, 1130 + i * 150, 760, MITE_PX, { wake: w });
  });
  drawHeap(d, 1580, 760, MITE_PX, { wake: 2, black: true });
  drawHeap(d, 1250, 900, MITE_PX, { wake: 2 });
  citizen(d, 7, "contact", 1200, 905, 1);
}

function citizen(d: Draw, id: number, pose: CitizenPose, x: number, y: number, face: 1 | -1): void {
  const l = lookOf(id);
  drawSheetCitizen(
    d,
    { id, cloak: l.cloak, hood: l.hood, hat: l.hat },
    pose,
    kitAt(10, "blade"),
    x,
    y,
    CITIZEN_PX,
    face,
  );
}

/** The hound's three builds, its leader with the ridge and its elite with the crest. */
function buildsPage(d: Draw): void {
  label(
    d,
    "hound: the three builds standing, the leader's ridge, the elite's crest",
    960,
    44,
    TITLE,
  );
  const xs = [190, 520, 850, 1210, 1600];
  const kinds: [Kind, number, string][] = [
    [HOUNDS, 0, "build A: brush, pricked, ruff"],
    [HOUNDS, 1, "build B: whip, torn, spiky"],
    [HOUNDS, 2, "build C: crook, broad, short"],
    [HOUND_LEADER, 0, "leader"],
    [HOUND_ELITE, 1, "elite"],
  ];
  kinds.forEach(([kind, build, name], i) => {
    const x = xs[i] as number;
    const s = kind.shapes("stand", build);
    drawMonster(d, s, x, 300, HOUND_TALL, HOUND_TALL, 1, 30 + i, "stand", { wake: 2 });
    label(d, name, x, 336);
    drawMonster(d, s, x, 590, HOUND_TALL, HOUND_TALL, 1, 30 + i, "stand", {
      wake: 2,
      black: true,
    });
  });
  label(d, "at landing size: each build in six poses, at rest ink, awake and black", 520, 640);
  const six: HoundPose[] = ["lying", "headUp", "stand", "walkContact", "stalk", "lunge"];
  for (let b = 0; b < 3; b++)
    six.forEach((p, i) => {
      const x = 80 + i * 75;
      const y = 700 + b * 125;
      const s = HOUNDS.shapes(p, b);
      drawMonster(d, s, x, y, HOUND_PX, HOUND_TALL, 1, 40 + b, p, {
        wake: p === "lying" ? 0 : p === "headUp" ? 1 : 2,
      });
      drawMonster(d, s, x + 470, y, HOUND_PX, HOUND_TALL, 1, 40 + b, p, { wake: 2, black: true });
      drawMonster(d, s, x + 470, y + 55, HOUND_PX, HOUND_TALL, -1, 40 + b, p, { wake: 2 });
      if (i === 0) drawMonster(d, s, x, y + 55, HOUND_PX, HOUND_TALL, -1, 40 + b, p, { wake: 0 });
    });
  label(
    d,
    "the leader, a head taller, and the elite at 60 px: rest, alert, awake, black",
    1500,
    640,
  );
  const extras: [Kind, number, number][] = [
    [HOUND_LEADER, HOUND_PX * LEADER, 690],
    [HOUND_ELITE, HOUND_ELITE_PX, 850],
  ];
  extras.forEach(([kind, px, y]) => {
    const poses: HoundPose[] = ["lying", "headUp", "stand", "lunge", "hit"];
    poses.forEach((p, i) => {
      const x = 1130 + i * 150;
      const s = kind.shapes(p, i);
      const w = p === "lying" ? 0 : p === "headUp" ? 1 : 2;
      drawMonster(d, s, x, y + (kind === HOUND_ELITE ? 40 : 0), px, HOUND_TALL, 1, 50 + i, p, {
        wake: w,
      });
      drawMonster(d, s, x, y + (kind === HOUND_ELITE ? 140 : 80), px, HOUND_TALL, 1, 50 + i, p, {
        wake: 2,
        black: true,
      });
    });
  });
}

/** The brute's elite with its crest at 190 px, and every pose at 80 px in three inks. */
function bruteElitePage(d: Draw): void {
  // Under the black row: the rear's fists reach the top of the page.
  label(d, "brute elite: the crest on stand, contact and rear, colour and black", 1450, 404, TITLE);
  // The rear's far fist reaches 212 units behind its feet and the contact's fists 218 ahead.
  // The big drawings are 190 px tall, a little under the sheet's full size, so the rows at
  // landing size below have room.
  const big = 190;
  const poses: BrutePose[] = ["stand", "contact", "rear"];
  const colour = [120, 460, 890];
  const black = [1060, 1700, 1450];
  poses.forEach((p, i) => {
    const s = BRUTE_ELITE.shapes(p, 0);
    drawMonster(d, s, colour[i] as number, 358, big, BRUTE_TALL, 1, 60 + i, p, { wake: 2 });
    label(d, p, colour[i] as number, 394);
    drawMonster(d, s, black[i] as number, 358, big, BRUTE_TALL, 1, 60 + i, p, {
      wake: 2,
      black: true,
    });
  });
  label(d, "at landing size, 80 px: at rest, alert, awake, black", 960, 426);
  // The rear's fists stand 150 px over its feet at 80 px with the ring, and a row's shadow falls
  // 10 px under them, so the rows are 163 px apart.
  BRUTE_POSES.forEach((p, i) => {
    const x = 120 + i * 185;
    const s = BRUTE_ELITE.shapes(p, 0);
    [0, 1, 2].forEach((w) => {
      drawMonster(d, s, x, 584 + w * 163, BRUTE_ELITE_PX, BRUTE_TALL, 1, 70 + i, p, { wake: w });
    });
    drawMonster(d, s, x, 1073, BRUTE_ELITE_PX, BRUTE_TALL, 1, 70 + i, p, {
      wake: 2,
      black: true,
    });
  });
}

/**
 * The kill's cuts: each pose with its cuts laid across it as gaps of paper, so the pieces a pack
 * kill falls into can be seen.
 */
function cutsPage(d: Draw): void {
  label(
    d,
    "the kill's cut points: hound and brute, every pose, the pieces split by paper",
    960,
    44,
    TITLE,
  );
  const px = 120;
  HOUND_POSES.forEach((p, i) => {
    const x = 110 + i * 182;
    const s = houndShapes(p, i % 3);
    drawMonster(d, s, x, 240, px, HOUND_TALL, 1, 80 + i, p, { wake: 2 });
    cuts(d, s, HOUND[p].anchors, x, 240, px / HOUND_TALL);
    label(d, p, x, 270);
  });
  BRUTE_POSES.forEach((p, i) => {
    const x = 110 + i * 182;
    const y = i % 2 ? 760 : 560;
    const s = bruteShapes(p);
    drawMonster(d, s, x, y, px, BRUTE_TALL, 1, 90 + i, p, { wake: 2 });
    cuts(d, s, BRUTE[p].anchors, x, y, px / BRUTE_TALL);
    label(d, p, x, y + 30);
  });
}

/** Each cut as a band of paper across the body, from where the line enters it to where it leaves. */
function cuts(
  d: Draw,
  shapes: readonly Shape[],
  anchors: Readonly<Record<string, { x: number; y: number; turn: number } | undefined>>,
  x: number,
  y: number,
  k: number,
): void {
  const body = shapes.find((s) => s.name === "torso");
  if (!body) return;
  for (const [name, a] of Object.entries(anchors)) {
    if (!a || !name.startsWith("cut")) continue;
    const ux = Math.cos(a.turn);
    const uy = Math.sin(a.turn);
    let t0 = Infinity;
    let t1 = -Infinity;
    for (let t = -40; t <= 260; t += 2)
      if (inside(body.pts, a.x + ux * t, a.y + uy * t)) {
        t0 = Math.min(t0, t);
        t1 = Math.max(t1, t);
      }
    if (t0 > t1) continue;
    t0 -= 10;
    t1 += 10;
    const w = 1.5 / k;
    const px = -uy * w;
    const py = ux * w;
    const ax = a.x + ux * t0;
    const ay = a.y + uy * t0;
    const bx = a.x + ux * t1;
    const by = a.y + uy * t1;
    const q = [ax + px, ay + py, bx + px, by + py, bx - px, by - py, ax - px, ay - py];
    d.surface.poly(
      q.map((v, i) => (i % 2 === 0 ? x + v * k : y + v * k)),
      4,
      PAPER,
      1,
    );
  }
}

function inside(pts: readonly number[], x: number, y: number): boolean {
  let hit = false;
  const n = pts.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = pts[i * 2] as number;
    const yi = pts[i * 2 + 1] as number;
    const xj = pts[j * 2] as number;
    const yj = pts[j * 2 + 1] as number;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Every kind at landing size on a wood's wash, on earth and on water, among citizens. */
function washesPage(d: Draw): void {
  label(
    d,
    "at landing size on a wood's wash, on earth and on water, among citizens",
    960,
    44,
    TITLE,
  );
  const grounds = [0x98b47e, 0x9c7b58, 0xa8c3c9];
  grounds.forEach((g, k) => {
    const y0 = 90 + k * 330;
    d.fill(d.box(40, y0, 1880, y0 + 300), g, 0.45);
    // A pack at rest: three lying, its sentinel with its head up, the leader among them.
    const rest: [HoundPose, number, number, Extras][] = [
      ["lying", 0, 0, {}],
      ["headUp", 1, 1, {}],
      ["lying", 2, 0, { leader: true }],
    ];
    rest.forEach(([p, b, w, ex], i) => {
      const s = houndShapes(p, b, ex);
      const px = HOUND_PX * (ex.leader ? LEADER : 1);
      drawMonster(
        d,
        s,
        120 + i * 70,
        y0 + 120 + (i % 2) * 30,
        px,
        HOUND_TALL,
        i === 1 ? -1 : 1,
        100 + i,
        p,
        { wake: w },
      );
    });
    // A brute pack at rest.
    drawMonster(d, bruteShapes("lying"), 450, y0 + 140, BRUTE_PX, BRUTE_TALL, 1, 110, "lying", {
      wake: 0,
    });
    drawMonster(d, bruteShapes("headUp"), 560, y0 + 110, BRUTE_PX, BRUTE_TALL, -1, 111, "headUp", {
      wake: 1,
    });
    drawHeap(d, 330, y0 + 250, MITE_PX, { wake: 0 });
    // A fight: a stalking pack and a brute rearing on two citizens.
    citizen(d, 5 + k, "contact", 820, y0 + 200, 1);
    citizen(d, 9 + k, "guard", 760, y0 + 250, 1);
    drawMonster(d, bruteShapes("rear"), 900, y0 + 220, BRUTE_PX, BRUTE_TALL, -1, 120, "rear", {
      wake: 2,
    });
    drawMonster(d, houndShapes("lunge", 1), 880, y0 + 120, HOUND_PX, HOUND_TALL, -1, 121, "lunge", {
      wake: 2,
    });
    drawMonster(
      d,
      houndShapes("stalk", 2, { leader: true }),
      1000,
      y0 + 160,
      HOUND_PX * LEADER,
      HOUND_TALL,
      -1,
      122,
      "stalk",
      { wake: 2 },
    );
    drawMonster(
      d,
      houndShapes("walkUp", 0),
      1060,
      y0 + 270,
      HOUND_PX,
      HOUND_TALL,
      -1,
      123,
      "walkUp",
      { wake: 2 },
    );
    drawHeap(d, 700, y0 + 120, MITE_PX, { wake: 2 });
    citizen(d, 13 + k, "walkContact", 650, y0 + 130, 1);
    // A den's elite at the mouth, alert and awake, with citizens coming.
    drawMonster(
      d,
      houndShapes("headUp", 1, { elite: true }),
      1250,
      y0 + 150,
      HOUND_ELITE_PX,
      HOUND_TALL,
      1,
      130,
      "headUp",
      { wake: 1 },
    );
    drawMonster(
      d,
      bruteShapes("contact", { elite: true }),
      1560,
      y0 + 220,
      BRUTE_ELITE_PX,
      BRUTE_TALL,
      -1,
      131,
      "contact",
      { wake: 2 },
    );
    citizen(d, 17 + k, "hit", 1440, y0 + 230, 1);
    citizen(d, 21 + k, "coil", 1720, y0 + 200, -1);
    // Brutes awake on the move and striking, beside the elite's contact, where the ring meets
    // open ground between their legs.
    drawMonster(
      d,
      bruteShapes("walkContact"),
      1170,
      y0 + 280,
      BRUTE_PX,
      BRUTE_TALL,
      -1,
      133,
      "walkContact",
      { wake: 2 },
    );
    citizen(d, 25 + k, "guard", 1262, y0 + 286, 1);
    drawMonster(
      d,
      bruteShapes("contact"),
      1365,
      y0 + 286,
      BRUTE_PX,
      BRUTE_TALL,
      -1,
      134,
      "contact",
      {
        wake: 2,
      },
    );
    drawMonster(
      d,
      houndShapes("walkPassing", 2),
      1780,
      y0 + 120,
      HOUND_PX,
      HOUND_TALL,
      1,
      132,
      "walkPassing",
      { wake: 1 },
    );
  });
}

export function monsterSheetsScene(): Scene {
  return {
    duration: 10,
    draw(d: Draw, t: number): void {
      const page = Math.floor(t);
      if (page === 0) houndPage(d, HOUND_A, "hound: lying, head up, stand, stalk, lunge");
      else if (page === 1) houndPage(d, HOUND_B, "hound: the walk's four, hit");
      else if (page === 2)
        brutePage(d, BRUTE_A, "brute: lying, head up, stand, rear, the blow's contact");
      else if (page === 3) brutePage(d, BRUTE_B, "brute: the walk's four, hit");
      else if (page === 4) bruteLandingPage(d);
      else if (page === 5) mitePage(d);
      else if (page === 6) buildsPage(d);
      else if (page === 7) bruteElitePage(d);
      else if (page === 8) cutsPage(d);
      else washesPage(d);
    },
  };
}
