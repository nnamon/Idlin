// The place, tree and rock sheet pages (#552), one a second, laid out as the
// citizen's: each drawing at full size (a sheet unit a pixel) in colour and
// in solid black, then at landing size in colour, in black and at 45% ink,
// beside a citizen, then on the washes it will stand on. The last page has
// everything at landing size together.

import { drawSheetCitizen, kitAt } from "./citizen-sheet.ts";
import type { Draw } from "./draw.ts";
import { lookOf } from "./figure.ts";
import {
  drawPine,
  drawPlace,
  drawRock,
  PINES,
  PLACES,
  type PlaceKind,
  ROCK_LAND,
  ROCK_NAMES,
  ROCKS,
  spanOf,
  tallOf,
} from "./place-sheet.ts";
import type { Scene } from "./scenes.ts";

const TITLE = 24;
const LANDING = 40;
/** The washes a place stands on: earth, a meadow's growth and a pinewood's. */
const EARTH = 0x9c7b58;
const MEADOW = 0xa9c08a;
const PINEWOOD = 0x6f8f78;

function label(d: Draw, s: string, x: number, y: number, size = 20): void {
  d.text(s, x, y, { face: "italic", size, align: 0.5, alpha: 0.7 });
}

function citizen(d: Draw, id: number, x: number, y: number, face: 1 | -1 = 1): void {
  const l = lookOf(id);
  drawSheetCitizen(
    d,
    { id, cloak: l.cloak, hood: l.hood, hat: l.hat },
    "stand",
    kitAt(10, "blade"),
    x,
    y,
    LANDING,
    face,
  );
}

function wash(d: Draw, x0: number, y0: number, x1: number, y1: number, rgb: number): void {
  d.fill(d.box(x0, y0, x1, y1), rgb, 0.45);
}

/** Each build's left and right at full size, so a row can be laid out by its real widths. */
function builds(kind: PlaceKind): [string, number, number][] {
  return Object.entries(PLACES[kind].builds).map(([name, p]) => {
    const [x0, x1] = spanOf(p.shapes);
    return [name, x0, x1];
  });
}

/**
 * A row of a kind's builds, from x0 to x1 with even gaps between them, foot on `y`, at `size`
 * times landing size. Returns where each foot went.
 */
function row(
  d: Draw,
  kind: PlaceKind,
  x0: number,
  x1: number,
  y: number,
  size: number,
  style: { black?: boolean; line?: number } = {},
): number[] {
  const list = builds(kind);
  const k = size / PLACES[kind].land;
  const total = list.reduce((s, [, a, b]) => s + (b - a) * k, 0);
  const gap = (x1 - x0 - total) / Math.max(1, list.length - 1);
  const feet: number[] = [];
  let x = x0;
  for (const [name, a, b] of list) {
    const foot = x - a * k;
    drawPlace(d, kind, name, foot, y, size, style);
    feet.push(foot);
    x += (b - a) * k + gap;
  }
  return feet;
}

/**
 * A page for one or two kinds: full size in colour and black, then at landing size in colour,
 * in black and at 45% ink with a citizen, then on two washes.
 */
function kindPage(d: Draw, title: string, kinds: readonly PlaceKind[], top: number): void {
  label(d, title, 960, 40, TITLE);
  // Full size: each kind across the page's width, side by side if two.
  const spans: [PlaceKind, number, number][] =
    kinds.length === 1
      ? [[kinds[0] as PlaceKind, 80, 1840]]
      : [
          [kinds[0] as PlaceKind, 60, 620],
          [kinds[1] as PlaceKind, 760, 1860],
        ];
  for (const [kind, a, b] of spans) {
    const land = PLACES[kind].land;
    row(d, kind, a, b, top, land);
    row(d, kind, a, b, top * 2 - 40, land, { black: true });
  }
  const y = 760;
  label(d, "at landing size: colour, black, at 45% ink, and on earth and meadow", 960, 660);
  citizen(d, 7, 70, y);
  let x = 120;
  for (const kind of kinds) {
    const list = builds(kind);
    const k = 1 / PLACES[kind].land;
    for (const [name, a, b] of list) {
      const foot = x - a * k;
      drawPlace(d, kind, name, foot, y, 1);
      drawPlace(d, kind, name, foot, y + 80, 1, { black: true });
      drawPlace(d, kind, name, foot, y + 160, 1, { line: 0.45 });
      x += (b - a) * k + 24;
    }
    x += 30;
  }
  // The washes, each with every build and a citizen among them.
  const w0 = Math.max(x + 40, 1000);
  const half = (1890 - w0 - 20) / 2;
  [EARTH, MEADOW].forEach((g, i) => {
    const a = w0 + i * (half + 20);
    wash(d, a, 690, a + half, 960, g);
    let fx = a + 16;
    let line = 0;
    for (const kind of kinds) {
      const k = 1 / PLACES[kind].land;
      for (const [name, x0, x1] of builds(kind)) {
        if (fx + (x1 - x0) * k > a + half - 10) {
          fx = a + 16;
          line++;
        }
        drawPlace(d, kind, name, fx - x0 * k, 800 + line * 120, 1);
        fx += (x1 - x0) * k + 14;
      }
    }
    citizen(d, 11 + i, a + 60 + i * 120, 900, i ? 1 : -1);
  });
}

