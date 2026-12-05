// The model sheet pages (#550), one a second, for judging each drawing by
// itself: every citizen pose at 240 px (1 px a sheet unit) in colour and in
// solid black, then at landing size (40 px) with the four hats, in black,
// facing left and on the landing's washes, then at 80 and 120 px, then eight
// citizens from the sheet at 120 px on the deck beside the hull, among the
// crew the pen draws, then the bow, the pot and the sling carried on the ten
// drawings that aren't shots or blows, in colour and in black, and last six
// poses at each size from 60 to 120 px.

import {
  CITIZEN_POSES,
  CITIZEN_TALL,
  type CitizenLook,
  type CitizenPose,
  drawAboard,
  drawSheetCitizen,
  type ToolName,
} from "./citizen-sheet.ts";
import { deckScene } from "./deck.ts";
import type { Draw } from "./draw.ts";
import { lookOf } from "./figure.ts";
import type { Scene } from "./scenes.ts";

/** Sheet units drawn at a pixel each: the citizen at 200 px to the top of its head. */
const BIG = CITIZEN_TALL;
const LANDING = 40;
/** The citizen's height that draws its head 9 px across, as aboard on the wide frame. */
const ABOARD_9 = (CITIZEN_TALL * 9) / 78;
/** The deck's moment (the deck scene's first still), its crew, and open planks by the near rail. */
const DECK_T = 2.2;
const DECK_CREW = 15;

const who = (id: number, hat?: number): CitizenLook => {
  const l = lookOf(id);
  return { id, cloak: l.cloak, hood: l.hood, hat: hat ?? l.hat };
};

/** The tool each pose is drawn with on the sheet: the bow's two and the thrower's two, else the blade. */
export const toolOf = (p: CitizenPose): ToolName =>
  p === "draw" || p === "loose" ? "bow" : p === "wind" || p === "throw" ? "pot" : "blade";

/** Lettering sizes the face table has (lookdev/faces.ts). */
const TITLE = 24;

function label(d: Draw, s: string, x: number, y: number, size = 20): void {
  d.text(s, x, y, { face: "italic", size, align: 0.5, alpha: 0.7 });
}

/** Poses at 240 px: colour on the upper row, black on the lower, each with its name. */
function bigRows(
  d: Draw,
  poses: readonly CitizenPose[],
  xs: readonly number[],
  title: string,
): void {
  label(d, title, 960, 44, TITLE);
  poses.forEach((p, i) => {
    const x = xs[i] as number;
    const c = who(3 + i * 5);
    drawSheetCitizen(d, c, p, toolOf(p), x, 330, BIG, 1);
    label(d, p, x, 362);
    drawSheetCitizen(d, c, p, toolOf(p), x, 680, BIG, 1, true);
  });
}

/** The poses at landing size: a row for each hat, then black, then facing left. */
function landingRows(
  d: Draw,
  poses: readonly CitizenPose[],
  x0: number,
  step: number,
  y0: number,
): void {
  poses.forEach((p, i) => {
    const x = x0 + i * step;
    for (let h = 0; h < 4; h++)
      drawSheetCitizen(d, who(1 + h * 4 + (i % 4), h), p, toolOf(p), x, y0 + h * 62, LANDING, 1);
    drawSheetCitizen(d, who(20 + i), p, toolOf(p), x, y0 + 4 * 62, LANDING, 1, true);
  });
}

const IDLE_WALK: readonly CitizenPose[] = [
  "stand",
  "shift",
  "rest",
  "walkContact",
  "walkDown",
  "walkPassing",
  "walkUp",
];
const BLOWS: readonly CitizenPose[] = [
  "coil",
  "contact",
  "follow",
  "guard",
  "hit",
  "stoop",
  "down",
];

function idlePage(d: Draw): void {
  bigRows(
    d,
    IDLE_WALK,
    [130, 380, 640, 900, 1170, 1430, 1700],
    "citizen at 240 px: stand, two more idle drawings, the walk's four",
  );
  label(d, "at landing size, 40 px: the four hats, then black", 960, 716);
  landingRows(d, IDLE_WALK, 640, 100, 800);
}

function blowPage(d: Draw): void {
  bigRows(
    d,
    BLOWS,
    [150, 360, 640, 920, 1170, 1360, 1765],
    "citizen at 240 px: the blow's four, hit, stoop, down",
  );
  label(d, "at landing size, 40 px: the four hats, then black", 960, 716);
  landingRows(d, BLOWS, 600, 110, 800);
}

