// The model sheet pages (#550, redrawn on #612 and #613), one a second, for judging each drawing
// by itself, as docs/art.md section 5 sets them: the four families standing ready at 240 px;
// each family at hours 1, 10 and 100, with two mixed citizens; the four crests on both helms and
// the head aboard; every family at every step at 40 px beside the monsters, on the washes, on the
// night paper and in dull colours; the idle, walk and limp drawings at 120 px; each family's
// blow at 120 px and 40 px; one citizen at each size from 40 to 240 px; fifteen on the deck with
// their names; fifteen fighting on a Medium landing at 40 px; a hundred and fifty out on it; the
// haul bundle, empty to full with its pennants, at 240 px and at 40 px; a pole raised on its
// taker, at 240 px and at 40 px; then for each family its blows, its walk and limp, and its hurt
// drawings with `take`, at 240 px, 120 px and 40 px. The last pages compare
// the limp and stoop with the corresponding healthy drawings at those sizes.

import {
  CARRYING,
  CITIZEN_TALL,
  type CitizenLook,
  type CitizenPose,
  citizenShapes,
  drawAboard,
  drawingFor,
  drawingsOf,
  drawSheetCitizen,
  FAMILIES,
  type Family,
  type Haul,
  HEAD_ACROSS,
  type Hour,
  type Kit,
  kitAt,
  NO_HAUL,
  type Step,
  citizenPose as sheetPose,
  stepsOf,
} from "./citizen-sheet.ts";
import { GAIT_SECONDS } from "./city.ts";
import { countryScene } from "./countrydraw.ts";
import { deckCorners, drawTransitPlan, TRANSIT_TILE, TRANSIT_X, TRANSIT_Y } from "./deck.ts";
import type { Draw } from "./draw.ts";
import { lookOf } from "./figure.ts";
import { ACID, ADD } from "./fray.ts";
import { drawMarker, drawShaft, drawSwing } from "./fx.ts";
import { hash } from "./geom.ts";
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
import {
  cornerBoxes,
  drawCorners,
  drawFrameRule,
  drawPlacedTags,
  TagTimeline,
  type TagWant,
  tagSize,
} from "./stage.ts";
import { drawTopCity, STATIONS, WALK_SPEED } from "./topcity.ts";

/** Sheet units drawn at a pixel each. */
const BIG = CITIZEN_TALL;
const LANDING = 40;
/** The citizen's height that draws its head 9 px across, as aboard on the wide frame. */
const ABOARD_9 = (CITIZEN_TALL * 9) / HEAD_ACROSS;
/** The deck's moment: the deck scene's first still. */
const DECK_T = 2.2;
/** A citizen's height on the deck in transit with fifteen aboard. */
const DECK_PX = 120;
const HOURS: readonly Hour[] = [1, 10, 100];
const NIGHT_PAPER = 0x1d2742;

const who = (id: number, crest?: number, cloak?: number): CitizenLook => {
  const l = lookOf(id);
  return { id, cloak: cloak ?? l.cloak, hood: l.hood, hat: crest ?? l.hat };
};

/** The drawing a family lands its blow on, or shoots from, for the fights. */
const ACTION: Readonly<Record<Family, CitizenPose>> = {
  blade: "contact",
  maul: "maulContact",
  spear: "thrustContact",
  bow: "draw",
};

/** Lettering sizes the face table has (lookdev/faces.ts). */
const TITLE = 24;

function label(d: Draw, s: string, x: number, y: number, size = 20): void {
  d.text(s, x, y, { face: "italic", size, align: 0.5, alpha: 0.7 });
}

/** The four families ready at hour 10, 240 px, colour over black. */
function readyPage(d: Draw): void {
  label(
    d,
    "standing ready at hour 10, 240 px: blade, maul, spear and bow, then black",
    960,
    44,
    TITLE,
  );
  FAMILIES.forEach((fam, i) => {
    const x = 200 + i * 460;
    const c = who(3 + i * 5, i);
    drawSheetCitizen(d, c, "stand", kitAt(10, fam), x, 440, BIG, 1);
    label(d, fam, x, 472);
    drawSheetCitizen(d, c, "stand", kitAt(10, fam), x, 860, BIG, 1, true);
  });
  label(d, "held: the same drawing on two frames is the same pixels", 960, 930);
  for (let i = 0; i < 6; i++)
    drawSheetCitizen(d, who(7), "stand", kitAt(10, "spear"), 700 + i * 90, 1030, LANDING, 1);
}

/** Citizens at 240 px in colour over black, then at 40 px in colour and black, a column each. */
function growthRows(
  d: Draw,
  cast: readonly [CitizenLook, Kit, string][],
  step: number,
  x0: number,
): void {
  cast.forEach(([c, k, name], i) => {
    const x = x0 + i * step;
    drawSheetCitizen(d, c, "stand", k, x, 400, BIG, 1);
    drawSheetCitizen(d, c, "stand", k, x, 790, BIG, 1, true);
    label(d, name, x + 10, 822);
    drawSheetCitizen(d, c, "stand", k, x - 14, 920, LANDING, 1);
    drawSheetCitizen(d, c, "stand", k, x + 36, 920, LANDING, 1, true);
  });
}