/** Eight pines at full size in colour (at 40% ink, as they stand) and black, then at landing size. */
function pinePage(d: Draw): void {
  label(d, "eight pines at full size, at 40% ink as they stand, and in black", 960, 40, TITLE);
  PINES.forEach((p, i) => {
    const x = 130 + i * 236;
    const tall = tallOf(p.shapes);
    drawPine(d, i, x, 300, tall);
    drawPine(d, i, x, 580, tall, { black: true });
    label(d, `${p.px} px`, x, 615);
  });
  label(
    d,
    "at landing size: each at its own height, at 20 px and at 36 px, colour and black",
    960,
    660,
  );
  PINES.forEach((p, i) => {
    drawPine(d, i, 80 + i * 44, 760, p.px);
    drawPine(d, i, 80 + i * 44, 830, p.px, { black: true });
    drawPine(d, i, 80 + i * 44, 900, 20);
    drawPine(d, i, 80 + i * 44, 970, 36);
  });
  citizen(d, 5, 450, 760);
  // On a pinewood's wash in clumps, with citizens walking among them.
  wash(d, 520, 690, 1890, 1000, PINEWOOD);
  const clumps: [number, number, number[]][] = [
    [600, 760, [0, 3, 5, 1]],
    [820, 820, [2, 6, 4]],
    [1080, 750, [7, 1, 3, 0, 5]],
    [1360, 840, [4, 2, 6]],
    [1600, 770, [5, 7, 0, 3, 1, 6]],
    [700, 950, [1, 4, 7]],
    [1220, 960, [6, 0, 2, 5]],
  ];
  for (const [cx, cy, list] of clumps)
    list.forEach((b, j) => {
      const p = PINES[b] as { px: number };
      const dx = ((j * 37) % 70) - 30 + j * 8;
      const dy = ((j * 23) % 26) - 12;
      drawPine(d, b, cx + dx, cy + dy, p.px);
    });
  citizen(d, 21, 960, 900);
  citizen(d, 22, 1500, 930, -1);
  citizen(d, 23, 1760, 880);
}

/** Five rocks at full size and black, then at landing size along a ridge's crest. */
function rockPage(d: Draw): void {
  label(
    d,
    "five rocks for the ridges at full size, at 45% ink as they stand, and in black",
    960,
    40,
    TITLE,
  );
  ROCK_NAMES.forEach((name, i) => {
    const p = ROCKS[name] as { shapes: Parameters<typeof spanOf>[0] };
    const [a, b] = spanOf(p.shapes);
    const x = 200 + i * 380 - (a + b) / 2;
    drawRock(d, i, x, 300, ROCK_LAND);
    drawRock(d, i, x, 560, ROCK_LAND, { black: true });
    label(d, name, x + (a + b) / 2, 600);
  });
  label(
    d,
    "at landing size: colour, black, and standing on a ridge's crest with a citizen",
    960,
    660,
  );
  ROCK_NAMES.forEach((_, i) => {
    drawRock(d, i, 110 + i * 60, 760, 1);
    drawRock(d, i, 110 + i * 60, 830, 1, { black: true });
  });
  citizen(d, 9, 60, 760);
  // A crest drawn through the rocks as a ridge's is, at contour weight and 45% ink.
  wash(d, 420, 700, 1890, 1000, 0xd8cdb8);
  const crest: number[] = [];
  for (let i = 0; i <= 60; i++) {
    const x = 470 + i * 23;
    crest.push(x, 860 - Math.sin(i / 7) * 50 - Math.sin(i / 2.3) * 8);
  }
  d.curve(crest, 3, 5, false, 0.45);
  [6, 15, 23, 31, 38, 47, 55].forEach((i, k) => {
    drawRock(d, k % 5, crest[i * 2] as number, (crest[i * 2 + 1] as number) + 3, 1);
  });
  citizen(d, 13, 1100, 960);
}

