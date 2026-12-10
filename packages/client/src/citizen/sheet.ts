// The citizen sheet's pages, at `?citizen=<page>`: 1920 by 1080 in Canvas 2D,
// a size being the standing figure's height in pixels from sole to crown.
// Frames at 65 px and under come from the baked bitmaps the live landing
// draws (with the outer contour); larger ones are painted straight. The pages
// are the ones the art brief on #853 asks for.

import type { Family } from "@idlin/sim";
import { blit, contour, extent } from "./atlas.ts";
import { type Frame, frameOf, type Load } from "./figure.ts";
import {
  type CoatStep,
  DYE_TONES,
  DYES,
  type Gear,
  type Grade,
  gearAt,
  gearOf,
  HAIRS,
  type Look,
  lookOf,
  NEWCOMER,
} from "./look.ts";
import { context2d, inkWidth, paintFrame } from "./paint.ts";
import { BLOWS, FACINGS, FAMILIES, facingsOf, type Pose, TALL, WALK } from "./pose.ts";
import { blackMask } from "./soft.ts";

const W = 1920;
const H = 1080;
export const GROUND = "#c8ad86";
export const MEADOW = "#9fb070";
const LABEL = "#2e2b26";
const MARK = "#b8462e";
const BLACK = "#1c1c1c";

/** The fifteen chatters of content/chat/crowd-15.txt. */
export const CROWD_15 = [
  "joshyboy88",
  "xXxKittyKatxXx",
  "goofguy",
  "pixel_pete",
  "moss_and_mud",
  "Ravenclaw_Rae",
  "dunkmaster3000",
  "tinytoaster",
  "quietkoala",
  "LuckyLuka_",
  "brb_snacks",
  "SirNapsAlot",
  "frogsong_",
  "zzz_jen",
  "OatmilkOtis",
] as const;

/** A weapon's base by its item level: the bases start at item level 1, 20 and 45. */
const baseFor = (level: number): 0 | 1 | 2 => (level < 20 ? 0 : level < 45 ? 1 : 2);

/** content/kits/mixed.txt: crowd-15 at hour 1, 10 and 100, in the crowd's order. */
const MIXED: readonly (readonly [number, number | null, Family, number | null, Grade])[] = [
  [58, 68, "blade", 68, "rare"],
  [6, null, "blade", null, "common"],
  [23, 15, "blade", 25, "rare"],
  [6, null, "blade", 12, "rare"],
  [58, 68, "maul", 68, "unique"],
  [23, 30, "maul", 28, "rare"],
  [6, null, "blade", null, "common"],
  [58, 60, "spear", 63, "magic"],
  [23, 18, "spear", 25, "rare"],
  [23, null, "bow", 25, "magic"],
  [6, null, "blade", null, "common"],
  [58, 68, "bow", 68, "magic"],
  [23, 33, "bow", 30, "rare"],
  [58, 30, "spear", 30, "magic"],
  [6, 12, "maul", 8, "magic"],
];

/** The gear kits/mixed.txt gives the `i`th of crowd-15. */
export function mixedGear(i: number): Gear {
  const [arms, coat, family, level, grade] = MIXED[i] as (typeof MIXED)[number];
  return gearOf(
    arms,
    coat,
    family,
    level === null || grade === "common" ? null : { base: baseFor(level), rarity: grade },
  );
}

/** The figure on the single-figure pages: no chatter's, so it stays put whatever the salt. */
const JEN: Look = lookOf("jen");
/**
 * The coat steps with the gear that goes with them: hour 1 with the issued blade, then a jack and
 * mail at hour 10 and plate at hour 100, each with a magic weapon, since every armoured citizen of
 * kits/mixed.txt carries one at least that good.
 */
export const STEPS: readonly (readonly [string, (f: Family) => Gear])[] = [
  ["no coat, Arms 6", (f) => gearAt(1, f)],
  ["jack, Arms 23", (f) => ({ ...gearAt(10, f, "magic"), coat: 1 as CoatStep })],
  ["mail, Arms 23", (f) => gearAt(10, f, "magic")],
  ["plate, Arms 58", (f) => gearAt(100, f, "magic")],
];

/** The kits the black row steps through: slice.md section 6's hour 1, 10 and 100. */
export const KITS: readonly (readonly [string, (f: Family) => Gear])[] = [
  ["hour 1: no coat, Arms 6", (f) => gearAt(1, f)],
  ["hour 10: mail, Arms 23", (f) => gearAt(10, f, "magic")],
  ["hour 100: plate, Arms 58", (f) => gearAt(100, f, "rare")],
];

type Page = (g: CanvasRenderingContext2D) => void;