/** The blade and the maul at hours 1, 10 and 100. */
function growthPageA(d: Draw): void {
  label(
    d,
    "growing: the blade and the maul at hours 1, 10 and 100, at 240 px and 40 px, colour and black",
    960,
    1030,
    TITLE,
  );
  const cast = (["blade", "maul"] as const).flatMap((fam, f) =>
    HOURS.map((h): [CitizenLook, Kit, string] => [
      who(40 + f * 7, f),
      kitAt(h, fam),
      `${fam}, hour ${h}`,
    ]),
  );
  growthRows(d, cast, 300, 140);
}

/** The spear and the bow at hours 1, 10 and 100, and two mixed citizens. */
function growthPageB(d: Draw): void {
  label(
    d,
    "growing: the spear and the bow at hours 1, 10 and 100; level 58 with no coat, level 6 with a third-base blade",
    960,
    1030,
    TITLE,
  );
  const cast: [CitizenLook, Kit, string][] = (["spear", "bow"] as const).flatMap((fam, f) =>
    HOURS.map((h): [CitizenLook, Kit, string] => [
      who(54 + f * 7, 2 + f),
      kitAt(h, fam),
      `${fam}, hour ${h}`,
    ]),
  );
  cast.push([who(68, 1), { family: "maul", ...stepsOf(58, null, 25) }, "level 58, no coat"]);
  cast.push([who(69, 3), { family: "blade", ...stepsOf(6, null, 60) }, "level 6, base 3 blade"]);
  growthRows(d, cast, 232, 110);
}

/** The four crests on each helm at 240 px and 40 px, colour and black; then the head aboard. */
function crestPage(d: Draw): void {
  const kits: Kit[] = [kitAt(10, null), kitAt(100, null)];
  for (let crest = 0; crest < 4; crest++)
    kits.forEach((k, s) => {
      const x = 130 + (crest * 2 + s) * 236;
      const c = who(60 + crest, crest);
      drawSheetCitizen(d, c, "stand", k, x, 355, BIG, 1);
      drawSheetCitizen(d, c, "stand", k, x, 700, BIG, 1, true);
      label(d, `crest ${crest}, ${s ? "brass" : "iron"}`, x, 728);
      drawSheetCitizen(d, c, "stand", k, x - 30, 805, LANDING, 1);
      drawSheetCitizen(d, c, "stand", k, x + 30, 805, LANDING, 1, true);
    });
  label(
    d,
    "the four crests on the iron helm and the brass one at 240 px and 40 px, colour and black; under them the head aboard at 9 px across and at 40 px, each step with each crest",
    960,
    862,
  );
  for (let step = 0; step < 3; step++)
    for (let crest = 0; crest < 4; crest++) {
      const c = who(70 + step * 4 + crest, crest);
      const x = 120 + (step * 4 + crest) * 145;
      drawAboard(d, c, step as Step, x, 940, ABOARD_9, 1);
      drawAboard(d, c, step as Step, x + 22, 940, ABOARD_9, 1, true);
      drawAboard(d, c, step as Step, x + 5, 1050, LANDING, 1);
      drawAboard(d, c, step as Step, x + 45, 1050, LANDING, 1, true);
    }
  // Six side by side, 12 px apart, as a row aboard on the wide frame.
  for (let i = 0; i < 6; i++)
    drawAboard(d, who(90 + i), (i % 3) as Step, 1830 + (i - 3) * 12, 940, ABOARD_9, 1);
}

/** Every family at every step at 40 px: x of each column, and its family and hour. */
const ROW: readonly [number, Family, Hour][] = FAMILIES.flatMap((fam, f) =>
  HOURS.map((h, k): [number, Family, Hour] => [90 + (f * 3 + k) * 118, fam, h]),
);

/** A hound, a brute and an elite awake at the end of a row, at their landing sizes. */
function monsters(d: Draw, y: number, black = false, face: 1 | -1 = -1): void {
  const w = { wake: 2, black };
  drawMonster(d, houndShapes("stand", 1), 1560, y, HOUND_PX, HOUND_TALL, face, 301, "stand", w);
  drawMonster(d, bruteShapes("stand"), 1680, y, BRUTE_PX, BRUTE_TALL, face, 302, "stand", w);
  drawMonster(
    d,
    bruteShapes("stand", { elite: true }),
    1820,
    y,
    BRUTE_ELITE_PX,
    BRUTE_TALL,
    face,
    303,
    "stand",
    w,
  );
}