/** Everything at landing size, on the washes it stands on, with citizens. */
function landingPage(d: Draw): void {
  label(d, "everything at landing size, with citizens", 960, 40, TITLE);
  wash(d, 40, 80, 1880, 520, EARTH);
  wash(d, 40, 560, 940, 1040, MEADOW);
  wash(d, 980, 560, 1880, 1040, PINEWOOD);
  // The places worth going to, each in its own patch of the earth, with citizens near some.
  const places: [PlaceKind, string, number, number][] = [
    ["den", "barrow", 180, 230],
    ["den", "humps", 820, 200],
    ["den", "cliff", 1460, 250],
    ["wreck", "leg", 440, 440],
    ["wreck", "cabin", 1120, 450],
    ["wreck", "drum", 1740, 470],
    ["shrine", "stele", 560, 250],
    ["shrine", "house", 1180, 250],
    ["shrine", "post", 1760, 230],
    ["chest", "shut", 140, 430],
    ["chest", "open", 800, 420],
  ];
  for (const [kind, name, x, y] of places) drawPlace(d, kind, name, x, y, 1);
  citizen(d, 30, 290, 260);
  citizen(d, 31, 860, 440, -1);
  citizen(d, 32, 1330, 300);
  citizen(d, 37, 1600, 480, -1);
  // Piles and seams in groups of two to four.
  const groups: [PlaceKind, number, number, string[]][] = [
    ["pile", 120, 700, ["a", "c", "e"]],
    ["pile", 560, 660, ["b", "d"]],
    ["seam", 140, 920, ["slab", "ledge", "split", "twin"]],
    ["seam", 620, 900, ["step", "twin"]],
  ];
  for (const [kind, gx, gy, names] of groups)
    names.forEach((n, j) => {
      drawPlace(d, kind, n, gx + j * 66, gy + (j % 2) * 18, 1);
    });
  citizen(d, 33, 420, 780);
  citizen(d, 34, 820, 960, -1);
  // Pines in clumps of three to seven, back to front, and rocks along a crest.
  const clumps: [number, number, number[]][] = [
    [1060, 640, [0, 3, 5, 1]],
    [1320, 700, [2, 6, 4, 7, 0]],
    [1640, 650, [5, 7, 1]],
    [1180, 860, [4, 1, 6, 3, 2, 0]],
    [1720, 830, [3, 0, 2, 6]],
  ];
  for (const [cx, cy, list] of clumps) {
    const feet = list.map((b, j): [number, number, number] => [
      b,
      cx + ((j * 37) % 70) - 30 + j * 9,
      cy + ((j * 23) % 30) - 14,
    ]);
    feet.sort((u, v) => u[2] - v[2]);
    for (const [b, fx, fy] of feet) drawPine(d, b, fx, fy, (PINES[b] as { px: number }).px);
  }
  const crest: number[] = [];
  for (let i = 0; i <= 36; i++) crest.push(1010 + i * 24, 1000 - Math.sin(i / 6) * 30);
  d.curve(crest, 3, 9, false, 0.45);
  [5, 13, 21, 30].forEach((i, k) => {
    drawRock(d, (k * 2) % 5, crest[i * 2] as number, (crest[i * 2 + 1] as number) + 3, 1);
  });
  citizen(d, 35, 1460, 800);
  citizen(d, 36, 1860, 760, -1);
}

export function placeSheetsScene(): Scene {
  return {
    duration: 8,
    draw(d: Draw, t: number): void {
      const page = Math.floor(t);
      if (page === 0) kindPage(d, "dens at full size: colour and black", ["den"], 330);
      else if (page === 1) kindPage(d, "piles at full size: colour and black", ["pile"], 260);
      else if (page === 2) kindPage(d, "seams at full size: colour and black", ["seam"], 260);
      else if (page === 3)
        kindPage(
          d,
          "the chest shut and open, and three shrines, at full size",
          ["chest", "shrine"],
          300,
        );
      else if (page === 4) kindPage(d, "wrecks at full size: colour and black", ["wreck"], 300);
      else if (page === 5) pinePage(d);
      else if (page === 6) rockPage(d);
      else landingPage(d);
    },
  };
}