function text(
  g: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  size = 16,
  align: CanvasTextAlign = "left",
): void {
  g.fillStyle = LABEL;
  g.font = `${size}px sans-serif`;
  g.textAlign = align;
  g.fillText(s, x, y);
}

const title = (g: CanvasRenderingContext2D, s: string): void => text(g, s, 24, 34, 22);

/** Where a frame's ground anchor goes to centre it in a cell `w` wide from `x`. */
function anchorX(f: Frame, x: number, w: number, px: number): number {
  const [x0, x1] = extent(f);
  return Math.round(x + w / 2 - ((x0 + x1) / 2) * (px / TALL));
}

/** Draws a frame centred in a cell `w` wide whose ground line is at `y`. */
function cell(
  g: CanvasRenderingContext2D,
  f: Frame,
  x: number,
  y: number,
  w: number,
  px: number,
): void {
  const ax = anchorX(f, x, w, px);
  if (px <= 65) blit(g, f.look, f.gear, f.pose, f.facing, ax, Math.round(y), px);
  else paintFrame(g, f, ax, Math.round(y), px);
}

/** A frame at `px` into a bitmap of its own, in flat `solid` if given, with the outer contour. */
function bitmap(
  f: Frame,
  px: number,
  solid?: string,
): { c: HTMLCanvasElement; ax: number; ay: number } {
  const k = px / TALL;
  const [x0, x1, y0, y1] = extent(f);
  const pad = Math.ceil(inkWidth(px)) + 3;
  const c = document.createElement("canvas");
  c.width = Math.ceil((x1 - x0) * k) + pad * 2 + 1;
  c.height = Math.ceil((y1 - y0) * k) + pad * 2 + 1;
  const ax = Math.ceil(-x0 * k) + pad;
  const ay = Math.ceil(-y0 * k) + pad;
  if (solid) {
    paintFrame(context2d(c), f, ax, ay, px, { solid, shadow: false });
    contour(c, solid);
  } else blit(context2d(c), f.look, f.gear, f.pose, f.facing, ax, ay, px);
  return { c, ax, ay };
}

/** A frame at `px`, in flat black if `solid`, blown up `zoom` times without smoothing, centred in a cell. */
function zoomed(
  g: CanvasRenderingContext2D,
  f: Frame,
  x: number,
  y: number,
  w: number,
  px: number,
  zoom: number,
  solid?: string,
): void {
  const { c, ax, ay } = bitmap(f, px, solid);
  const [x0, x1] = extent(f);
  const mid = ((x0 + x1) / 2) * (px / TALL);
  g.imageSmoothingEnabled = false;
  g.drawImage(
    c,
    Math.round(x + w / 2 - (ax + mid) * zoom),
    Math.round(y - ay * zoom),
    c.width * zoom,
    c.height * zoom,
  );
}

const black = (
  g: CanvasRenderingContext2D,
  f: Frame,
  x: number,
  y: number,
  w: number,
  px: number,
  zoom = 1,
): void => zoomed(g, f, x, y, w, px, zoom, BLACK);

/** A row of frames across the page. */
function row(
  g: CanvasRenderingContext2D,
  frames: readonly Frame[],
  y: number,
  px: number,
  x0 = 140,
  x1 = W - 20,
): void {
  const w = (x1 - x0) / frames.length;
  frames.forEach((f, i) => {
    cell(g, f, x0 + i * w, y, w, px);
  });
}

/** A ring at a frame's anchor: the weapon's far end, or the work anchor. */
function marker(
  g: CanvasRenderingContext2D,
  f: Frame,
  at: readonly [number, number],
  x: number,
  y: number,
  w: number,
  px: number,
): void {
  const k = px / TALL;
  g.strokeStyle = MARK;
  g.lineWidth = 2;
  g.beginPath();
  g.arc(anchorX(f, x, w, px) + at[0] * k, y + at[1] * k, 5, 0, Math.PI * 2);
  g.stroke();
}

/** The figure in eight facings at 270 px, and at hour 1 and 100 below. */
function turnaround(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Turnaround at 270 px: hour 10, a rare blade in mail (N to NW); hour 1 and hour 100 with a unique below, 160 px",
  );
  const w = (W - 40) / 8;
  FACINGS.forEach((facing, i) => {
    cell(g, frameOf(JEN, gearAt(10, "blade", "rare"), "stand", facing), 20 + i * w, 400, w, 270);
    text(g, facing, 20 + i * w + w / 2, 430, 16, "center");
  });
  const rows: [string, Gear][] = [
    ["hour 1", gearAt(1, "blade")],
    ["hour 100", gearAt(100, "blade", "unique")],
  ];
  rows.forEach(([name, gr], r) => {
    text(g, name, 24, 470 + r * 280);
    FACINGS.forEach((facing, i) => {
      cell(g, frameOf(JEN, gr, "stand", facing), 20 + i * w, 680 + r * 280, w, 160);
    });
  });
}