function shotPage(d: Draw): void {
  label(
    d,
    "citizen at 240 px: the bow's draw and loose, the thrower's wind and throw with a pot and a sling",
    960,
    44,
    TITLE,
  );
  const xs = [130, 420, 760, 1040, 1380, 1650];
  const list: [CitizenPose, ToolName][] = [
    ["draw", "bow"],
    ["loose", "bow"],
    ["wind", "pot"],
    ["throw", "pot"],
    ["wind", "sling"],
    ["throw", "sling"],
  ];
  list.forEach(([p, tool], i) => {
    const c = who(40 + i * 3);
    drawSheetCitizen(d, c, p, tool, xs[i] as number, 330, BIG, 1);
    label(d, `${p}, ${tool}`, xs[i] as number, 362);
    drawSheetCitizen(d, c, p, tool, xs[i] as number, 680, BIG, 1, true);
  });
  label(
    d,
    "aboard: head, hat and collar, at 120 px, at 40 px and with a 9 px head, colour and black",
    560,
    746,
  );
  for (let h = 0; h < 4; h++) {
    const c = who(50 + h, h);
    drawAboard(d, c, 110 + h * 200, 930, 120, 1);
    drawAboard(d, c, 110 + h * 200 + 95, 930, 120, 1, true);
    drawAboard(d, c, 910 + h * 60, 930, LANDING, 1);
    drawAboard(d, c, 910 + h * 60 + 28, 930, LANDING, 1, true);
    drawAboard(d, c, 910 + h * 60, 1010, ABOARD_9, 1);
    drawAboard(d, c, 910 + h * 60 + 22, 1010, ABOARD_9, 1, true);
  }
  // Six of them side by side, 12 px apart, as a row aboard on the wide frame.
  for (let i = 0; i < 6; i++) drawAboard(d, who(56 + i), 1170 + i * 12, 1010, ABOARD_9, 1);
  label(d, "at landing size: the four shots by hat, then black", 1500, 746);
  list.forEach(([p, tool], i) => {
    const x = 1210 + i * 115;
    for (let h = 0; h < 2; h++)
      drawSheetCitizen(d, who(60 + i + h, h * 2 + (i % 2)), p, tool, x, 830 + h * 62, LANDING, 1);
    drawSheetCitizen(d, who(70 + i), p, tool, x, 830 + 2 * 62, LANDING, 1, true);
  });
}

function landingPage(d: Draw): void {
  label(d, "every pose at landing size, 40 px, facing left: colour and black", 960, 44, TITLE);
  const step = 100;
  CITIZEN_POSES.forEach((p, i) => {
    const x = 90 + (i % 18) * step;
    drawSheetCitizen(d, who(80 + i), p, toolOf(p), x + 10, 130, LANDING, -1);
    drawSheetCitizen(d, who(80 + i), p, toolOf(p), x + 10, 200, LANDING, -1, true);
  });
  label(d, "on a wood's wash, on earth and on water", 960, 250);
  const grounds = [0x98b47e, 0x9c7b58, 0xa8c3c9];
  grounds.forEach((g, k) => {
    d.fill(d.box(70 + k * 600, 270, 650 + k * 600 - 20, 370), g, 0.45);
    for (let i = 0; i < 9; i++) {
      const p = CITIZEN_POSES[(i * 2 + k) % CITIZEN_POSES.length] as CitizenPose;
      drawSheetCitizen(
        d,
        who(100 + k * 9 + i),
        p,
        toolOf(p),
        110 + k * 600 + i * 60,
        350,
        LANDING,
        i % 3 ? 1 : -1,
      );
    }
  });
  label(d, "at 80 px, where the pen's roughness is half on", 960, 410);
  CITIZEN_POSES.forEach((p, i) => {
    if (i % 2) return;
    drawSheetCitizen(d, who(130 + i), p, toolOf(p), 110 + (i / 2) * 200, 540, 80, 1);
  });
  label(d, "at 120 px, with the pen's pressure and wander", 960, 600);
  CITIZEN_POSES.forEach((p, i) => {
    if (i % 2 === 0) return;
    drawSheetCitizen(
      d,
      who(150 + i),
      p,
      toolOf(p),
      120 + ((i - 1) / 2) * 200,
      790,
      120,
      i % 4 === 1 ? 1 : -1,
    );
  });
  label(d, "held: the same drawing on two frames is the same pixels", 960, 850);
  for (let i = 0; i < 6; i++)
    drawSheetCitizen(d, who(7), "stand", "blade", 700 + i * 90, 960, LANDING, 1);
}

/** The ten drawings that aren't shots or blows, which a citizen may make carrying any tool. */
const CARRYING: readonly CitizenPose[] = [...IDLE_WALK, "hit", "stoop", "down"];
const CARRIED: readonly ToolName[] = ["bow", "pot", "sling"];
/** Where each of the ten goes in a row, `step` apart, with room for down's length at the end. */
const carryX = (i: number, step: number, extra: number): number =>
  i * step + (i === CARRYING.length - 1 ? extra : 0);