/** The landing-size rows: colour, black, facing left on a wood, on the night paper, in dull colours. */
function landingPage(d: Draw): void {
  label(
    d,
    "every family at hours 1, 10 and 100 at 40 px, beside a hound, a brute and an elite",
    960,
    34,
    TITLE,
  );
  const row = (y: number, black: boolean, face: 1 | -1, cloak?: number): void =>
    ROW.forEach(([x, fam, h], i) => {
      drawSheetCitizen(
        d,
        who(110 + i, i % 4, cloak),
        "stand",
        kitAt(h, fam),
        x,
        y,
        LANDING,
        face,
        black,
      );
    });
  label(d, "colour", 50, 110);
  row(150, false, 1);
  monsters(d, 150);
  label(d, "black", 50, 210);
  row(250, true, 1);
  monsters(d, 250, true);
  d.fill(d.box(30, 280, 1890, 370), 0x6f8f78, 0.45);
  row(350, false, -1);
  monsters(d, 350, false, 1);
  d.fill(d.box(30, 390, 1890, 480), NIGHT_PAPER, 1);
  row(460, false, 1);
  monsters(d, 460);
  label(d, "facing left on a wood's wash, then on the night paper", 960, 520);
  const dull: readonly [number, string][] = [
    [0x6b4f33, "brown"],
    [0x7b7e80, "grey"],
    [0x2a292d, "near black"],
  ];
  dull.forEach(([cloak, name], r) => {
    label(d, name, 960, 560 + r * 110);
    row(650 + r * 110, false, 1, cloak);
    monsters(d, 650 + r * 110);
  });
  label(d, "the same rows in a brown, a grey and a near-black chatter colour", 960, 1000);
}

/** The idle, walk and limp drawings for each family at 120 px, hour 10 and 100 on alternate rows. */
function walkPage(d: Draw): void {
  label(
    d,
    "stand, two more idle drawings, the walk's four and the limp's two, each family at 120 px",
    960,
    34,
    TITLE,
  );
  FAMILIES.forEach((fam, f) => {
    const h: Hour = f % 2 ? 100 : 10;
    label(d, `${fam}, hour ${h}`, 80, 200 + f * 250);
    CARRYING.forEach((p, i) => {
      drawSheetCitizen(d, who(80 + f, f), p, kitAt(h, fam), 240 + i * 186, 250 + f * 250, 120, 1);
    });
  });
}

/**
 * The drawings a family's pages show: its blows with guard, its walk and limp, and its hurt with
 * the pickup.
 */
const BLOW_PAGE = (fam: Family): CitizenPose[] => [
  ...drawingsOf(fam).filter(
    (p) => !CARRYING.includes(p) && !HURT.includes(p) && p !== "deckDown" && p !== "guard",
  ),
  "guard",
];
const MOVING: readonly CitizenPose[] = [
  "walkContact",
  "walkDown",
  "walkPassing",
  "walkUp",
  "limpContact",
  "limpPassing",
];
const HURT: readonly CitizenPose[] = ["hit", "fall", "stoop", "down", "take"];

/** How far a drawing reaches behind and in front of its feet, drawn `px` tall. */
function reach(p: CitizenPose, k: Kit, px: number): readonly [number, number] {
  const s = px / CITIZEN_TALL;
  let x0 = Infinity;
  let x1 = -Infinity;
  for (const sh of citizenShapes(drawingFor(p, k.family, px), k, 0))
    if (sh.role !== "shadow")
      for (let i = 0; i < sh.pts.length; i += 2) {
        x0 = Math.min(x0, sh.pts[i] as number);
        x1 = Math.max(x1, sh.pts[i] as number);
      }
  return [x0 * s, x1 * s];
}

/** How far the tallest of these drawings reaches above its feet, with any crest, drawn `px` tall. */
function rise(poses: readonly CitizenPose[], k: Kit, px: number): number {
  let y0 = 0;
  for (const p of poses)
    for (const crest of [0, 1, 2, 3])
      for (const sh of citizenShapes(drawingFor(p, k.family, px), k, crest))
        for (let i = 1; i < sh.pts.length; i += 2) y0 = Math.min(y0, sh.pts[i] as number);
  return (-y0 * px) / CITIZEN_TALL;
}

/** Where each drawing's feet go across the page so the drawings, `px` tall, sit apart evenly. */
function columns(poses: readonly CitizenPose[], k: Kit, px: number): number[] {
  const boxes = poses.map((p) => reach(p, k, px));
  const used = boxes.reduce((a, [x0, x1]) => a + x1 - x0, 0);
  const gap = (1840 - used) / (poses.length + 1);
  // Too wide to sit apart (a maul's head reaches over the next one's cape, which is lower down):
  // the first and last on the page's edges, the rest evenly between.
  if (gap < 10) {
    const first = 40 - (boxes[0]?.[0] ?? 0);
    const last = 1880 - (boxes[boxes.length - 1]?.[1] ?? 0);
    return boxes.map((_, i) => first + ((last - first) * i) / Math.max(1, boxes.length - 1));
  }
  let at = 40 + gap;
  return boxes.map(([x0, x1]) => {
    const x = at - x0;
    at += x1 - x0 + gap;
    return x;
  });
}