/**
 * The three kits of slice.md section 6 against the four families: colour at 65 px, flat black at
 * 40 px, and the black blown up with its count of pixels and its growth on the kit before, in
 * SE and three other facings.
 */
function gear(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Gear by family at hour 1, 10 and 100: colour at 65 px, flat black at 40 px, and the black blown up, counted",
  );
  const cw = (W - 200) / 12;
  const x = (s: number, fi: number): number => 200 + (s * 4 + fi) * cw;
  KITS.forEach(([name], s) => {
    text(g, name, x(s, 2), 70, 15, "center");
    FAMILIES.forEach((family, fi) => {
      text(g, family, x(s, fi) + cw / 2, 92, 12, "center");
    });
  });
  text(g, "colour, 65", 20, 180);
  text(g, "black, 40", 20, 260);
  text(g, "black, 40, x3", 20, 470);
  FAMILIES.forEach((family, fi) => {
    let before = 0;
    KITS.forEach(([, make], s) => {
      const f = frameOf(JEN, make(family), "stand", "SE");
      cell(g, f, x(s, fi), 190, cw, 65);
      black(g, f, x(s, fi), 260, cw, 40);
      black(g, f, x(s, fi), 470, cw, 40, 3);
      const n = blackMask(f, GROUND).size;
      text(
        g,
        before ? `${n} px, x${(n / before).toFixed(2)}` : `${n} px`,
        x(s, fi) + cw / 2,
        494,
        11,
        "center",
      );
      before = n;
    });
  });
  (["SW", "N", "S"] as const).forEach((facing, r) => {
    text(g, `${facing}, 40, x2.5`, 20, 640 + r * 145);
    FAMILIES.forEach((family, fi) => {
      KITS.forEach(([, make], s) => {
        black(g, frameOf(JEN, make(family), "stand", facing), x(s, fi), 650 + r * 145, cw, 40, 2.5);
      });
    });
  });
}

/** One family's blow: each beat, then guard, in eight facings; the ring is where it lands. */
function blows(family: Family): Page {
  return (g) => {
    const beats = [...BLOWS[family], "guard"] as Pose[];
    const rh = (H - 60) / beats.length;
    const px = Math.round(Math.min(110, rh * 0.62));
    title(
      g,
      `The ${family}'s blow at ${px} px, a row a beat (${beats.join(", ")}), N to NW across; hour 10`,
    );
    const gr = gearAt(10, family, "rare");
    const w = (W - 20 - 140) / 8;
    beats.forEach((pose, r) => {
      const y = 60 + (r + 1) * rh - 14;
      text(g, pose, 20, y - rh / 2);
      FACINGS.forEach((facing, i) => {
        const f = frameOf(JEN, gr, pose, facing);
        cell(g, f, 140 + i * w, y, w, px);
        if (f.tip) marker(g, f, f.tip, 140 + i * w, y, w, px);
      });
    });
  };
}

/** Each family's blow through its beats at 40 px, blown up, as the landing draws them tick by tick. */
function knot(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Each family's blow through its beats at 40 px, x2, in SE (left) and NW (right) (crowd-15's colours, hour 10)",
  );
  const cw = 122;
  FAMILIES.forEach((family, fi) => {
    const beats = [...BLOWS[family], "guard"] as Pose[];
    const y = 290 + fi * 250;
    text(g, family, 20, y - 40);
    for (const [r, facing] of (["SE", "NW"] as const).entries()) {
      beats.forEach((pose, i) => {
        const f = frameOf(
          lookOf(CROWD_15[fi * 3] as string),
          gearAt(10, family, "rare"),
          pose,
          facing,
        );
        zoomed(g, f, 140 + r * (7 * cw + 30) + i * cw, y, cw, 40, 2);
      });
    }
  });
}

/** The walk: eight drawings in four facings, and the carry's walk below. */
function walk(g: CanvasRenderingContext2D): void {
  title(
    g,
    "The walk at 110 px, eight drawings across, in SE, S, NW and E; hour 10 spear; a full bag in the last row",
  );
  const gr = gearAt(10, "spear", "magic");
  (["SE", "S", "NW", "E"] as const).forEach((facing, r) => {
    text(g, facing, 20, 120 + r * 200);
    row(
      g,
      WALK.map((pose) => frameOf(JEN, gr, pose, facing)),
      220 + r * 200,
      110,
    );
  });
  text(g, "carry SE", 20, 930);
  row(
    g,
    WALK.map((p) => frameOf(JEN, gr, p.replace("walk-", "carry-") as Pose, "SE", 3)),
    1030,
    110,
  );
}