/** The bow, the pot and the sling on each of the ten at 120 px, a row a tool. */
function carriedRows(d: Draw, black: boolean): void {
  CARRIED.forEach((tool, r) => {
    const y = 240 + r * 200;
    label(d, tool, 70, y - 60);
    CARRYING.forEach((p, i) => {
      const c = who(170 + r * 10 + i, i % 4);
      drawSheetCitizen(d, c, p, tool, 170 + carryX(i, 165, 70), y, 120, 1, black);
    });
  });
}

/** The carried tools at 120 px in colour, and at landing size with the four hats and in black. */
function carriedPage(d: Draw): void {
  label(
    d,
    "carried: the bow, the pot and the sling on the ten drawings, at 120 px",
    960,
    44,
    TITLE,
  );
  carriedRows(d, false);
  label(d, "at landing size, 40 px: the four hats, then black", 960, 700);
  CARRIED.forEach((tool, r) => {
    CARRYING.forEach((p, i) => {
      const x = 50 + r * 590 + carryX(i, 50, 40);
      for (let h = 0; h < 4; h++)
        drawSheetCitizen(d, who(200 + h * 10 + i, h), p, tool, x, 780 + h * 62, LANDING, 1);
      drawSheetCitizen(d, who(240 + i), p, tool, x, 780 + 4 * 62, LANDING, 1, true);
    });
  });
}

function carriedBlackPage(d: Draw): void {
  label(d, "carried, in black at 120 px", 960, 44, TITLE);
  carriedRows(d, true);
}

/**
 * Eight citizens from the sheet at 120 px on the deck among the pen's fifteen: a pose, a tool, a
 * hat and a facing each, on open planks.
 */
const DECK_SHEET: readonly [CitizenPose, ToolName, number, 1 | -1, number, number][] = [
  ["stand", "blade", 0, 1, 975, 762],
  ["shift", "blade", 1, -1, 340, 745],
  ["rest", "bow", 2, 1, 1560, 765],
  ["walkContact", "blade", 3, 1, 700, 765],
  ["guard", "blade", 0, -1, 1250, 775],
  ["draw", "bow", 1, 1, 480, 700],
  ["wind", "pot", 2, -1, 1460, 700],
  ["hit", "sling", 3, 1, 850, 770],
];

/** The deck as transit draws it, with eight citizens from the sheet at 120 px among the crew. */
function deckPage(d: Draw, deck: Scene): void {
  deck.draw(d, DECK_T);
  DECK_SHEET.forEach(([p, tool, hat, face, x, y], i) => {
    drawSheetCitizen(d, who(DECK_CREW + 1 + i, hat), p, tool, x, y, 120, face);
  });
}

/** The sizes where the wash comes off its line, the deck size's parts and the hatching come in. */
const SIZES = [60, 70, 80, 90, 96, 100, 120] as const;
const SIZE_FEET = [150, 250, 360, 480, 610, 745, 920] as const;
const SIZE_POSES: readonly [CitizenPose, ToolName][] = [
  ["stand", "blade"],
  ["walkPassing", "blade"],
  ["coil", "blade"],
  ["contact", "blade"],
  ["hit", "blade"],
  ["throw", "pot"],
];

/** Six poses at each size from 60 to 120 px, the same six citizens on every row. */
function sizesPage(d: Draw): void {
  label(
    d,
    "six poses at 60, 70, 80, 90, 96, 100 and 120 px: the wash off its line, the face, the mark and the kit's lines from 96, hatching from 100",
    960,
    40,
    TITLE,
  );
  SIZES.forEach((px, r) => {
    const y = SIZE_FEET[r] as number;
    label(d, `${px} px`, 90, y - 10);
    SIZE_POSES.forEach(([p, tool], i) => {
      drawSheetCitizen(d, who(300 + i, i % 4), p, tool, 330 + i * 260, y, px, 1);
    });
  });
}

export function modelSheetsScene(): Scene {
  const deck = deckScene(DECK_CREW);
  return {
    duration: 8,
    draw(d: Draw, t: number): void {
      const page = Math.floor(t);
      if (page === 0) idlePage(d);
      else if (page === 1) blowPage(d);
      else if (page === 2) shotPage(d);
      else if (page === 3) landingPage(d);
      else if (page === 4) deckPage(d, deck);
      else if (page === 5) carriedPage(d);
      else if (page === 6) carriedBlackPage(d);
      else sizesPage(d);
    },
  };
}