/**
 * A family's drawings: at 240 px in colour and in black, at the deck's 120 px at another hour,
 * and at 40 px in colour and black, each column one drawing with its name under it. A page whose
 * drawings stand too tall for that (the spear upright, its haft half again the citizen's height)
 * draws its two big rows smaller, at the size that fits, and says so in its title.
 */
function familyPage(d: Draw, fam: Family, what: string, poses: readonly CitizenPose[]): void {
  const f = FAMILIES.indexOf(fam);
  const h: Hour = f % 2 ? 100 : 10;
  const other: Hour = f % 2 ? 10 : 100;
  const c = who(140 + f, f);
  const k = kitAt(h, fam);
  const deck = kitAt(other, fam);
  // Leave room below the black row for its shadow and extra paper above the deck spear point.
  const tall = rise(poses, k, BIG);
  const deckTall = rise(poses, deck, DECK_PX);
  const deckGap = fam === "spear" ? 32 : 14;
  const fits = 46 + tall <= 385 && 385 + 14 + tall <= 722 && 722 + deckGap + deckTall <= 890;
  const px = fits
    ? BIG
    : Math.min(BIG, Math.floor((BIG * (930 - 60 - deckGap - deckTall)) / (2 * tall)));
  const big = (tall * px) / BIG;
  const rows = fits ? [385, 722, 890] : [46 + big, 60 + 2 * big, 60 + 2 * big + deckGap + deckTall];
  const [colour, black, small] = rows as [number, number, number];
  label(
    d,
    `${fam}: ${what} at ${px} px in colour and black, hour ${h}; at 120 px, hour ${other}; at 40 px in colour and black`,
    960,
    34,
    TITLE,
  );
  const xs = columns(poses, k, px);
  poses.forEach((p, i) => {
    const x = xs[i] as number;
    drawSheetCitizen(d, c, p, k, x, colour, px, 1);
    drawSheetCitizen(d, c, p, k, x, black, px, 1, true);
    drawSheetCitizen(d, c, p, deck, x, small, DECK_PX, 1);
    // At 40 px the colour drawing and the black one side by side under the column.
    const [x0, x1] = reach(p, k, LANDING);
    const left = x - (x1 - x0) / 2 - 6;
    drawSheetCitizen(d, c, p, k, left, 1000, LANDING, 1);
    drawSheetCitizen(d, c, p, k, left + (x1 - x0) + 12, 1000, LANDING, 1, true);
    label(d, p, x, 1050);
  });
}

type FamilyPage = readonly [Family, string, readonly CitizenPose[]];

/** The family pages after the haul and the raised pole: each family's blows, then each one's walk and limp, then its hurt and `take`. */
const FAMILY_PAGES: readonly FamilyPage[] = [
  ...FAMILIES.map((f): FamilyPage => [f, "its blow and guard", BLOW_PAGE(f)]),
  ...FAMILIES.map((f): FamilyPage => [f, "the walk and the limp, carried", MOVING]),
  ...FAMILIES.map((f): FamilyPage => [f, "hit, fall, stoop, down and take", HURT]),
];

const INJURY_PAGES: readonly FamilyPage[] = [
  ...FAMILIES.map(
    (f): FamilyPage => [
      f,
      "walk and limp",
      ["walkContact", "limpContact", "walkPassing", "limpPassing"],
    ],
  ),
  ...FAMILIES.map((f): FamilyPage => [f, "guard and stoop", ["guard", "stoop"]]),
];

/** The same kit in each drawing, in colour and solid black at all three sizes. */
function injuryPage(d: Draw, fam: Family, what: string, poses: readonly CitizenPose[]): void {
  const f = FAMILIES.indexOf(fam);
  const c = who(140 + f, f);
  const kit = kitAt(10, fam);
  // The upright spear reaches above the head even on the 240 px drawings.
  const [colourY, blackY, deckY, landingY, labelY] =
    fam === "spear" ? [420, 767, 961, 1036, 1066] : [355, 710, 907, 1000, 1050];
  const blackOffset = fam === "spear" ? 26 : 0;
  label(d, `${fam} ${what} at 240 px, 120 px and 40 px`, 960, 34, TITLE);
  const xs = columns(poses, kit, BIG);
  poses.forEach((p, i) => {
    const x = xs[i] as number;
    drawSheetCitizen(d, c, p, kit, x, colourY, BIG, 1);
    drawSheetCitizen(d, c, p, kit, x + blackOffset, blackY, BIG, 1, true);
    for (const [px, y] of [
      [DECK_PX, deckY],
      [LANDING, landingY],
    ] as const) {
      const [left, right] = reach(p, kit, px);
      drawSheetCitizen(d, c, p, kit, x - right - 6, y, px, 1);
      drawSheetCitizen(d, c, p, kit, x - left + 6, y, px, 1, true);
    }
    label(d, p, x, labelY);
  });
}