/** Struck, falling, down, getting up and the helper's kneel. */
function hurt(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Hit in eight facings; fall, down and rise in the diagonals and the kneel in four, bare then with the bundle; 100 px",
  );
  const gr = gearAt(10, "maul", "rare");
  text(g, "hit", 20, 110);
  row(
    g,
    FACINGS.map((f) => frameOf(JEN, gr, "hit", f)),
    200,
    100,
  );
  (["fall", "down", "rise", "kneel"] as const).forEach((pose, r) => {
    text(g, pose, 20, 300 + r * 200);
    row(
      g,
      [
        ...facingsOf(pose).map((f) => frameOf(JEN, gr, pose, f)),
        ...facingsOf(pose).map((f) => frameOf(JEN, gr, `carry-${pose}` as Pose, f, 3)),
      ],
      400 + r * 200,
      100,
    );
  });
}

/** The work drawings at each kind of site, and the pickup; the ring is the work anchor. */
function gather(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Work at a seam, a heap and a chest in N, E, S and W, bare and with the bundle, and the pickup; 100 px, the ring the work anchor",
  );
  const gr = gearAt(1, "bow");
  const work: Pose[] = ["seam-a", "seam-b", "pile-a", "pile-b", "chest-a", "chest-b"];
  const w = (W - 160) / 8;
  work.forEach((pose, r) => {
    const y = 175 + r * 140;
    text(g, pose, 20, y - 50);
    facingsOf(pose).forEach((facing, i) => {
      for (const [j, p] of [pose, `carry-${pose}` as Pose].entries()) {
        const f = frameOf(JEN, gr, p, facing, 2);
        const x = 140 + (i * 2 + j) * w;
        cell(g, f, x, y, w, 100);
        if (f.work) marker(g, f, f.work, x, y, w, 100);
      }
    });
  });
  text(g, "take", 20, 1010);
  row(
    g,
    FACINGS.map((f) => frameOf(JEN, gr, "take", f)),
    1060,
    80,
  );
}

/** The bundle at each load, with each family, in SE and from behind. */
function carry(g: CanvasRenderingContext2D): void {
  title(
    g,
    "The bundle on the back at 1, 2 and 3 or more slots, each family at hour 10, SE and NW, 120 px",
  );
  const w = (W - 160) / 12;
  FAMILIES.forEach((family, fi) => {
    ([1, 2, 3] as Load[]).forEach((load, li) => {
      const x = 140 + (fi * 3 + li) * w;
      for (const [r, facing] of (["SE", "NW"] as const).entries())
        cell(
          g,
          frameOf(JEN, gearAt(10, family, "rare"), "carry-stand", facing, load),
          x,
          380 + r * 400,
          w,
          120,
        );
      text(g, `${family}, ${load}`, x + w / 2, 420, 14, "center");
    });
  });
}

/** crowd-15 at 40 px: as they join, then dressed by kits/mixed.txt, both blown up, then on sand and meadow. */
function lineup(g: CanvasRenderingContext2D): void {
  title(
    g,
    "crowd-15 at 40 px as they join (hour 1) and dressed by kits/mixed.txt, then both x3, then walking on meadow and sand",
  );
  const w = (W - 40) / 15;
  CROWD_15.forEach((name, i) => {
    const look = lookOf(name);
    const x = 20 + i * w;
    cell(g, frameOf(look, NEWCOMER, "stand", "SE"), x, 110, w, 40);
    cell(g, frameOf(look, mixedGear(i), "stand", "SE"), x, 190, w, 40);
    zoomed(g, frameOf(look, NEWCOMER, "stand", "SE"), x, 440, w, 40, 3);
    zoomed(g, frameOf(look, mixedGear(i), "stand", "SE"), x, 760, w, 40, 3);
    text(g, name, x + w / 2, 130, 11, "center");
    text(g, name, x + w / 2, 785, 11, "center");
    text(g, `${look.first}/${look.second} ${look.hair}`, x + w / 2, 802, 11, "center");
  });
  g.fillStyle = MEADOW;
  g.fillRect(0, 830, W / 2, H - 830);
  const hw = (W / 2 - 40) / 15;
  CROWD_15.forEach((name, i) => {
    const look = lookOf(name);
    cell(g, frameOf(look, mixedGear(i), "walk-l-passing", "SW"), 20 + i * hw, 950, hw, 40);
    cell(g, frameOf(look, mixedGear(i), "walk-r-passing", "SW"), W / 2 + 20 + i * hw, 950, hw, 40);
  });
  text(g, "on meadow", 20, 1000);
  text(g, "on sand", W / 2 + 20, 1000);
}

