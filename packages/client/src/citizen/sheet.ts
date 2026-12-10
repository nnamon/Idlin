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
  IRON,
  type Look,
  lookOf,
  NEWCOMER,
  STEEL,
} from "./look.ts";
import { context2d, inkWidth, paintFrame } from "./paint.ts";
import { BLOWS, FACINGS, FAMILIES, facingsOf, type Pose, TALL, WALK } from "./pose.ts";
import { blackMask, soft } from "./soft.ts";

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

/** `page@10` or `page@100`: the hour whose coat the pose pages dress the figure in, mail or plate. */
let hourAsked: 1 | 10 | 100 | null = null;
/** The gear a pose page gives the figure: its own hour's, or the one asked for. */
const posed = (hour: 1 | 10 | 100, family: Family, grade?: Grade): Gear =>
  gearAt(hourAsked ?? hour, family, grade);
/** What a pose page's title says of the hour. */
const hourNote = (hour: number): string => `hour ${hourAsked ?? hour}`;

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
      `The ${family}'s blow at ${px} px, a row a beat (${beats.join(", ")}), N to NW across; ${hourNote(10)}`,
    );
    const gr = posed(10, family, "rare");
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
    `Each family's blow through its beats at 40 px, x2, in SE (left) and NW (right) (crowd-15's colours, ${hourNote(10)})`,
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
          posed(10, family, "rare"),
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
    `The walk at 110 px, eight drawings across, in SE, S, NW and E; ${hourNote(10)} spear; a full bag in the last row`,
  );
  const gr = posed(10, "spear", "magic");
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
    `Hit in eight facings; fall, down and rise in the diagonals and the kneel in four, bare then with the bundle; 100 px, ${hourNote(10)}`,
  );
  const gr = posed(10, "maul", "rare");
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
    `Work at a seam, a heap and a chest in N, E, S and W, bare and with the bundle, and the pickup; 100 px, the ring the work anchor; ${hourNote(1)}`,
  );
  const gr = posed(1, "bow");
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
    `The bundle on the back at 1, 2 and 3 or more slots, each family at ${hourNote(10)}, SE and NW, 120 px`,
  );
  const w = (W - 160) / 12;
  FAMILIES.forEach((family, fi) => {
    ([1, 2, 3] as Load[]).forEach((load, li) => {
      const x = 140 + (fi * 3 + li) * w;
      for (const [r, facing] of (["SE", "NW"] as const).entries())
        cell(
          g,
          frameOf(JEN, posed(10, family, "rare"), "carry-stand", facing, load),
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

/** The shares of a frame's pixels at 40 px in the dyes and in grey metal, as the coverage test counts them. */
function shares(f: Frame): { dye: number; metal: number } {
  const s = soft(f, 40, GROUND);
  const byId = new Map(f.parts.map((p) => [p.id, p]));
  let all = 0;
  let dye = 0;
  let metal = 0;
  for (const id of s.owner) {
    const p = byId.get(id);
    if (!p) continue;
    all++;
    if (p.dyed) dye++;
    else if (p.tones === IRON || p.tones === STEEL) metal++;
  }
  return { dye: dye / all, metal: metal / all };
}

/** The screen extent of a frame's parts whose ids start with any of `ids`. */
function spanOf(f: Frame, ids: readonly string[]): [number, number, number, number] {
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const p of f.parts) {
    if (!ids.some((id) => p.id.startsWith(id))) continue;
    for (const poly of p.polys)
      for (let i = 0; i < poly.pts.length; i += 2) {
        const x = poly.pts[i] as number;
        const y = poly.pts[i + 1] as number;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  }
  return [x0, x1, y0, y1];
}

/** The art brief's measurements on #898, read off the S drawing in heads of 72 units. */
function measure(f: Frame): string {
  const hd = (n: number): string => (n / 72).toFixed(2);
  const helm = spanOf(f, ["helm", "skull"]);
  const crest = spanOf(f, ["crest"]);
  const chest = spanOf(f, ["rib"]);
  const pads = spanOf(f, ["pauldron"]);
  const pad = spanOf(f, ["pauldron.R"]);
  const feet = spanOf(f, ["boot", "sole"]);
  const top = spanOf(f, ["helm"]);
  const marks = spanOf(f, f.gear.coat === 3 ? ["visor"] : ["gorget"]);
  // The slit's middle at plate; at mail the chin, where the gorget's front comes up to.
  const face = f.gear.coat === 3 ? (marks[2] + marks[3]) / 2 : marks[2];
  const tall = -helm[2];
  return [
    `${Math.round(tall)} units to the helm`,
    `crest ${hd(helm[2] - crest[2])}`,
    `chest ${hd(chest[1] - chest[0])}`,
    `pauldron ${hd(pad[1] - pad[0])} wide`,
    `across pauldrons ${hd(pads[1] - pads[0])}`,
    `legs ${Math.round(((f.skeleton.pelvis.o[2] - 8) / tall) * 100)}% to the crotch`,
    `feet ${hd(feet[1] - feet[0])} (heads, S view)`,
    `helm above the pauldrons ${((pads[2] - top[2]) / 6.25).toFixed(1)} px at 40, ${((top[1] - top[0]) / 6.25).toFixed(1)} px wide`,
    `pauldron tops ${Math.round(face - pads[2])} units over the ${f.gear.coat === 3 ? "eye slit" : "chin"}`,
  ].join(", ");
}

/** Hour 1, 10 and 100 at 120 px in SE and N, for a blade and a maul. */
function ranks(g: CanvasRenderingContext2D): void {
  title(g, "Hour 1, 10 and 100 at 120 px, SE, N and NE; blade above, maul below");
  const look = lookOf("tinytoaster");
  const w = (W - 40) / 9;
  (["blade", "maul"] as const).forEach((family, r) => {
    const y = 330 + r * 420;
    ([1, 10, 100] as const).forEach((hour, i) => {
      (["SE", "N", "NE"] as const).forEach((facing, k) => {
        const x = 20 + (i * 3 + k) * w;
        cell(g, frameOf(look, gearAt(hour, family, "rare"), "stand", facing), x, y, w, 120);
        text(g, `hour ${hour}, ${facing}`, x + w / 2, y + 22, 14, "center");
      });
    });
  });
}

/**
 * crowd-15 at 40 px in their kits from kits/mixed.txt, in mixed facings, on the
 * meadow and the sand, then the meadow row blown up three times.
 */
function crowd(g: CanvasRenderingContext2D): void {
  title(
    g,
    "crowd-15 at 40 px in kits/mixed.txt, mixed facings, on meadow and sand; the meadow row x3 below",
  );
  const facings = ["SE", "S", "SW", "N", "E", "NW", "W", "NE"] as const;
  const people = CROWD_15.map((name, i) =>
    frameOf(lookOf(name), mixedGear(i), "stand", facings[i % 8] as (typeof facings)[number]),
  );
  for (const [bg, y0] of [
    [MEADOW, 60],
    [GROUND, 200],
  ] as const) {
    g.fillStyle = bg;
    g.fillRect(0, y0, W, 120);
    people.forEach((f, i) => {
      cell(g, f, 300 + i * 88, y0 + 90, 88, 40);
    });
  }
  g.fillStyle = MEADOW;
  g.fillRect(0, 340, W, 720);
  people.forEach((f, i) => {
    const row = i < 8 ? 0 : 1;
    const col = row === 0 ? i : i - 8;
    zoomed(g, f, 40 + col * 230, 680 + row * 360, 230, 40, 3);
    text(g, CROWD_15[i] as string, 40 + col * 230 + 115, 700 + row * 360, 13, "center");
  });
}

/**
 * crowd-15 in their kits from kits/mixed.txt at 120 px in the side and back three-quarter views,
 * where a crest can cover the helm and a pauldron hide the chest; below, plate and mail on a bare
 * head (Arms under 15), which the kit can give.
 */
function side(g: CanvasRenderingContext2D): void {
  title(
    g,
    "crowd-15 at 120 px in kits/mixed.txt: E, W, NE and NW; plate and mail with a bare head",
  );
  const w = (W - 20) / 15;
  (["E", "W", "NE", "NW"] as const).forEach((facing, r) => {
    const y = 225 + r * 205;
    text(g, facing, 12, y - 120, 16);
    CROWD_15.forEach((name, i) => {
      const x = 10 + i * w;
      cell(g, frameOf(lookOf(name), mixedGear(i), "stand", facing), x, y, w, 120);
      if (r === 0) text(g, name, x + w / 2, 70, 12, "center");
    });
  });
  const bare = [
    ...FACINGS.map((facing) => [gearOf(6, 68, "blade", null), facing] as const),
    ...FACINGS.slice(0, 7).map((facing) => [gearOf(6, 30, "blade", null), facing] as const),
  ];
  bare.forEach(([gr, facing], i) => {
    cell(g, frameOf(JEN, gr, "stand", facing), 10 + i * w, 1045, w, 120);
    text(
      g,
      `${gr.coat === 3 ? "plate" : "mail"} ${facing}`,
      10 + i * w + w / 2,
      1070,
      12,
      "center",
    );
  });
}

/**
 * Plate (hour 100) and mail (hour 10) in eight facings at 240 px, measured; the four coats
 * in eight facings at 40 px in colour and in black; the coats at 40 px blown up three times.
 */
function mock(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Hour 100 plate and hour 10 mail at 240 px (N to NW); tunic, jack, mail, plate at 40 px in colour and black; 40 px x3",
  );
  const look = lookOf("tinytoaster");
  const w = (W - 40) / 8;
  const big: [string, Gear, number][] = [
    ["hour 100, plate", gearAt(100, "blade", "rare"), 372],
    ["hour 10, mail", gearAt(10, "blade", "rare"), 690],
  ];
  for (const [name, gr, y] of big) {
    text(g, `${name}. ${measure(frameOf(look, gr, "stand", "S"))}`, 24, y === 372 ? 60 : 728, 15);
    FACINGS.forEach((facing, i) => {
      cell(g, frameOf(look, gr, "stand", facing), 20 + i * w, y, w, 240);
      text(g, facing, 20 + i * w + w / 2, y + 16, 13, "center");
    });
  }
  const steps = STEPS.map(([, make]) => make("blade"));
  const sw = (W - 140) / 32;
  text(g, "colour, 40", 20, 760, 13);
  text(g, "black, 40", 20, 835, 13);
  steps.forEach((gr, si) => {
    let dye = 0;
    let metal = 0;
    FACINGS.forEach((facing, i) => {
      const f = frameOf(look, gr, "stand", facing);
      const x = 120 + (si * 8 + i) * sw;
      cell(g, f, x, 772, sw, 40);
      black(g, f, x, 846, sw, 40);
      const s = shares(f);
      dye += s.dye / 8;
      metal += s.metal / 8;
    });
    text(
      g,
      `${(STEPS[si] as (typeof STEPS)[number])[0]}: dye ${Math.round(dye * 100)}%, metal ${Math.round(metal * 100)}%`,
      120 + (si * 8 + 4) * sw,
      872,
      12,
      "center",
    );
  });
  text(g, "40 x3: SE, then N", 20, 980, 13);
  const zw = (W - 140) / 8;
  steps.forEach((gr, si) => {
    (["SE", "N"] as const).forEach((facing, k) => {
      zoomed(g, frameOf(look, gr, "stand", facing), 120 + (si * 2 + k) * zw, 1070, zw, 40, 3);
    });
  });
}

const PAGES: Readonly<Record<string, Page>> = {
  mock,
  ranks,
  crowd,
  side,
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
  const asked = params.get("citizen") || "turnaround";
  const [name, at] = asked.split("@") as [string, string | undefined];
  hourAsked = at === "1" ? 1 : at === "10" ? 10 : at === "100" ? 100 : null;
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