/** What each haul page column carries: empty, part full, part with a rare, full with a rare and a unique, full with four. */
const HAULS: readonly Haul[] = [
  NO_HAUL,
  { fill: 1, pennants: [] },
  { fill: 1, pennants: [2] },
  { fill: 2, pennants: [2, 3] },
  { fill: 2, pennants: [2, 2, 3, 2] },
];

/**
 * The haul bundle on its back: each family walking at 240 px with nothing, part full, part full
 * with a rare, full with a rare and a unique, and full with four pennants; then the same at 40
 * px in colour and in black, facing both ways.
 */
function haulPage(d: Draw): void {
  label(
    d,
    "the haul: empty, part full, a rare, full with a rare and a unique, full with four",
    960,
    // Under the rows: the spear at 240 px reaches the top of the page.
    1060,
    TITLE,
  );
  HAULS.forEach((h, i) => {
    const fam = FAMILIES[i % 4] as Family;
    const hour: Hour = i % 2 ? 100 : 10;
    drawSheetCitizen(
      d,
      who(120 + i, i % 4),
      "walkPassing",
      kitAt(hour, fam),
      230 + i * 370,
      410,
      BIG,
      1,
      false,
      h,
    );
  });
  const fallen = who(120, 0);
  const fallenKit = kitAt(10, "blade");
  const partial: Haul = { fill: 1, pennants: [] };
  const full: Haul = { fill: 2, pennants: [2, 3] };
  drawSheetCitizen(d, fallen, "down", fallenKit, 545, 582, BIG, 1, false, partial);
  drawSheetCitizen(d, fallen, "down", fallenKit, 1325, 582, BIG, 1, false, full);
  label(d, "down, part full", 455, 615);
  label(d, "down, full", 1235, 615);
  for (const black of [false, true])
    for (const face of [1, -1] as const)
      FAMILIES.forEach((fam, f) => {
        HAULS.forEach((h, i) => {
          const x = 120 + f * 450 + i * 80;
          const y = 702 + (black ? 200 : 0) + (face < 0 ? 100 : 0);
          const hour: Hour = HOURS[(f + i) % 3] as Hour;
          const pose: CitizenPose = i % 2 ? "walkContact" : "stand";
          drawSheetCitizen(
            d,
            who(130 + f * 5 + i, f),
            pose,
            kitAt(hour, fam),
            x,
            y,
            LANDING,
            face,
            black,
            h,
          );
        });
      });
}

/**
 * What the raise page draws (docs/art.md, section 10, Loot, rule 7): the pose, the family and
 * hour, the mark, seconds since its drop was planted (a drawing a tenth), and whether it is the
 * pickup's drawing, with the pole in the reaching hand.
 */
const RAISES: readonly {
  pose: CitizenPose;
  fam: Family;
  hour: Hour;
  rarity: number;
  age: number;
  inHand: boolean;
}[] = [
  { pose: "take", fam: "blade", hour: 10, rarity: 2, age: 0.35, inHand: true },
  { pose: "stand", fam: "maul", hour: 10, rarity: 2, age: 0.15, inHand: false },
  { pose: "stand", fam: "bow", hour: 10, rarity: 2, age: 0.25, inHand: false },
  { pose: "walkPassing", fam: "blade", hour: 100, rarity: 2, age: 0.5, inHand: false },
  { pose: "stand", fam: "maul", hour: 100, rarity: 3, age: 1.3, inHand: false },
  { pose: "walkContact", fam: "bow", hour: 1, rarity: ADD, age: 0.5, inHand: false },
  { pose: "stand", fam: "blade", hour: 1, rarity: ACID, age: 0.5, inHand: false },
  { pose: "stand", fam: "spear", hour: 100, rarity: 2, age: 0.5, inHand: false },
];

/** A raised pole's length, as it stood in the ground: one and a half citizens, a unique two and a half. */
const poleTall = (rarity: number, px: number): number => px * (rarity === 3 ? 2.5 : 1.5);