/** The eight hair cuts on bare heads: colour at 120 px, flat black at 40 px and blown up. */
function hair(g: CanvasRenderingContext2D): void {
  title(
    g,
    "The eight cuts with the bandana: colour at 120 px in SE and NW, flat black at 40 px, and x4 in SE and SW",
  );
  const w = (W - 40) / 8;
  HAIRS.forEach((cut, i) => {
    const look: Look = { ...lookOf(CROWD_15[i] as string), hair: cut };
    const x = 20 + i * w;
    text(g, cut, x + w / 2, 70, 16, "center");
    cell(g, frameOf(look, NEWCOMER, "stand", "SE"), x, 250, w, 120);
    cell(g, frameOf(look, NEWCOMER, "stand", "NW"), x, 420, w, 120);
    black(g, frameOf(look, NEWCOMER, "stand", "SE"), x, 500, w, 40);
    black(g, frameOf(look, NEWCOMER, "stand", "SE"), x, 760, w, 40, 4);
    black(g, frameOf(look, NEWCOMER, "stand", "SW"), x, 1030, w, 40, 4);
  });
}

/** Each family's weapon at each rarity, at 65 and 40 px, on sand and on meadow. */
function rarity(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Rarity on the weapon: common, magic, rare and unique for each family at hour 100, 65 px and 40 px, on sand and meadow",
  );
  const grades: Grade[] = ["common", "magic", "rare", "unique"];
  g.fillStyle = MEADOW;
  g.fillRect(0, 560, W, H - 560);
  const w = (W - 40) / 16;
  for (const y0 of [0, 520]) {
    FAMILIES.forEach((family, fi) => {
      grades.forEach((grade, gi) => {
        const x = 20 + (fi * 4 + gi) * w;
        const gr = gearAt(100, family, grade);
        cell(g, frameOf(JEN, gr, "stand", "SE"), x, y0 + 250, w, 65);
        cell(g, frameOf(JEN, gr, "walk-l-passing", "SW"), x, y0 + 370, w, 40);
        cell(g, frameOf(JEN, gr, BLOWS[family][0] as Pose, "E"), x, y0 + 480, w, 40);
        if (y0 === 0) text(g, `${family} ${grade}`, x + w / 2, 80, 12, "center");
      });
    });
  }
}

/** Each dye first (rows) and second (columns), over plate and over the tunic. */
function dyes(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Each dye first (rows) and second (columns): over plate at 65 px, and over the tunic at 40 px",
  );
  const w = (W - 200) / 6;
  DYES.forEach((first, r) => {
    text(g, first, 20, 150 + r * 160);
    g.fillStyle = DYE_TONES[first][1];
    g.fillRect(110, 125 + r * 160, 30, 30);
    DYES.forEach((second, c) => {
      if (first === second) return;
      const look: Look = { ...JEN, first, second };
      cell(
        g,
        frameOf(look, gearAt(100, "spear", "magic"), "stand", "SE"),
        200 + c * w,
        200 + r * 160,
        w / 2,
        65,
      );
      cell(
        g,
        frameOf(look, NEWCOMER, "stand", "SE"),
        200 + c * w + w / 2,
        200 + r * 160,
        w / 2,
        40,
      );
    });
  });
}

const PAGES: Readonly<Record<string, Page>> = {
  turnaround,
  gear,
  "blows-blade": blows("blade"),
  "blows-maul": blows("maul"),
  "blows-spear": blows("spear"),
  "blows-bow": blows("bow"),
  knot,
  walk,
  hurt,
  gather,
  carry,
  lineup,
  hair,
  rarity,
  dyes,
};

declare global {
  interface Window {
    citizenSheet?: { pages: string[] };
  }
}

export function runCitizenSheet(params: URLSearchParams, host: HTMLElement): void {
  const name = params.get("citizen") || "turnaround";
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  host.append(canvas);
  const g = context2d(canvas);
  g.fillStyle = GROUND;
  g.fillRect(0, 0, W, H);
  window.citizenSheet = { pages: Object.keys(PAGES) };
  const page = PAGES[name];
  if (!page) {
    document.body.dataset.error = `no citizen page ${name}`;
    return;
  }
  try {
    page(g);
    document.body.dataset.ready = "1";
  } catch (error) {
    document.body.dataset.error = String(error instanceof Error ? error.stack : error);
  }
}