/** A citizen from RAISES at (x, y), `px` tall, its pole behind it, then the citizen and its sack. */
function drawRaisedOne(
  d: Draw,
  r: (typeof RAISES)[number],
  i: number,
  x: number,
  y: number,
  px: number,
  face: 1 | -1,
  black: boolean,
): void {
  const kit = kitAt(r.hour, r.fam);
  const p = sheetPose(r.pose, r.fam, kit.coat);
  const a = (r.inHand ? p.anchors.grip : p.anchors.pack) as { x: number; y: number };
  const k = px / CITIZEN_TALL;
  const pole = (): void =>
    drawMarker(
      d,
      x + a.x * k * face,
      y + a.y * k,
      r.rarity,
      poleTall(r.rarity, px),
      r.age,
      r.age,
      50 + i,
      r.rarity === 3 ? "Nine Lives" : "",
      { flag: face === 1 ? -1 : 1, black },
    );
  // Behind the figure, so the reaching fist is drawn over the pole's foot.
  pole();
  drawSheetCitizen(d, who(140 + i, i % 4), r.pose, kit, x, y, px, face, black, {
    fill: 1,
    pennants: [],
  });
}

/**
 * A pole raised on its taker at 240 px: `take` with the pole in hand, the pole on the back with no
 * flag, half and whole, a unique with its slip, an Add, an Acid, and a rare on a spear carrier
 * beside its banner. The pole is at its length in the ground; its flag and slip are drawn at their
 * landing size, as on the landing.
 */
function raisePage(d: Draw): void {
  label(
    d,
    "a pole raised, 240 px: take, the back with no flag, half, whole; a unique, an Add, an Acid, a spear",
    960,
    34,
    TITLE,
  );
  RAISES.forEach((r, i) => {
    drawRaisedOne(d, r, i, 150 + i * 232, 1000, BIG, 1, false);
  });
}

/** The same at 40 px, in colour and in black, facing both ways. */
function raisePageSmall(d: Draw): void {
  label(d, "a pole raised, 40 px: colour then black, each facing both ways", 960, 34, TITLE);
  for (const black of [false, true])
    for (const face of [1, -1] as const)
      RAISES.forEach((r, i) => {
        const row = (black ? 2 : 0) + (face < 0 ? 1 : 0);
        drawRaisedOne(d, r, i, 260 + i * 200, 330 + row * 230, LANDING, face, black);
      });
}

/**
 * Each family's blow side by side: its wind-up, the drawing it lands on and its follow-through,
 * at 120 px and at 40 px in colour and black, the blade and the maul over the spear and the bow.
 */
function actionPage(d: Draw): void {
  label(
    d,
    "each family's own blow: wound up, landed and followed through, at 120 px and at 40 px",
    960,
    34,
    TITLE,
  );
  FAMILIES.forEach((fam, f) => {
    const k = kitAt(f % 2 ? 100 : 10, fam);
    const row = Math.floor(f / 2);
    const beats = (["coil", "contact", "follow"] as const).map((p) => drawingFor(p, fam));
    // The bow has no follow-through of its own: it stands to guard after the loose.
    if (beats[2] === beats[1]) beats[2] = "guard";
    beats.forEach((p, n) => {
      const x = 120 + (f % 2) * 960 + n * 300;
      const y = 300 + row * 460;
      drawSheetCitizen(d, who(100 + f, f), p, k, x, y, DECK_PX, 1);
      drawSheetCitizen(d, who(100 + f, f), p, k, x, y + 110, LANDING, 1);
      drawSheetCitizen(d, who(100 + f, f), p, k, x + 90, y + 110, LANDING, 1, true);
      label(d, p, x + 40, y + 150);
    });
  });
}

/** The sizes from landing to sheet: where the wash comes off its line, the deck's parts, hatching. */
const SIZES = [40, 60, 80, 96, 120, 240] as const;

/** One citizen at each size from 40 to 240 px, and the hour-1, 10 and 100 blade at 120. */
function sizesPage(d: Draw): void {
  label(
    d,
    "one citizen at 40, 60, 80, 96, 120 and 240 px: the wash off its line from 60, the face, the mark and the kit's lines from 96, hatching from 100",
    960,
    34,
    TITLE,
  );
  let x = 120;
  SIZES.forEach((px) => {
    drawSheetCitizen(d, who(200, 0), "stand", kitAt(100, "blade"), x, 520, px, 1);
    label(d, `${px} px`, x, 552);
    x += Math.max(90, px * 0.9 + 70);
  });
  label(d, "hour 1, 10 and 100 for each family at 96 px, the deck's size", 960, 640);
  FAMILIES.forEach((fam, f) => {
    HOURS.forEach((h, k) => {
      drawSheetCitizen(
        d,
        who(210 + f, f),
        "stand",
        kitAt(h, fam),
        110 + (f * 3 + k) * 150,
        900,
        96,
        1,
      );
    });
  });
}

/** Fifteen aboard: who, family, hour, and whether they are in action. */
const CREW: readonly [number, Family, Hour, boolean][] = [
  [1, "spear", 10, false],
  [2, "maul", 100, false],
  [3, "blade", 10, false],
  [4, "bow", 1, false],
  [5, "spear", 10, false],
  [6, "blade", 1, false],
  [7, "blade", 100, false],
  [8, "bow", 10, true],
  [9, "maul", 1, false],
  [10, "spear", 100, false],
  [11, "blade", 10, false],
  [12, "maul", 10, false],
  [13, "bow", 100, false],
  [14, "spear", 1, false],
  [15, "blade", 10, true],
];

/**
 * The deck in transit as deck.ts lays it out, with the fifteen drawn from the sheet at deck size
 * and named. Where each stands is kept from the drawing for the tags.
 */
function deckScene(): (d: Draw, t: number) => void {
  const crowd = CREW.map(([id]) => lookOf(id));
  const feet = new Map<number, [number, number]>();
  const corners = deckCorners(crowd, 15, DECK_T);
  const tags = new TagTimeline(() => {
    const taken = cornerBoxes(corners);
    const wants: TagWant[] = [];
    for (const [id, [x, y]] of feet) {
      taken.push(x - DECK_PX * 0.45, y - DECK_PX * 1.25, x + DECK_PX * 0.55, y);
      const look = lookOf(id);
      wants.push({
        key: id,
        x,
        y: y - DECK_PX * 1.25,
        name: look.name,
        rgb: look.cloak,
        size: tagSize(),
        feet: [x, y, DECK_PX],
      });
    }
    return { wants, taken, must: true };
  });
  return (d: Draw, t: number): void => {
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
      size: DECK_PX,
      crew: [],
      lantern: 0,
      more: (P: (x: number, y: number, z: number) => [number, number], H: number) =>
        CREW.map(([id, fam, hour, acting], i) => {
          const s = STATIONS[i];
          const spot = s && s.z <= 0 ? s : { x: 3.9, y: 1.6, face: -1 };
          // The gunners stand clear of their guns, inboard.
          const x = spot.x < -6 ? -6.0 : spot.x > 6 ? 6.0 : spot.x;
          return {
            y: spot.y,
            draw: () => {
              const [fx, fy] = P(x, spot.y, H);
              feet.set(id, [fx, fy]);
              const pose: CitizenPose = acting ? ACTION[fam] : "stand";
              drawSheetCitizen(
                d,
                who(id),
                pose,
                kitAt(hour, fam),
                fx,
                fy,
                DECK_PX,
                spot.face >= 0 ? 1 : -1,
              );
            },
          };
        }),
    };
    drawTransitPlan(d, city.ox, city.oy, city.T, t * WALK_SPEED, 1);
    drawTopCity(d, city);
    drawCorners(d, deckCorners(crowd, 15, t));
    drawPlacedTags(d, tags.get(t));
    drawFrameRule(d);
  };
}

/** A citizen out on the landing. */
interface Fighter {
  readonly id: number;
  readonly fam: Family;
  readonly hour: Hour;
  readonly act: boolean;
  readonly x: number;
  readonly y: number;
  readonly face: 1 | -1;
}

/** Fifteen out on the landing in four fights, on four sides of the city. */
const FIGHTERS: readonly Fighter[] = [
  // Upper left: three hounds and their leader.
  { id: 1, fam: "blade", hour: 10, act: true, x: 570, y: 475, face: 1 },
  { id: 2, fam: "spear", hour: 1, act: false, x: 535, y: 520, face: 1 },
  { id: 3, fam: "bow", hour: 10, act: true, x: 537, y: 425, face: 1 },
  { id: 4, fam: "maul", hour: 100, act: false, x: 645, y: 555, face: 1 },
  // Upper right: a brute.
  { id: 5, fam: "maul", hour: 10, act: true, x: 1500, y: 300, face: -1 },
  { id: 6, fam: "bow", hour: 1, act: true, x: 1590, y: 250, face: -1 },
  { id: 7, fam: "blade", hour: 100, act: false, x: 1545, y: 360, face: -1 },
  // Lower left: the mites' heap and a hound.
  { id: 8, fam: "spear", hour: 10, act: true, x: 605, y: 780, face: 1 },
  { id: 9, fam: "blade", hour: 1, act: false, x: 685, y: 820, face: 1 },
  { id: 10, fam: "spear", hour: 100, act: true, x: 670, y: 750, face: 1 },
  { id: 11, fam: "bow", hour: 1, act: false, x: 575, y: 835, face: 1 },
  // Lower right: the brute's elite and two hounds.
  { id: 12, fam: "blade", hour: 10, act: true, x: 1420, y: 800, face: 1 },
  { id: 13, fam: "bow", hour: 100, act: true, x: 1340, y: 760, face: 1 },
  { id: 14, fam: "maul", hour: 100, act: false, x: 1375, y: 860, face: 1 },
  { id: 15, fam: "spear", hour: 1, act: false, x: 1440, y: 880, face: 1 },
];

/** The fights' monsters, the blows and shots in the air, then the citizens over them. */
function fightPage(d: Draw, land: Scene): void {
  land.draw(d, 2);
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
      x,
      y,
      HOUND_PX * (leader ? LEADER : 1),
      HOUND_TALL,
      -1,
      id,
      pose,
      awake,
    );
  hound("lunge", 0, 625, 475, 201);
  hound("stalk", 1, 695, 510, 202);
  hound("stand", 2, 735, 460, 203, true);
  hound("walkContact", 1, 695, 570, 204);
  drawMonster(d, bruteShapes("rear"), 1440, 320, BRUTE_PX, BRUTE_TALL, 1, 205, "rear", awake);
  drawHeap(d, 745, 795, MITE_PX, awake);
  hound("lunge", 2, 735, 850, 206);
  drawMonster(
    d,
    bruteShapes("contact", { elite: true }),
    1520,
    830,
    BRUTE_ELITE_PX,
    BRUTE_TALL,
    -1,
    207,
    "contact",
    awake,
  );
  hound("stalk", 0, 1490, 760, 208);
  hound("walkUp", 2, 1500, 900, 209);
  drawSwing(d, 593, 457, 22, -0.3, 2.2, 0.05, c(1), 11);
  drawShaft(d, 575, 437, 24, 1, 0.12, c(3), false, 14);
  drawSwing(d, 1478, 288, 24, Math.PI + 0.4, -2.2, 0.08, c(5), 12);
  drawShaft(d, 1560, 240, 24, -1, 0.1, c(6), false, 16);
  drawSwing(d, 1444, 790, 22, -0.4, 2.1, 0.04, c(12), 13);
  drawShaft(d, 1420, 762, 26, 1, 0.05, c(13), false, 15);
  for (const f of FIGHTERS) {
    const pose: CitizenPose = f.act ? ACTION[f.fam] : "stand";
    drawSheetCitizen(d, who(f.id), pose, kitAt(f.hour, f.fam), f.x, f.y, LANDING, f.face);
  }
}

/** Where the packs of the hundred and fifty stand: round the city, clear of the hull. */
const PACKS: readonly [number, number][] = [
  [330, 300],
  [560, 230],
  [800, 190],
  [1120, 190],
  [1370, 230],
  [1600, 300],
  [1700, 520],
  [1600, 760],
  [1370, 880],
  [1120, 930],
  [800, 930],
  [560, 880],
  [330, 760],
  [230, 520],
  [450, 520],
  [1480, 520],
];

/** A hundred and fifty out at 40 px, in packs round the city, a third of them in action. */
function crowdPage(d: Draw, land: Scene): void {
  land.draw(d, 2);
  const placed: [number, number, number][] = [];
  for (let i = 0; i < 150; i++) {
    const [px, py] = PACKS[i % PACKS.length] as [number, number];
    const k = Math.floor(i / PACKS.length);
    const a = k * 2.4 + hash(i, 3) * 0.6;
    const r = 18 + k * 9;
    placed.push([px + Math.cos(a) * r * 1.4, py + Math.sin(a) * r * 0.7, i]);
  }
  placed.sort((a, b) => a[1] - b[1]);
  for (const [x, y, i] of placed) {
    const fam = FAMILIES[i % 4] as Family;
    const hour = HOURS[Math.floor(i / 4) % 3] as Hour;
    const act = i % 3 === 0;
    drawSheetCitizen(
      d,
      who(400 + i),
      act ? ACTION[fam] : "stand",
      kitAt(hour, fam),
      x,
      y,
      LANDING,
      x < 960 ? 1 : -1,
    );
  }
}

export function modelSheetsScene(): Scene {
  // The landing takes a second or two to grow, so it and the deck are made on the first page that
  // draws them.
  let landing: Scene | undefined;
  let deckDraw: ((d: Draw, t: number) => void) | undefined;
  const land = (): Scene => {
    landing ??= countryScene("Medium");
    return landing;
  };
  const deck = (d: Draw, t: number): void => {
    deckDraw ??= deckScene();
    deckDraw(d, t);
  };
  return {
    duration: 14 + FAMILY_PAGES.length + INJURY_PAGES.length,
    draw(d: Draw, t: number): void {
      const page = Math.floor(t);
      if (page === 0) readyPage(d);
      else if (page === 1) growthPageA(d);
      else if (page === 2) growthPageB(d);
      else if (page === 3) crestPage(d);
      else if (page === 4) landingPage(d);
      else if (page === 5) walkPage(d);
      else if (page === 6) actionPage(d);
      else if (page === 7) sizesPage(d);
      else if (page === 8) deck(d, DECK_T);
      else if (page === 9) fightPage(d, land());
      else if (page === 10) crowdPage(d, land());
      else if (page === 11) haulPage(d);
      else if (page === 12) raisePage(d);
      else if (page === 13) raisePageSmall(d);
      else {
        const family = FAMILY_PAGES[page - 14];
        const injury = INJURY_PAGES[page - 14 - FAMILY_PAGES.length];
        if (family) familyPage(d, ...family);
        else if (injury) injuryPage(d, ...injury);
      }
    },
  };
}
