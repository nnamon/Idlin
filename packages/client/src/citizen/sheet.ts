// The citizen sheet's lookdev pages, at `?citizen=<page>`: 1920 by 1080 in
// Canvas 2D, a size being the standing figure's height in pixels from sole to
// crown. The pages are the ones the art brief on #751 asks for. Nothing in
// the live viewer draws from here.

import { DUTIES } from "@idlin/sim";
import { type Frame as MonsterFrame, monsterFrame } from "../lookdev/c-monster.ts";
import { blit, extent } from "./atlas.ts";
import { type Frame, frameOf, workPoint } from "./figure.ts";
import { CUTS, DYE_TONES, DYES, HELMS, INK, IRON, type Look, lookOf, SHADOW } from "./look.ts";
import { project } from "./mesh.ts";
import { coloursOf, context2d, inkWidth, nearest, paintFrame, rgbOf } from "./paint.ts";
import {
  allFrames,
  DIAGONALS,
  DUTY_DRAWINGS,
  DUTY_POSES,
  type DutyPose,
  FACINGS,
  type Facing,
  facingBasis,
  facingsOf,
  GATHER_POSES,
  GRID,
  HURT_POSES,
  type HurtPose,
  isDuty,
  type Pose,
  STAND_INS,
  TALL,
  WALK,
  WORK_FACINGS,
  WORK_POSES,
} from "./pose.ts";

const W = 1920;
const H = 1080;
export const GROUND = "#c8ad86";
export const PLANK = "#b0a080";
export const PAD = "#6f7d73";
const PAPER = "#d8c7a6";
const LABEL = "#2e2b26";
const RIGHT = "#b8462e";
const LEFT = "#2e6fb0";
const HOOD = "#7d6f5c";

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
/** The line-up's second page order: a fixed shuffle. */
const SHUFFLE = [9, 3, 12, 0, 7, 14, 5, 1, 10, 6, 13, 2, 8, 11, 4];

/**
 * The look the sheet's single-figure pages wear. It is no chatter's: the dome and the half-cape
 * are round 3's Jen's construction, worn here so the reference figure can be compared with it.
 */
const JEN: Look = { helm: "dome", cut: "cape", dye: "amber" };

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

function title(g: CanvasRenderingContext2D, s: string): void {
  text(g, s, 24, 34, 22);
}

/** Draws a frame centred in a cell of width `w` whose ground line is at `y`. */
function cell(
  g: CanvasRenderingContext2D,
  f: Frame,
  x: number,
  y: number,
  w: number,
  px: number,
  hood?: string,
): void {
  const [x0, x1] = extent(f);
  const k = px / TALL;
  const ax = Math.round(x + w / 2 - ((x0 + x1) / 2) * k);
  // Small sizes come from the baked frames, as the renderer will draw them.
  if (px <= 65 && !hood) blit(g, f.look, f.pose, f.facing, ax, Math.round(y), px);
  else paintFrame(g, f, ax, Math.round(y), px, hood ? { hood } : {});
}

function band(g: CanvasRenderingContext2D, colour: string, y: number, h: number): void {
  g.fillStyle = colour;
  g.fillRect(0, y, W, h);
}

/** Construction: rib cage and pelvis blocks, and shoulders, hands and heels, right and left. */
function construction(
  g: CanvasRenderingContext2D,
  f: Frame,
  x: number,
  y: number,
  px: number,
): void {
  const k = px / TALL;
  const P = (v: readonly [number, number, number]): [number, number] => {
    const [u, w] = project(v);
    return [x + u * k, y + w * k];
  };
  const sk = f.skeleton;
  const block = (
    b: typeof sk.chest,
    z0: number,
    z1: number,
    rx: number,
    ry: number,
    fill: string,
  ): void => {
    const corners: [number, number, number][] = [];
    for (const z of [z0, z1])
      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const)
        corners.push([
          b.o[0] + b.x[0] * sx * rx + b.y[0] * sy * ry + b.z[0] * z,
          b.o[1] + b.x[1] * sx * rx + b.y[1] * sy * ry + b.z[1] * z,
          b.o[2] + b.x[2] * sx * rx + b.y[2] * sy * ry + b.z[2] * z,
        ]);
    const pts = corners.map(P);
    const faces = [
      [0, 1, 2, 3],
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 0, 4, 7],
    ];
    g.strokeStyle = INK;
    g.lineWidth = 1.5;
    g.fillStyle = fill;
    for (const face of faces) {
      g.beginPath();
      face.forEach((i, n) => {
        const p = pts[i] as [number, number];
        if (n === 0) g.moveTo(p[0], p[1]);
        else g.lineTo(p[0], p[1]);
      });
      g.closePath();
      g.globalAlpha = 0.25;
      g.fill();
      g.globalAlpha = 1;
      g.stroke();
    }
    // The front of the block, so its facing reads.
    const front = P([
      b.o[0] + b.y[0] * ry * 1.6 + (b.z[0] * (z0 + z1)) / 2,
      b.o[1] + b.y[1] * ry * 1.6 + (b.z[1] * (z0 + z1)) / 2,
      b.o[2] + b.y[2] * ry * 1.6 + (b.z[2] * (z0 + z1)) / 2,
    ]);
    const mid = P([
      b.o[0] + (b.z[0] * (z0 + z1)) / 2,
      b.o[1] + (b.z[1] * (z0 + z1)) / 2,
      b.o[2] + (b.z[2] * (z0 + z1)) / 2,
    ]);
    g.beginPath();
    g.moveTo(mid[0], mid[1]);
    g.lineTo(front[0], front[1]);
    g.stroke();
  };
  // Bones, then the blocks, then the marks.
  const bone = (
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    c: string,
  ): void => {
    const pa = P(a);
    const pb = P(b);
    g.strokeStyle = c;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(pa[0], pa[1]);
    g.lineTo(pb[0], pb[1]);
    g.stroke();
  };
  for (const l of [...sk.legs, ...sk.arms]) {
    const c = l.side === "R" ? RIGHT : LEFT;
    bone(l.root, l.joint, c);
    bone(l.joint, l.end, c);
  }
  block(sk.pelvis, -6, 23, 26, 16, "#8a7a5a");
  block(sk.chest, -6, 58, 30, 18, "#5d7a80");
  const dot = (v: readonly [number, number, number], c: string, r = 6): void => {
    const [px2, py2] = P(v);
    g.fillStyle = c;
    g.strokeStyle = INK;
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(px2, py2, r, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  };
  for (const arm of sk.arms) dot(arm.root, arm.side === "R" ? RIGHT : LEFT);
  for (const fist of sk.fists) dot(fist.at, fist.side === "R" ? RIGHT : LEFT);
  for (const foot of sk.feet) {
    const fr = foot.frame;
    const heel: [number, number, number] = [
      fr.o[0] - fr.y[0] * 11 - fr.z[0] * 13,
      fr.o[1] - fr.y[1] * 11 - fr.z[1] * 13,
      fr.o[2] - fr.y[2] * 11 - fr.z[2] * 13,
    ];
    dot(heel, foot.side === "R" ? RIGHT : LEFT, 5);
  }
}

function turnaround(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Turnaround: stand in the eight facings at 270 px, the same eight as construction, and at 65 px",
  );
  text(g, "right side", 1500, 34, 16);
  g.fillStyle = RIGHT;
  g.fillRect(1480, 22, 14, 14);
  text(g, "left side", 1640, 34, 16);
  g.fillStyle = LEFT;
  g.fillRect(1620, 22, 14, 14);
  FACINGS.forEach((facing, i) => {
    const f = frameOf(JEN, "stand", facing);
    cell(g, f, i * 240, 360, 240, 270);
    text(g, facing, i * 240 + 120, 392, 18, "center");
    const [x0, x1] = extent(f);
    construction(g, f, Math.round(i * 240 + 120 - ((x0 + x1) / 2) * (270 / TALL)), 760, 270);
    cell(g, f, i * 240, 1050, 240, 65);
  });
}

function strikePage(facings: readonly Facing[], heading: string): Page {
  return (g) => {
    title(g, heading);
    facings.forEach((facing, i) => {
      const f = frameOf(JEN, "contact", facing);
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = col * 960;
      const y = 380 + row * 470;
      cell(g, f, x, y, 480, 270);
      cell(g, f, x + 480, y, 480, 270, HOOD);
      text(g, `${facing} contact`, x + 240, y + 40, 18, "center");
      text(g, `${facing}, above the collar covered`, x + 720, y + 40, 18, "center");
    });
  };
}

function windupRecovery(g: CanvasRenderingContext2D): void {
  title(g, "Strike wind-up and recovery at 270 px, NW, NE and SE");
  const cells: [Pose, Facing][] = [
    ["windup", "NW"],
    ["recovery", "NW"],
    ["windup", "NE"],
    ["recovery", "NE"],
    ["windup", "SE"],
    ["recovery", "SE"],
  ];
  cells.forEach(([pose, facing], i) => {
    const x = (i % 4) * 480;
    const y = i < 4 ? 470 : 1000;
    cell(g, frameOf(JEN, pose, facing), x, y, 480, 270);
    text(
      g,
      `${facing} ${pose === "windup" ? "wind-up" : "recovery"}`,
      x + 240,
      y + 40,
      18,
      "center",
    );
  });
}

function walk65(g: CanvasRenderingContext2D): void {
  title(g, "The walk at 65 px: the eight drawings (left step, right step) in the eight facings");
  WALK.forEach((pose, i) => {
    text(g, pose.slice(5), 140 + i * 200 + 100, 70, 15, "center");
  });
  FACINGS.forEach((facing, r) => {
    const y = 160 + r * 116;
    text(g, facing, 40, y - 20, 18);
    WALK.forEach((pose, i) => {
      cell(g, frameOf(JEN, pose, facing), 140 + i * 200, y, 200, 65);
    });
  });
}

function walk270(g: CanvasRenderingContext2D): void {
  title(g, "The walk at 270 px, NW above and SE below");
  (["NW", "SE"] as const).forEach((facing, r) => {
    const y = 380 + r * 480;
    WALK.forEach((pose, i) => {
      cell(g, frameOf(JEN, pose, facing), i * 240, y, 240, 270);
      text(g, `${facing} ${pose.slice(5)}`, i * 240 + 120, y + 34, 15, "center");
    });
  });
}

/**
 * The frames #751 drew; the hurt poses (#758), gathering (#772) and the other duty posts (#771)
 * have pages of their own.
 */
const ALL = allFrames().filter(
  ([pose]) =>
    !([...HURT_POSES, ...GATHER_POSES, ...DUTY_POSES] as readonly string[]).includes(pose),
);

function smallAt(px: number, colour: string, name: string): Page {
  return (g) => {
    g.fillStyle = colour;
    g.fillRect(0, 0, W, H);
    title(g, `Every frame at ${px} px, 1:1, on the ${name}`);
    const per = 24;
    const pitchX = W / per;
    const pitchY = 118;
    ALL.forEach(([pose, facing], i) => {
      const col = i % per;
      const row = Math.floor(i / per);
      cell(g, frameOf(JEN, pose, facing), col * pitchX, 140 + row * pitchY, pitchX, px);
    });
    text(
      g,
      "In order: each pose in N NE E SE S SW W NW, poses as listed on the walk and strike pages, then the work poses in E and W.",
      24,
      1060,
      15,
    );
  };
}

function small40(g: CanvasRenderingContext2D): void {
  title(g, "Every frame at 40 px, 1:1, on the ground, the deck plank and the deck pad");
  const per = 30;
  const pitchX = W / per;
  [GROUND, PLANK, PAD].forEach((colour, b) => {
    const top = 50 + b * 340;
    band(g, colour, top, 330);
    ALL.forEach(([pose, facing], i) => {
      const col = i % per;
      const row = Math.floor(i / per);
      cell(g, frameOf(JEN, pose, facing), col * pitchX, top + 62 + row * 54, pitchX, 40);
    });
  });
}

function small40x4(g: CanvasRenderingContext2D): void {
  title(
    g,
    "The 40 px turnaround at four times, unsmoothed, on the ground, the deck plank and the deck pad",
  );
  [GROUND, PLANK, PAD].forEach((colour, r) => {
    const tile = document.createElement("canvas");
    tile.width = 480;
    tile.height = 60;
    const t = context2d(tile);
    t.fillStyle = colour;
    t.fillRect(0, 0, 480, 60);
    FACINGS.forEach((facing, i) => {
      cell(t, frameOf(JEN, "stand", facing), i * 60, 52, 60, 40);
    });
    g.imageSmoothingEnabled = false;
    g.drawImage(tile, 0, 0, 480, 60, 0, 50 + r * 340, 1920, 240);
    FACINGS.forEach((facing, i) => {
      text(g, facing, i * 240 + 120, 316 + r * 340, 18, "center");
    });
  });
}

/** A figure at 40 px or under, from its baked frame, on a tile of `bg` `w` by `h` px. */
function smallTile(
  f: Frame,
  px: number,
  bg: string,
  w: number,
  h: number,
  solid?: string,
): HTMLCanvasElement {
  const tile = document.createElement("canvas");
  tile.width = w;
  tile.height = h;
  const t = context2d(tile);
  t.fillStyle = bg;
  t.fillRect(0, 0, w, h);
  const [x0, x1] = extent(f);
  const ax = Math.round(w / 2 - ((x0 + x1) / 2) * (px / TALL));
  if (solid) paintFrame(t, f, ax, h - 6, px, { solid, shadow: false });
  else blit(t, f.look, f.pose, f.facing, ax, h - 6, px);
  return tile;
}

/** A tile drawn at 1:1 and, beside it, at four times, unsmoothed. */
function oneAndFour(
  g: CanvasRenderingContext2D,
  tile: HTMLCanvasElement,
  x: number,
  y: number,
): void {
  g.drawImage(tile, x, y);
  g.imageSmoothingEnabled = false;
  g.drawImage(tile, x + tile.width + 8, y, tile.width * 4, tile.height * 4);
  g.imageSmoothingEnabled = true;
}

/** The ground with the figure's shadow over it, as paintFrame lays it down. */
function shadowed(bg: string): string {
  const [r, g, b] = rgbOf(bg);
  const [sr, sg, sb] = rgbOf(SHADOW);
  const a = 0x66 / 255;
  const hex = (v: number): string => Math.round(v).toString(16).padStart(2, "0");
  return `#${hex(r + (sr - r) * a)}${hex(g + (sg - g) * a)}${hex(b + (sb - b) * a)}`;
}

/**
 * Pixels of a tile counted as one of `tones`: those nearer one of them than any other colour the
 * figure is painted in at `px`, the ground or the shadowed ground.
 */
function countTones(
  tile: HTMLCanvasElement,
  f: Frame,
  px: number,
  bg: string,
  tones: readonly string[],
): number {
  const colours = [...coloursOf(f, px), bg, shadowed(bg)];
  const { data } = context2d(tile).getImageData(0, 0, tile.width, tile.height);
  let n = 0;
  for (let i = 0; i < data.length; i += 4) {
    const c = nearest(data[i] as number, data[i + 1] as number, data[i + 2] as number, colours);
    if (tones.includes(c)) n++;
  }
  return n;
}

const FRONT: readonly Facing[] = ["E", "SE", "S", "SW"];

function frontDye(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Dye from the front: the four cuts standing in amber and green at 40 px, 1:1 and at four times, with the dye pixels counted on the frame",
  );
  CUTS.forEach((cut, r) => {
    text(g, cut, 12, 90 + r * 255, 18);
    (["amber", "green"] as const).forEach((dye, d) => {
      FRONT.forEach((facing, i) => {
        const f = frameOf({ helm: "dome", cut, dye }, "stand", facing);
        const tile = smallTile(f, 40, GROUND, 40, 52);
        const tones = DYE_TONES[dye];
        const n = countTones(tile, f, 40, GROUND, [tones[0], tones[1]]);
        const x = 70 + (d * 4 + i) * 231;
        const y = 60 + r * 255;
        oneAndFour(g, tile, x, y);
        text(g, `${dye} ${facing}: ${n}`, x + 108, y + 230, 16, "center");
      });
    });
  });
}

function helmsBlack(g: CanvasRenderingContext2D): void {
  title(
    g,
    "The four helms standing in flat black at 40 px in the eight facings, 1:1 and at four times",
  );
  HELMS.forEach((helm, r) => {
    text(g, helm, 12, 90 + r * 255, 18);
    FACINGS.forEach((facing, i) => {
      const f = frameOf({ ...JEN, helm }, "stand", facing);
      const tile = smallTile(f, 40, GROUND, 40, 52, "#1c1c1c");
      const x = 80 + i * 230;
      const y = 60 + r * 255;
      oneAndFour(g, tile, x, y);
      if (r === 0) text(g, facing, x + 128, 52, 15, "center");
    });
  });
}

function lineupBlack(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Both line-ups in flat black at 40 px, at four times and 1:1: SE named above, NW numbered as on the key below",
  );
  ([true, false] as const).forEach((named, r) => {
    const facing: Facing = named ? "SE" : "NW";
    const order = named ? CROWD_15.map((_, i) => i) : SHUFFLE;
    order.forEach((who, i) => {
      const name = CROWD_15[who] as string;
      const f = frameOf(lookOf(name), "stand", facing);
      const tile = smallTile(f, 40, GROUND, 31, 52, "#1c1c1c");
      const x = i * 128 + 4;
      const y = 60 + r * 500;
      g.imageSmoothingEnabled = false;
      g.drawImage(tile, x, y, 124, 208);
      g.imageSmoothingEnabled = true;
      g.drawImage(tile, x + 45, y + 230);
      const label = named ? (name.length > 12 ? `${name.slice(0, 11)}…` : name) : String(i + 1);
      text(g, label, x + 60, y + 310, 15, "center");
    });
  });
}

function sheathPage(g: CanvasRenderingContext2D): void {
  title(g, "The scabbard at 270 px: lever in E and W, strike contact in S and SW");
  const cells: [Pose, Facing][] = [
    ["lever", "E"],
    ["lever", "W"],
    ["contact", "S"],
    ["contact", "SW"],
  ];
  cells.forEach(([pose, facing], i) => {
    cell(g, frameOf(JEN, pose, facing), i * 480, 700, 480, 270);
    text(g, `${pose} ${facing}`, i * 480 + 240, 740, 18, "center");
  });
}

/** The head and shoulders of a 270 px figure, clipped to a box. */
function bust(
  g: CanvasRenderingContext2D,
  f: Frame,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  const head = project(f.skeleton.head.o);
  const k = 270 / TALL;
  paintFrame(
    g,
    f,
    Math.round(x + w / 2 - head[0] * k),
    Math.round(y + h * 0.78 - head[1] * k),
    270,
    {
      shadow: false,
    },
  );
  g.restore();
}

function helms(g: CanvasRenderingContext2D): void {
  title(
    g,
    "The four helms in the eight facings at 270 px (in flat black at 40 px on the helms-black page)",
  );
  HELMS.forEach((helm, r) => {
    const look: Look = { ...JEN, helm };
    text(g, helm, 20, 120 + r * 236, 18);
    FACINGS.forEach((facing, i) => {
      bust(g, frameOf(look, "stand", facing), 110 + i * 200, 50 + r * 236, 196, 226);
      if (r === 0) text(g, facing, 110 + i * 200 + 98, 48, 15, "center");
    });
  });
}

function cutsAndDyes(g: CanvasRenderingContext2D): void {
  title(
    g,
    "The four cuts in the eight facings at 65 px; the six dyes worn at 65 and 40 px, and as 5 x 8 px swatches",
  );
  CUTS.forEach((cut, r) => {
    const look: Look = { ...JEN, cut };
    text(g, cut, 20, 150 + r * 130, 18);
    FACINGS.forEach((facing, i) => {
      cell(g, frameOf(look, "stand", facing), 110 + i * 110, 170 + r * 130, 110, 65);
    });
  });
  FACINGS.forEach((facing, i) => {
    text(g, facing, 110 + i * 110 + 55, 70, 15, "center");
  });
  DYES.forEach((dye, i) => {
    const look: Look = { ...JEN, dye };
    const x = 1060 + i * 140;
    text(g, dye, x + 70, 70, 16, "center");
    cell(g, frameOf(look, "stand", "SE"), x, 190, 140, 65);
    cell(g, frameOf(look, "stand", "NW"), x, 300, 140, 65);
    band(g, GROUND, 0, 0);
    g.fillStyle = GROUND;
    g.fillRect(x + 10, 330, 120, 70);
    cell(g, frameOf(look, "stand", "SE"), x, 390, 70, 40);
    cell(g, frameOf(look, "stand", "NW"), x + 70, 390, 70, 40);
  });
  // Swatches: 5 by 8 px side by side on the armour's dark and on the ground.
  text(g, "swatches, 1:1 and at eight times", 1060, 460, 16);
  [IRON[0], GROUND].forEach((bg, r) => {
    const y = 480 + r * 30;
    g.fillStyle = bg;
    g.fillRect(1060, y, 60, 18);
    DYES.forEach((dye, i) => {
      g.fillStyle = DYE_TONES[dye][1];
      g.fillRect(1065 + i * 8, y + 5, 5, 8);
    });
  });
  [IRON[0], GROUND].forEach((bg, r) => {
    const y = 560 + r * 180;
    g.fillStyle = bg;
    g.fillRect(1060, y, 480, 144);
    DYES.forEach((dye, i) => {
      g.fillStyle = DYE_TONES[dye][1];
      g.fillRect(1100 + i * 64, y + 40, 40, 64);
    });
  });
}

function work(g: CanvasRenderingContext2D): void {
  title(g, "Work poses in E and W at 270 and 65 px (the bar is a stand-in for the fixture, #754)");
  let i = 0;
  for (const pose of WORK_POSES) {
    for (const facing of WORK_FACINGS) {
      cell(g, frameOf(JEN, pose, facing), i * 320, 400, 320, 270);
      text(g, `${pose} ${facing}`, i * 320 + 160, 436, 18, "center");
      cell(g, frameOf(JEN, pose, facing), i * 320, 600, 320, 65);
      i++;
    }
  }
  text(g, "Carry, standing and on walk contact, in the eight facings at 65 px", 24, 700, 18);
  FACINGS.forEach((facing, j) => {
    cell(g, frameOf(JEN, "carry-stand", facing), j * 240, 860, 120, 65);
    cell(g, frameOf(JEN, "carry-l-contact", facing), j * 240 + 120, 860, 120, 65);
    text(g, facing, j * 240 + 120, 900, 16, "center");
  });
  text(g, "bar: stand-in", 24, 1060, 14);
}

function carry(g: CanvasRenderingContext2D): void {
  title(g, "Carry standing and on walk contact at 270 px, SE and NW");
  const cells: [Pose, Facing][] = [
    ["carry-stand", "SE"],
    ["carry-l-contact", "SE"],
    ["carry-stand", "NW"],
    ["carry-l-contact", "NW"],
  ];
  cells.forEach(([pose, facing], i) => {
    cell(g, frameOf(JEN, pose, facing), i * 480, 560, 480, 270);
    text(
      g,
      `${facing} ${pose === "carry-stand" ? "carry, standing" : "carry, walk contact"}`,
      i * 480 + 240,
      600,
      18,
      "center",
    );
  });
}

function plate(g: CanvasRenderingContext2D, name: string, x: number, y: number): void {
  g.font = "500 15px sans-serif";
  const w = g.measureText(name).width + 12;
  g.fillStyle = "#3a4446";
  g.fillRect(Math.round(x - w / 2), y - 15, Math.round(w), 20);
  g.fillStyle = "#e8e0cc";
  g.textAlign = "center";
  g.fillText(name, x, y);
}

function lineup(named: boolean): Page {
  return (g) => {
    const facing: Facing = named ? "SE" : "NW";
    const order = named ? CROWD_15.map((_, i) => i) : SHUFFLE;
    title(
      g,
      named
        ? "The line-up: crowd-15 standing in SE, named"
        : "The line-up: the same fifteen in NW, no names, shuffled",
    );
    band(g, PLANK, 60, 470);
    band(g, GROUND, 560, 500);
    order.forEach((who, i) => {
      const name = CROWD_15[who] as string;
      const look = lookOf(name);
      const x = i * 128;
      cell(g, frameOf(look, "stand", facing), x, 380, 128, 65);
      cell(g, frameOf(look, "stand", facing), x, 860, 128, 40);
      if (named) {
        plate(g, name.length > 12 ? `${name.slice(0, 11)}…` : name, x + 64, 440);
        plate(g, name.length > 12 ? `${name.slice(0, 11)}…` : name, x + 64, 910);
      } else {
        text(g, String(i + 1), x + 64, 440, 18, "center");
        text(g, String(i + 1), x + 64, 910, 18, "center");
      }
    });
    text(g, "65 px on the deck plank", 24, 90, 16);
    text(g, "40 px on the ground", 24, 590, 16);
  };
}

function key(g: CanvasRenderingContext2D): void {
  title(g, "The line-up key: who each number on the NW page is, and their helm, cut and dye");
  SHUFFLE.forEach((who, i) => {
    const name = CROWD_15[who] as string;
    const look = lookOf(name);
    text(
      g,
      `${i + 1}. ${name}: ${look.helm}, ${look.cut}, ${look.dye}`,
      60 + (i >= 8 ? 900 : 0),
      120 + (i % 8) * 44,
      22,
    );
  });
}

// The hurt poses (#758): struck, falling, down, rising, and kneeling to help.

const BLACK = "#1c1c1c";
const MARK = "#b8462e";

/**
 * A frame painted on its own tile of `bg`, sized to the frame with `pad` px round it: in colour
 * from the baked frame, or in one flat colour.
 */
function fitted(
  f: Frame,
  px: number,
  bg: string,
  solid?: string,
  pad = 3,
): { tile: HTMLCanvasElement; ax: number; ay: number } {
  const k = px / TALL;
  const [x0, x1, y0, y1] = extent(f);
  const p = pad + Math.ceil(inkWidth(px));
  const ax = Math.ceil(-x0 * k) + p;
  const ay = Math.ceil(-y0 * k) + p;
  const tile = document.createElement("canvas");
  tile.width = Math.ceil((x1 - x0) * k) + p * 2 + 1;
  tile.height = Math.ceil((y1 - y0) * k) + p * 2 + 1;
  const t = context2d(tile);
  t.fillStyle = bg;
  t.fillRect(0, 0, tile.width, tile.height);
  if (solid) paintFrame(t, f, ax, ay, px, { solid, shadow: false });
  else blit(t, f.look, f.pose, f.facing, ax, ay, px);
  return { tile, ax, ay };
}

/** A tile drawn `times` over, unsmoothed, with its top left at (x, y). */
function scaled(
  g: CanvasRenderingContext2D,
  tile: HTMLCanvasElement,
  x: number,
  y: number,
  times: number,
): void {
  g.imageSmoothingEnabled = false;
  g.drawImage(tile, x, y, tile.width * times, tile.height * times);
  g.imageSmoothingEnabled = true;
}

const bare = (pose: HurtPose): string => pose.replace(/^carry-/, "");

function hitPage(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Hit in the eight facings at 270 px; below, NW, N and NE each beside a copy with everything above the collar covered",
  );
  FACINGS.forEach((facing, i) => {
    cell(g, frameOf(JEN, "hit", facing), i * 240, 400, 240, 270);
    text(g, `${facing} hit`, i * 240 + 120, 80, 18, "center");
  });
  (["NW", "N", "NE"] as const).forEach((facing, i) => {
    const f = frameOf(JEN, "hit", facing);
    cell(g, f, i * 640, 960, 320, 270);
    cell(g, f, i * 640 + 300, 960, 320, 270, HOOD);
    text(g, `${facing} hit`, i * 640 + 160, 600, 18, "center");
    text(g, `${facing}, above the collar covered`, i * 640 + 460, 600, 18, "center");
  });
}

/** One row of the fall: hit, fall, down, rise and stand, each in the row's facing. */
const SEQUENCE = ["hit", "fall", "down", "rise", "stand"] as const;
const SEQUENCE_CELLS = [330, 330, 600, 330, 330];

function sequencePage(facings: readonly Facing[], heading: string): Page {
  return (g) => {
    title(g, heading);
    facings.forEach((facing, r) => {
      const y = 390 + r * 480;
      let x = 0;
      SEQUENCE.forEach((pose, i) => {
        const w = SEQUENCE_CELLS[i] as number;
        cell(g, frameOf(JEN, pose, facing), x, y, w, 270);
        text(g, `${facing} ${pose}`, x + w / 2, y - 300, 18, "center");
        x += w;
      });
    });
  };
}

function sequenceCarry(g: CanvasRenderingContext2D): void {
  title(
    g,
    "With the bundle at 65 px: hit, fall, down, rise and stand, one row a facing, on the ground and the deck plank",
  );
  band(g, PLANK, 560, 520);
  DIAGONALS.forEach((facing, r) => {
    [0, 1].forEach((half) => {
      const y = 170 + r * 120 + half * 520;
      text(g, facing, 40, y - 20, 18);
      // With the bundle, then the same row without it, for comparison.
      [100, 1010].forEach((x0, side) => {
        let x = x0;
        SEQUENCE.forEach((pose, i) => {
          const w = (SEQUENCE_CELLS[i] as number) * 0.43;
          const name = (side === 0 ? `carry-${pose}` : pose) as Pose;
          cell(g, frameOf(JEN, name, facing), x, y, w, 65);
          if (r === 0) text(g, pose, x + w / 2, 70 + half * 520, 15, "center");
          x += w;
        });
      });
    });
  });
  text(g, "with the bundle", 100, 100, 16);
  text(g, "without, for comparison", 1010, 100, 16);
}

/** A tile on the ground, 90 units square: 14.4 px at 40 px, as on the slice's landings. */
const TILE = 90;

/** The ground anchor and facing of each kneeler round a body: one on each edge tile, facing in. */
const HELPERS: readonly [Facing, number, number][] = [
  ["S", 0, TILE / 2],
  ["W", TILE / 2, 0],
  ["N", 0, -TILE / 2],
  ["E", -TILE / 2, 0],
];

function aid(
  g: CanvasRenderingContext2D,
  lying: Facing,
  x: number,
  y: number,
  px: number,
  only?: number,
): void {
  const k = px / TALL;
  const at = (wx: number, wy: number): [number, number] => {
    const [u, v] = project([wx, wy, 0]);
    return [x + u * k, y + v * k];
  };
  // The body's tile and the eight round it, the body's own darker.
  for (let ty = -1; ty <= 1; ty++) {
    for (let tx = -1; tx <= 1; tx++) {
      const c = [
        at((tx - 0.5) * TILE, (ty - 0.5) * TILE),
        at((tx + 0.5) * TILE, (ty - 0.5) * TILE),
        at((tx + 0.5) * TILE, (ty + 0.5) * TILE),
        at((tx - 0.5) * TILE, (ty + 0.5) * TILE),
      ];
      g.beginPath();
      for (const [i, [cx, cy]] of c.entries()) {
        if (i === 0) g.moveTo(cx, cy);
        else g.lineTo(cx, cy);
      }
      g.closePath();
      if (tx === 0 && ty === 0) {
        g.fillStyle = "#b39a76";
        g.fill();
      }
      g.strokeStyle = "#9c8566";
      g.lineWidth = 1;
      g.stroke();
    }
  }
  // Far to near: the kneeler behind the body, the body and the two beside it, then the near one.
  // `only` draws one kneeler alone with the body.
  const draw = (pose: Pose, facing: Facing, wx: number, wy: number): void => {
    const [ax, ay] = at(wx, wy);
    blit(g, JEN, pose, facing, ax, ay, px);
  };
  const helper = (i: number): void => {
    const [facing, wx, wy] = HELPERS[i] as (typeof HELPERS)[number];
    if (only === undefined || only === i) draw("kneel", facing, wx, wy);
  };
  helper(0);
  draw("down", lying, 0, 0);
  helper(1);
  helper(3);
  helper(2);
}

function kneelPage(g: CanvasRenderingContext2D): void {
  title(g, "Kneel in N, E, S and W at 270 px; the ring is the hand anchor");
  GRID.forEach((facing, i) => {
    const f = frameOf(JEN, "kneel", facing);
    const [x0, x1] = extent(f);
    const k = 270 / TALL;
    const ax = Math.round(i * 480 + 240 - ((x0 + x1) / 2) * k);
    paintFrame(g, f, ax, 640, 270);
    if (f.hand) {
      g.strokeStyle = MARK;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(ax + f.hand[0] * k, 640 + f.hand[1] * k, 6, 0, Math.PI * 2);
      g.stroke();
    }
    text(g, `${facing} kneel`, i * 480 + 240, 300, 18, "center");
  });
}

function kneelAid(g: CanvasRenderingContext2D): void {
  title(
    g,
    "A body down with a kneeler on each tile beside it, each at the near edge of its tile: 1:1, and at three or four times",
  );
  // Each group is drawn 1:1 on its own tile, then shown at that size and blown up.
  const groups: [Facing, number, number][] = [
    ["NE", 65, 3],
    ["SE", 65, 3],
    ["NE", 40, 4],
    ["SE", 40, 4],
  ];
  groups.forEach(([lying, px, times], i) => {
    const w = px === 65 ? 210 : 130;
    const h = px === 65 ? 150 : 95;
    const tile = document.createElement("canvas");
    tile.width = w;
    tile.height = h;
    const t = context2d(tile);
    t.fillStyle = GROUND;
    t.fillRect(0, 0, w, h);
    aid(t, lying, w / 2, h * 0.62, px);
    const x = (i % 2) * 960 + 20;
    const y = 80 + Math.floor(i / 2) * 500;
    g.drawImage(tile, x, y);
    scaled(g, tile, x + w + 16, y, times);
    text(g, `body down ${lying}, ${px} px`, x + w / 2, y + h + 24, 16, "center");
  });
  text(
    g,
    `A tile is ${TILE} units, ${((TILE * 40) / TALL).toFixed(1)} px at 40 px. Kneelers face the body: S from the tile north of it, W from the east, N from the south, E from the west.`,
    24,
    1060,
    15,
  );
}

function kneelPairs(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Each kneeler alone with the body, to see where the hands land: at 65 px at twice, and at 40 px 1:1 below",
  );
  (["NE", "SE"] as const).forEach((lying, r) => {
    HELPERS.forEach(([facing], i) => {
      const w = 210;
      const h = 150;
      const tile = document.createElement("canvas");
      tile.width = w;
      tile.height = h;
      const t = context2d(tile);
      t.fillStyle = GROUND;
      t.fillRect(0, 0, w, h);
      aid(t, lying, w / 2, h * 0.62, 65, i);
      const x = i * 470 + 20;
      const y = 70 + r * 340;
      scaled(g, tile, x, y, 2);
      text(g, `body down ${lying}, kneel ${facing}`, x + w, y + h * 2 + 20, 16, "center");
      const small = document.createElement("canvas");
      small.width = 130;
      small.height = 95;
      const s = context2d(small);
      s.fillStyle = GROUND;
      s.fillRect(0, 0, 130, 95);
      aid(s, lying, 65, 95 * 0.62, 40, i);
      g.drawImage(small, i * 470 + 20 + r * 160, 790);
    });
  });
  text(g, "40 px, 1:1: body down NE (left of each pair) and SE (right)", 24, 920, 16);
}

/** The hurt frames in their rows: each pose with and without the bundle, in its own facings. */
const HURT_ROWS: readonly (readonly HurtPose[])[] = [
  ["hit", "carry-hit"],
  ["fall", "carry-fall", "rise", "carry-rise"],
  ["down", "carry-down", "kneel", "carry-kneel"],
];

function hurtRows(
  g: CanvasRenderingContext2D,
  top: number,
  px: number,
  pitch: number,
  /** How far below the ground line the labels go, clear of the lying frames; null for none. */
  labels: number | null,
): void {
  HURT_ROWS.forEach((row, r) => {
    const y = top + (r + 1) * pitch;
    const cells = row.flatMap((pose) => facingsOf(pose).map((facing) => [pose, facing] as const));
    // Lying frames take twice the width of the others.
    const weight = (pose: HurtPose): number => (bare(pose) === "down" ? 2 : 1);
    const total = cells.reduce((acc, [pose]) => acc + weight(pose), 0);
    const unit = W / total;
    let x = 0;
    for (const [pose, facing] of cells) {
      const w = unit * weight(pose);
      cell(g, frameOf(JEN, pose, facing), x, y, w, px);
      if (labels !== null) text(g, `${pose} ${facing}`, x + w / 2, y + labels, 11, "center");
      x += w;
    }
  });
}

function hurtAt65(colour: string, name: string): Page {
  return (g) => {
    g.fillStyle = colour;
    g.fillRect(0, 0, W, H);
    title(
      g,
      `The hurt poses at 65 px, 1:1, on the ${name}: with and without the bundle, each in its facings`,
    );
    hurtRows(g, 40, 65, 300, 52);
  };
}

function hurt40(g: CanvasRenderingContext2D): void {
  title(g, "The hurt poses at 40 px, 1:1, on the ground, the deck plank and the deck pad");
  [GROUND, PLANK, PAD].forEach((colour, b) => {
    const top = 50 + b * 340;
    band(g, colour, top, 330);
    hurtRows(g, top - 20, 40, 105, b === 0 ? 34 : null);
  });
}

function hurt40x4(g: CanvasRenderingContext2D): void {
  title(g, "Hit, down, rise and kneel at 40 px, at four times, unsmoothed, on the ground");
  const row = (frames: Frame[], y: number): void => {
    let x = 0;
    for (const f of frames) {
      const { tile } = fitted(f, 40, GROUND);
      scaled(g, tile, x, y, 4);
      text(
        g,
        `${f.pose} ${f.facing}`,
        x + (tile.width * 4) / 2,
        y + tile.height * 4 + 18,
        14,
        "center",
      );
      x += tile.width * 4 + 8;
    }
  };
  row(
    FACINGS.map((facing) => frameOf(JEN, "hit", facing)),
    50,
  );
  row(
    DIAGONALS.map((facing) => frameOf(JEN, "down", facing)),
    360,
  );
  row(
    [
      ...DIAGONALS.map((facing) => frameOf(JEN, "rise", facing)),
      ...GRID.map((facing) => frameOf(JEN, "kneel", facing)),
    ],
    620,
  );
}

function hurtBlack(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Flat black at 40 px, at three times and 1:1: stand, wind-up, recovery and hit in E, SE and NW; then down, fall, lever and hold; then kneel, rise and the pickup (take)",
  );
  const row = (frames: Frame[], y: number): void => {
    const tiles = frames.map((f) => fitted(f, 40, GROUND, BLACK).tile);
    const tall = Math.max(...tiles.map((t) => t.height));
    let x = 10;
    tiles.forEach((tile, i) => {
      const f = frames[i] as Frame;
      const top = y + (tall - tile.height) * 3;
      scaled(g, tile, x, top, 3);
      g.drawImage(tile, x, y + tall * 3 + 8 + tall - tile.height);
      text(g, `${f.pose} ${f.facing}`, x + (tile.width * 3) / 2, y + tall * 4 + 26, 12, "center");
      x += tile.width * 3 + 10;
    });
  };
  row(
    (["E", "SE", "NW"] as const).flatMap((facing) =>
      (["stand", "windup", "recovery", "hit"] as const).map((pose) => frameOf(JEN, pose, facing)),
    ),
    50,
  );
  row(
    [
      ...DIAGONALS.map((facing) => frameOf(JEN, "down", facing)),
      ...DIAGONALS.map((facing) => frameOf(JEN, "fall", facing)),
      ...WORK_FACINGS.map((facing) => frameOf(JEN, "lever", facing)),
      ...WORK_FACINGS.map((facing) => frameOf(JEN, "hold", facing)),
    ],
    370,
  );
  row(
    [
      ...GRID.map((facing) => frameOf(JEN, "kneel", facing)),
      ...DIAGONALS.map((facing) => frameOf(JEN, "rise", facing)),
      ...GRID.map((facing) => frameOf(JEN, "take", facing)),
    ],
    720,
  );
}

const hex = (rgb: number): string => `#${rgb.toString(16).padStart(6, "0")}`;

/** A monster sheet frame on its own tile of `bg`, in colour or in one flat colour. */
function monsterTile(f: MonsterFrame, bg: string, solid?: string): HTMLCanvasElement {
  const [x0, y0, x1, y1] = f.box;
  const pad = 4;
  const tile = document.createElement("canvas");
  tile.width = Math.ceil(x1 - x0) + pad * 2;
  tile.height = Math.ceil(y1 - y0) + pad * 2;
  const t = context2d(tile);
  t.fillStyle = bg;
  t.fillRect(0, 0, tile.width, tile.height);
  const ox = pad - x0;
  const oy = pad - y0;
  for (const p of f.paints) {
    if (solid && p.tag === "shadow") continue;
    t.globalAlpha = solid ? 1 : p.alpha;
    t.fillStyle = solid ?? hex(p.rgb);
    t.beginPath();
    for (let i = 0; i < p.pts.length; i += 2) {
      const px = (p.pts[i] as number) + ox;
      const py = (p.pts[i + 1] as number) + oy;
      if (i === 0) t.moveTo(px, py);
      else t.lineTo(px, py);
    }
    t.closePath();
    t.fill();
  }
  t.globalAlpha = 1;
  return tile;
}

function downDead(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Down at 40 px in colour and flat black, beside the monster sheet's dead hunter and dead fodder at landing scale, at three times and 1:1",
  );
  const xs = [110, 370, 630, 830, 970, 1170];
  ["citizen", "black", "hunter", "fodder", "hunter, black", "fodder, black"].forEach((s, i) => {
    text(g, s, xs[i] as number, 70, 16);
  });
  text(g, "1:1", 1340, 70, 16);
  DIAGONALS.forEach((facing, r) => {
    const y = 90 + r * 245;
    text(g, facing, 30, y + 60, 20);
    const tiles = [
      fitted(frameOf(JEN, "down", facing), 40, GROUND).tile,
      fitted(frameOf(JEN, "down", facing), 40, GROUND, BLACK).tile,
    ];
    const dead = (["hunter", "fodder"] as const).map((family) => {
      const f = monsterFrame(family, "dead", facing, 40);
      if (!f) throw new Error(`no dead ${family} ${facing}`);
      return f;
    });
    const monsters = [
      ...dead.map((f) => monsterTile(f, GROUND)),
      ...dead.map((f) => monsterTile(f, GROUND, BLACK)),
    ];
    [...tiles, ...monsters].forEach((tile, i) => {
      scaled(g, tile, xs[i] as number, y, 3);
    });
    // All six at 1:1, side by side.
    let x = 1340;
    for (const tile of [...tiles, ...monsters]) {
      g.drawImage(tile, x, y + 20);
      x += tile.width + 6;
    }
  });
}

function downCuts(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Down and kneel in the four cuts: amber at 65 px and 40 px, then down in green at 40 px",
  );
  CUTS.forEach((cut, r) => {
    const y = 210 + r * 230;
    text(g, cut, 20, y - 60, 18);
    let x = 90;
    const put = (
      look: Look,
      pose: Pose,
      facings: readonly Facing[],
      px: number,
      w: number,
    ): void => {
      for (const facing of facings) {
        cell(g, frameOf(look, pose, facing), x, y, w, px);
        if (r === 0) text(g, `${pose} ${facing}`, x + w / 2, 70, 12, "center");
        x += w;
      }
    };
    const amber: Look = { ...JEN, cut };
    put(amber, "down", DIAGONALS, 65, 135);
    put(amber, "kneel", GRID, 65, 75);
    x += 20;
    put(amber, "down", DIAGONALS, 40, 90);
    put(amber, "kneel", GRID, 40, 50);
    x += 20;
    put({ ...amber, dye: "green" }, "down", DIAGONALS, 40, 90);
  });
}

/** Tiles side by side from x = 10, at `times` and unsmoothed, labelled under; returns the height used. */
function tileRow(
  g: CanvasRenderingContext2D,
  frames: readonly Frame[],
  y: number,
  times: number,
  label: (f: Frame) => string,
): number {
  const tiles = frames.map((f) => fitted(f, 40, GROUND).tile);
  const tall = Math.max(...tiles.map((t) => t.height)) * times;
  let x = 10;
  tiles.forEach((tile, i) => {
    const top = y + tall - tile.height * times;
    scaled(g, tile, x, top, times);
    text(g, label(frames[i] as Frame), x + (tile.width * times) / 2, y + tall + 18, 13, "center");
    x += tile.width * times + 14;
  });
  return tall + 26;
}

function downBundle(g: CanvasRenderingContext2D): void {
  title(
    g,
    "The bundle on a body down: at 270 px; at 65 and 40 px with and without it; at 40 px at three times",
  );
  DIAGONALS.forEach((facing, i) => {
    cell(g, frameOf(JEN, "carry-down", facing), i * 480, 290, 480, 270);
    text(g, `carry-down ${facing}`, i * 480 + 240, 375, 16, "center");
  });
  const both = DIAGONALS.flatMap((facing) =>
    (["carry-down", "down"] as const).map((pose) => frameOf(JEN, pose, facing)),
  );
  both.forEach((f, i) => {
    cell(g, f, i * 240, 450, 240, 65);
    cell(g, f, i * 240, 530, 240, 40);
    text(g, `${f.pose} ${f.facing}`, i * 240 + 120, 560, 13, "center");
  });
  tileRow(g, both, 600, 3, (f) => `${f.pose} ${f.facing}`);
}

/** The frames whose dye falls under 8% (6% with the bundle), from the test's exception. */
const THIN_DYE: readonly [Look["cut"], HurtPose, Facing][] = [
  ["cape", "hit", "E"],
  ["cowl", "hit", "E"],
  ["cape", "fall", "SE"],
  ["cape", "rise", "SE"],
  ["cape", "carry-hit", "E"],
  ["cowl", "carry-hit", "NE"],
  ["cape", "carry-fall", "SE"],
];

function hurtCuts(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Hit, fall and rise in the four cuts at 40 px, 1:1, without and with the bundle; below, the frames under the dye floor at four times",
  );
  const poses = ["hit", "fall", "rise"] as const;
  const columns = poses.flatMap((pose) => facingsOf(pose).map((facing) => [pose, facing] as const));
  const w = 1780 / columns.length;
  columns.forEach(([pose, facing], i) => {
    text(g, `${pose} ${facing}`, 130 + i * w + w / 2, 70, 11, "center");
  });
  CUTS.forEach((cut, c) => {
    [false, true].forEach((carry, r) => {
      const y = 140 + (c * 2 + r) * 62;
      text(g, carry ? `${cut}, bundle` : cut, 16, y - 12, 14);
      columns.forEach(([pose, facing], i) => {
        const name = (carry ? `carry-${pose}` : pose) as Pose;
        cell(g, frameOf({ ...JEN, cut }, name, facing), 130 + i * w, y, w, 40);
      });
    });
  });
  tileRow(
    g,
    THIN_DYE.map(([cut, pose, facing]) => frameOf({ ...JEN, cut }, pose, facing)),
    650,
    4,
    (f) => `${f.look.cut} ${f.pose} ${f.facing}`,
  );
}

// Gathering and the pickup (#772).

const WORK_SIX = ["seam-a", "seam-b", "pile-a", "pile-b", "chest-a", "chest-b"] as const;
const STAND_IN = "#8a8172";

/**
 * The plain block standing in for a site, #753's to draw: across the facing, how far it runs
 * away from the worker, how tall it is, and where its near face is from the work anchor along
 * the facing (positive is away from the worker).
 */
const SITES: Readonly<Record<string, { wide: number; deep: number; tall: number; near: number }>> =
  {
    seam: { wide: 100, deep: 40, tall: 110, near: 0 },
    pile: { wide: 180, deep: 90, tall: 70, near: -18 },
    chest: { wide: 90, deep: 60, tall: 60, near: -10 },
  };

const siteOf = (pose: Pose): string | null =>
  /^(?:carry-)?(seam|pile|chest)-[ab]$/.exec(pose)?.[1] ?? null;

/** The stand-in's corners in the world, bottom four then top four; null for the pickup. */
function standInCorners(f: Frame): [number, number, number][] | null {
  const site = siteOf(f.pose);
  const anchor = workPoint(f.pose, f.facing);
  if (!site || !anchor) return null;
  const s = SITES[site] as (typeof SITES)[string];
  const b = facingBasis(f.facing);
  const along = anchor[0] * b.y[0] + anchor[1] * b.y[1];
  const across = anchor[0] * b.x[0] + anchor[1] * b.x[1];
  const out: [number, number, number][] = [];
  for (const z of [0, s.tall])
    for (const [u, v] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 1],
    ] as const) {
      const a = across + (u * s.wide) / 2;
      const d = along + s.near + v * s.deep;
      out.push([b.x[0] * a + b.y[0] * d, b.x[1] * a + b.y[1] * d, z]);
    }
  return out;
}

/** Draws the stand-in block with its ground anchor at (x, y), see-through when it is in front. */
function standIn(g: CanvasRenderingContext2D, f: Frame, x: number, y: number, px: number): void {
  const corners = standInCorners(f);
  if (!corners) return;
  const k = px / TALL;
  const pts = corners.map((c) => {
    const [u, v] = project(c);
    return [x + u * k, y + v * k] as const;
  });
  const faces = [
    [0, 1, 2, 3],
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
    [4, 5, 6, 7],
  ];
  g.save();
  g.globalAlpha = f.facing === "S" ? 0.45 : 0.9;
  g.fillStyle = STAND_IN;
  g.strokeStyle = INK;
  g.lineWidth = 1;
  for (const face of faces) {
    g.beginPath();
    face.forEach((i, n) => {
      const [px2, py2] = pts[i] as readonly [number, number];
      if (n === 0) g.moveTo(px2, py2);
      else g.lineTo(px2, py2);
    });
    g.closePath();
    g.fill();
    g.stroke();
  }
  g.restore();
  if (px >= 150) {
    const top = pts.slice(4).reduce((a, p) => (p[1] < a[1] ? p : a));
    text(g, "stand-in", top[0], top[1] - 6, 12, "center");
  }
}

/** A ring on an anchor of a frame drawn with its ground anchor at (x, y). */
function ring(
  g: CanvasRenderingContext2D,
  at: readonly [number, number] | null,
  x: number,
  y: number,
  px: number,
): void {
  if (!at) return;
  const k = px / TALL;
  g.strokeStyle = MARK;
  g.lineWidth = 2;
  g.beginPath();
  g.arc(x + at[0] * k, y + at[1] * k, 6, 0, Math.PI * 2);
  g.stroke();
}

/**
 * A work drawing at 270 px in a cell `w` wide whose ground line is at `y`, centred on the figure
 * and its stand-in, the block drawn behind it or, when it stands south of the worker, in front.
 * The ring is the work anchor, or the hand anchor on the pickup.
 */
function workCell(
  g: CanvasRenderingContext2D,
  f: Frame,
  x: number,
  y: number,
  w: number,
  hood?: string,
): void {
  const px = 270;
  const k = px / TALL;
  const [fx0, fx1] = extent(f);
  const xs = [fx0, fx1, ...(standInCorners(f) ?? []).map((c) => project(c)[0])];
  const ax = Math.round(x + w / 2 - ((Math.min(...xs) + Math.max(...xs)) / 2) * k);
  const front = f.facing === "S";
  if (!front) standIn(g, f, ax, y, px);
  paintFrame(g, f, ax, Math.round(y), px, hood ? { hood } : {});
  if (front) standIn(g, f, ax, y, px);
  ring(g, f.work ?? f.hand, ax, y, px);
}

function gatherEW(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Work at a seam, a heap and a chest, E above and W below, at 270 px: each pair side by side, the ring the work anchor, the blocks stand-ins for the sites (#753)",
  );
  (["E", "W"] as const).forEach((facing, r) => {
    const y = 450 + r * 540;
    WORK_SIX.forEach((pose, i) => {
      workCell(g, frameOf(JEN, pose, facing), i * 320, y, 320);
      text(g, `${pose} ${facing}`, i * 320 + 160, y + 36, 18, "center");
    });
  });
}

function gatherNS(poses: readonly Pose[], heading: string): Page {
  return (g) => {
    title(g, heading);
    poses.forEach((pose, i) => {
      const row = Math.floor(i / 2);
      const col = (i % 2) * 960;
      const y = 470 + row * 540;
      const n = frameOf(JEN, pose, "N");
      workCell(g, n, col, y, 320);
      workCell(g, n, col + 320, y, 320, HOOD);
      workCell(g, frameOf(JEN, pose, "S"), col + 640, y, 320);
      text(g, `${pose} N`, col + 160, y + 36, 18, "center");
      text(g, `${pose} N, above the collar covered`, col + 480, y + 36, 16, "center");
      text(g, `${pose} S`, col + 800, y + 36, 18, "center");
    });
  };
}

function gatherTake(g: CanvasRenderingContext2D): void {
  title(
    g,
    "The pickup in the eight facings at 270 px, the ring the hand anchor; below, the same with the bundle at 65 px",
  );
  FACINGS.forEach((facing, i) => {
    workCell(g, frameOf(JEN, "take", facing), i * 240, 560, 240);
    text(g, `take ${facing}`, i * 240 + 120, 596, 18, "center");
    cell(g, frameOf(JEN, "carry-take", facing), i * 240, 860, 240, 65);
    text(g, `carry-take ${facing}`, i * 240 + 120, 892, 15, "center");
  });
}

/** Every gather frame, without the bundle then with it, each pose in its facings. */
const gatherFrames = (carry: boolean): [Pose, Facing][] =>
  allFrames().filter(
    ([pose]) =>
      (GATHER_POSES as readonly string[]).includes(pose) && pose.startsWith("carry-") === carry,
  );

function gatherSmall(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Every gather frame at 65 px (above) and 40 px (below), 1:1, on the ground: without the bundle, then with it",
  );
  [false, true].forEach((carry, half) => {
    const frames = gatherFrames(carry);
    const per = 16;
    frames.forEach(([pose, facing], i) => {
      const x = (i % per) * 120;
      const y = 170 + (half * 2 + Math.floor(i / per)) * 108;
      cell(g, frameOf(JEN, pose, facing), x, y, 120, 65);
      text(g, `${pose.replace("carry-", "c-")} ${facing}`, x + 60, y + 16, 11, "center");
    });
    frames.forEach(([pose, facing], i) => {
      cell(g, frameOf(JEN, pose, facing), i * 60, 680 + half * 150, 60, 40);
    });
  });
  text(
    g,
    "40 px rows: without the bundle, then with it, in the order of the 65 px rows.",
    24,
    1060,
    15,
  );
}

/** Tiles at `times` and unsmoothed, wrapping onto new rows, labelled under. */
function tileGrid(
  g: CanvasRenderingContext2D,
  frames: readonly Frame[],
  top: number,
  times: number,
  solid?: string,
  labels = true,
): number {
  const tiles = frames.map((f) => fitted(f, 40, GROUND, solid).tile);
  const tall = Math.max(...tiles.map((t) => t.height)) * times;
  let x = 10;
  let y = top;
  tiles.forEach((tile, i) => {
    const w = tile.width * times;
    if (x + w > W - 10) {
      x = 10;
      y += tall + 30;
    }
    scaled(g, tile, x, y + tall - tile.height * times, times);
    const f = frames[i] as Frame;
    if (labels) text(g, `${f.pose} ${f.facing}`, x + w / 2, y + tall + 18, 13, "center");
    x += w + 14;
  });
  return y + tall + 30 - top;
}

function gather40x4(carry: boolean): Page {
  return (g) => {
    title(
      g,
      `Every gather frame ${carry ? "with" : "without"} the bundle at 40 px, at four times, unsmoothed, on the ground`,
    );
    tileGrid(
      g,
      gatherFrames(carry).map(([pose, facing]) => frameOf(JEN, pose, facing)),
      50,
      4,
    );
  };
}

/** Tiles in flat black side by side at four times, each with its 1:1 copy under it. */
function blackStrip(
  g: CanvasRenderingContext2D,
  frames: readonly Frame[],
  x0: number,
  y: number,
  labels = true,
): number {
  const tiles = frames.map((f) => fitted(f, 40, GROUND, BLACK).tile);
  const tall = Math.max(...tiles.map((t) => t.height));
  let x = x0;
  tiles.forEach((tile, i) => {
    const f = frames[i] as Frame;
    scaled(g, tile, x, y + (tall - tile.height) * 4, 4);
    g.drawImage(tile, x, y + tall * 4 + 8 + tall - tile.height);
    if (labels)
      text(g, `${f.pose} ${f.facing}`, x + (tile.width * 4) / 2, y + tall * 5 + 26, 12, "center");
    x += tile.width * 4 + 12;
  });
  return x;
}

/** `rise` is drawn on the diagonals only: the one beside each of E, S and W. */
const RISE_NEAR: Readonly<Record<"E" | "S" | "W", Facing>> = { E: "SE", S: "SW", W: "NW" };

function gatherBlackA(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Flat black at 40 px, at four times and 1:1: stand, take, pile-a, kneel, rise and hit in E, S and W (rise in the diagonal beside each); then seam-b beside the strike's contact",
  );
  const six = (facing: "E" | "S" | "W"): Frame[] => [
    frameOf(JEN, "stand", facing),
    frameOf(JEN, "take", facing),
    frameOf(JEN, "pile-a", facing),
    frameOf(JEN, "kneel", facing),
    frameOf(JEN, "rise", RISE_NEAR[facing]),
    frameOf(JEN, "hit", facing),
  ];
  blackStrip(g, [...six("E"), ...six("S")], 10, 60);
  const after = blackStrip(g, six("W"), 10, 420);
  blackStrip(
    g,
    (["E", "W"] as const).flatMap((facing) => [
      frameOf(JEN, "seam-b", facing),
      frameOf(JEN, "contact", facing),
    ]),
    after + 60,
    420,
  );
}

function gatherBlackB(g: CanvasRenderingContext2D): void {
  title(g, "The six work drawings in flat black at 40 px in N, E, S and W, at four times and 1:1");
  const frames = (facings: readonly Facing[]): Frame[] =>
    WORK_SIX.flatMap((pose) => facings.map((facing) => frameOf(JEN, pose, facing)));
  blackStrip(g, frames(["N", "E"]), 10, 60);
  blackStrip(g, frames(["S", "W"]), 10, 560);
}

/** The work line-up's fixed shuffle of the six work drawings and the pickup. */
const WORK_LINEUP: readonly Pose[] = [
  "pile-b",
  "take",
  "chest-b",
  "seam-a",
  "pile-a",
  "seam-b",
  "chest-a",
];

function gatherLineup(g: CanvasRenderingContext2D): void {
  title(
    g,
    "The work line-up: seven drawings facing E in flat black at 40 px, at four times and 1:1 (the key is on gather-lineup-key)",
  );
  blackStrip(
    g,
    WORK_LINEUP.map((pose) => frameOf(JEN, pose, "E")),
    60,
    200,
    false,
  );
}

function gatherLineupKey(g: CanvasRenderingContext2D): void {
  title(g, "The work line-up key: the drawings left to right");
  WORK_LINEUP.forEach((pose, i) => {
    text(g, `${i + 1}. ${pose}`, 60, 120 + i * 44, 22);
  });
}

function gatherCutsN(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Each gather drawing with the bundle facing N in the four cuts, at 65 px (left) and 40 px (right)",
  );
  const poses = [...WORK_SIX, "take"] as const;
  poses.forEach((pose, i) => {
    text(g, pose, 110 + i * 120 + 60, 80, 15, "center");
    text(g, pose, 1000 + i * 120 + 60, 80, 15, "center");
  });
  CUTS.forEach((cut, r) => {
    const y = 230 + r * 220;
    text(g, cut, 20, y - 60, 18);
    poses.forEach((pose, i) => {
      const f = frameOf({ ...JEN, cut }, `carry-${pose}` as Pose, "N");
      cell(g, f, 110 + i * 120, y, 120, 65);
      cell(g, f, 1000 + i * 120, y, 120, 40);
    });
  });
}

// The other nine deck posts (#771).

/** A duty drawing's stand-in shapes as screen polygons and bars, from its ground anchor. */
type Pt = [number, number];

function dutyShapes(f: Frame): { polys: Pt[][]; bars: [Pt, Pt][] } {
  const polys: Pt[][] = [];
  const bars: [Pt, Pt][] = [];
  if (!isDuty(f.pose)) return { polys, bars };
  const b = facingBasis(f.facing);
  const P = (v: readonly [number, number, number]): [number, number] =>
    project([b.x[0] * v[0] + b.y[0] * v[1], b.x[1] * v[0] + b.y[1] * v[1], v[2]] as const);
  for (const s of STAND_INS[f.pose as DutyPose]) {
    if (s.kind === "bar") bars.push([P(s.from), P(s.to)]);
    else if (s.kind === "ring") {
      const pts: [number, number][] = [];
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        pts.push(P([s.at[0] + Math.cos(a) * s.r, s.at[1] + Math.sin(a) * s.r, s.at[2]]));
      }
      polys.push(pts);
    } else {
      const [x0, y0, z0] = s.min;
      const [x1, y1, z1] = s.max;
      const c = (x: number, y: number, z: number): [number, number] => P([x, y, z]);
      for (const face of [
        [c(x0, y0, z0), c(x1, y0, z0), c(x1, y1, z0), c(x0, y1, z0)],
        [c(x0, y0, z0), c(x1, y0, z0), c(x1, y0, z1), c(x0, y0, z1)],
        [c(x1, y0, z0), c(x1, y1, z0), c(x1, y1, z1), c(x1, y0, z1)],
        [c(x1, y1, z0), c(x0, y1, z0), c(x0, y1, z1), c(x1, y1, z1)],
        [c(x0, y1, z0), c(x0, y0, z0), c(x0, y0, z1), c(x0, y1, z1)],
        [c(x0, y0, z1), c(x1, y0, z1), c(x1, y1, z1), c(x0, y1, z1)],
      ])
        polys.push(face);
    }
  }
  return { polys, bars };
}

/** Draws a duty drawing's stand-ins with its ground anchor at (x, y), labelled at 150 px and up. */
function dutyStandIn(
  g: CanvasRenderingContext2D,
  f: Frame,
  x: number,
  y: number,
  px: number,
): void {
  const k = px / TALL;
  const { polys, bars } = dutyShapes(f);
  const S = ([u, v]: [number, number]): [number, number] => [x + u * k, y + v * k];
  g.save();
  g.globalAlpha = 0.9;
  g.fillStyle = STAND_IN;
  g.strokeStyle = INK;
  g.lineWidth = 1;
  for (const poly of polys) {
    g.beginPath();
    poly.map(S).forEach(([px2, py2], n) => {
      if (n === 0) g.moveTo(px2, py2);
      else g.lineTo(px2, py2);
    });
    g.closePath();
    g.fill();
    g.stroke();
  }
  g.lineCap = "round";
  for (const [a, b] of bars) {
    const [p, q] = [S(a), S(b)];
    for (const [colour, width] of [
      [INK, 9 * k + 2],
      [STAND_IN, 9 * k],
    ] as const) {
      g.strokeStyle = colour;
      g.lineWidth = Math.max(1, width);
      g.beginPath();
      g.moveTo(p[0], p[1]);
      g.lineTo(q[0], q[1]);
      g.stroke();
    }
  }
  g.restore();
  if (px >= 150 && (polys.length > 0 || bars.length > 0)) {
    const pts = [...polys.flat(), ...bars.flat()].map(S);
    const top = pts.reduce((a, p) => (p[1] < a[1] ? p : a));
    text(g, "stand-in", top[0], top[1] - 6, 12, "center");
  }
}

/** A duty drawing in a cell `w` wide, centred on the figure and its stand-ins, anchor ringed. */
function dutyCell(
  g: CanvasRenderingContext2D,
  f: Frame,
  x: number,
  y: number,
  w: number,
  px: number,
): void {
  const k = px / TALL;
  const [fx0, fx1] = extent(f);
  const { polys, bars } = dutyShapes(f);
  const xs = [fx0, fx1, ...[...polys.flat(), ...bars.flat()].map((p) => p[0])];
  const ax = Math.round(x + w / 2 - ((Math.min(...xs) + Math.max(...xs)) / 2) * k);
  dutyStandIn(g, f, ax, y, px);
  if (px <= 65) blit(g, f.look, f.pose, f.facing, ax, Math.round(y), px);
  else paintFrame(g, f, ax, Math.round(y), px);
  if (px >= 150) ring(g, f.work, ax, y, px);
}

function postsPage(poses: readonly DutyPose[], heading: string): Page {
  return (g) => {
    title(g, heading);
    const w = W / poses.length;
    (["E", "W"] as const).forEach((facing, r) => {
      const y = 470 + r * 530;
      poses.forEach((pose, i) => {
        dutyCell(g, frameOf(JEN, pose, facing), i * w, y, w, 270);
        text(g, `${pose} ${facing}`, i * w + w / 2, y + 36, 18, "center");
      });
    });
  };
}

const dutyFrames = (): Frame[] =>
  allFrames()
    .filter(([pose]) => isDuty(pose))
    .map(([pose, facing]) => frameOf(JEN, pose, facing));

function postsSmall(g: CanvasRenderingContext2D): void {
  title(
    g,
    "Every duty drawing at 65 px and 40 px, 1:1, on the ground, the deck plank and the deck pad, each in E then W",
  );
  const frames = dutyFrames();
  const w = W / frames.length;
  (
    [
      [GROUND, "ground"],
      [PLANK, "deck plank"],
      [PAD, "deck pad"],
    ] as const
  ).forEach(([colour, name], r) => {
    const top = 50 + r * 340;
    band(g, colour, top, 330);
    text(g, name, 24, top + 22, 15);
    frames.forEach((f, i) => {
      cell(g, f, i * w, top + 150, w, 65);
      cell(g, f, i * w, top + 280, w, 40);
    });
  });
  frames.forEach((f, i) => {
    if (i % 2 === 0) text(g, f.pose, i * w + w, 1066, 11, "center");
  });
}

function posts40x4(g: CanvasRenderingContext2D): void {
  title(g, "Every duty drawing at 40 px, at four times, unsmoothed, on the ground");
  tileGrid(g, dutyFrames(), 60, 4);
}

/** The drawing the line-up shows for each duty: a gun's first seat aft, its second fore. */
const LINEUP_DRAWING: Readonly<Record<(typeof DUTIES)[number], Pose>> = Object.fromEntries(
  DUTIES.map((duty) => {
    const seats = DUTY_DRAWINGS[duty];
    const seat = (duty === "fore_gun" ? seats[1] : seats[0]) as readonly Pose[];
    return [duty, seat[seat.length - 1] as Pose];
  }),
) as Record<(typeof DUTIES)[number], Pose>;
/** The black row's fixed shuffle of the twelve duties. */
const DUTY_SHUFFLE = [7, 2, 10, 5, 0, 8, 3, 11, 1, 6, 9, 4];

function postsLineup(g: CanvasRenderingContext2D): void {
  title(
    g,
    "The twelve duties in DUTIES order at 65 px facing E, a post with two drawings in -b; below, the same twelve in flat black in a fixed shuffle (the key is on posts-lineup-key)",
  );
  const w = W / DUTIES.length;
  DUTIES.forEach((duty, i) => {
    const f = frameOf(JEN, LINEUP_DRAWING[duty], "E");
    dutyCell(g, f, i * w, 300, w, 65);
    text(g, duty, i * w + w / 2, 340, 15, "center");
    text(g, f.pose, i * w + w / 2, 360, 12, "center");
  });
  const shuffled = DUTY_SHUFFLE.map((i) =>
    frameOf(JEN, LINEUP_DRAWING[DUTIES[i] as (typeof DUTIES)[number]], "E"),
  );
  shuffled.forEach((f, i) => {
    const { tile } = fitted(f, 65, GROUND, BLACK);
    g.drawImage(tile, Math.round(i * w + w / 2 - tile.width / 2), 560 - tile.height);
  });
  tileGrid(g, shuffled, 640, 3, BLACK, false);
}

function postsLineupKey(g: CanvasRenderingContext2D): void {
  title(
    g,
    "The duty line-up key: the black rows left to right (65 px above, 40 px at three times below)",
  );
  DUTY_SHUFFLE.forEach((n, i) => {
    const duty = DUTIES[n] as (typeof DUTIES)[number];
    text(g, `${i + 1}. ${duty} (${LINEUP_DRAWING[duty]})`, 60, 120 + i * 44, 22);
  });
}

export const PAGES: Readonly<Record<string, Page>> = {
  turnaround,
  "strike-a": strikePage(
    ["N", "NE", "E", "SE"],
    "Strike contact at 270 px, each beside a copy with everything above the collar covered (N NE E SE)",
  ),
  "strike-b": strikePage(
    ["S", "SW", "W", "NW"],
    "Strike contact at 270 px, each beside a copy with everything above the collar covered (S SW W NW)",
  ),
  "strike-c": windupRecovery,
  "walk-65": walk65,
  "walk-270": walk270,
  "small-65-ground": smallAt(65, GROUND, "ground"),
  "small-65-plank": smallAt(65, PLANK, "deck plank"),
  "small-65-pad": smallAt(65, PAD, "deck pad"),
  "small-40": small40,
  "small-40x4": small40x4,
  helms,
  "helms-black": helmsBlack,
  "cuts-dyes": cutsAndDyes,
  "front-dye": frontDye,
  work,
  carry,
  sheath: sheathPage,
  lineup: lineup(true),
  "lineup-nw": lineup(false),
  "lineup-black": lineupBlack,
  "lineup-key": key,
  hit: hitPage,
  "down-a": sequencePage(
    ["NE", "SE"],
    "Hit, fall, down, rise and stand at 270 px, NE above and SE below (a lying frame faces where its crown points)",
  ),
  "down-b": sequencePage(
    ["SW", "NW"],
    "Hit, fall, down, rise and stand at 270 px, SW above and NW below (a lying frame faces where its crown points)",
  ),
  "down-carry": sequenceCarry,
  kneel: kneelPage,
  "kneel-aid": kneelAid,
  "kneel-pairs": kneelPairs,
  "hurt-65-ground": hurtAt65(GROUND, "ground"),
  "hurt-65-plank": hurtAt65(PLANK, "deck plank"),
  "hurt-65-pad": hurtAt65(PAD, "deck pad"),
  "hurt-40": hurt40,
  "hurt-40x4": hurt40x4,
  "hurt-black": hurtBlack,
  "down-dead": downDead,
  "down-cuts": downCuts,
  "down-bundle": downBundle,
  "hurt-cuts": hurtCuts,
  "gather-ew": gatherEW,
  "gather-ns-a": gatherNS(
    ["seam-a", "seam-b", "pile-a", "pile-b"],
    "Work at a seam and a heap in N and S at 270 px, each N beside a copy with everything above the collar covered",
  ),
  "gather-ns-b": gatherNS(
    ["chest-a", "chest-b"],
    "Work at a chest in N and S at 270 px, each N beside a copy with everything above the collar covered",
  ),
  "gather-take": gatherTake,
  "gather-small": gatherSmall,
  "gather-40x4": gather40x4(false),
  "gather-40x4-carry": gather40x4(true),
  "gather-black-a": gatherBlackA,
  "gather-black-b": gatherBlackB,
  "gather-lineup": gatherLineup,
  "gather-lineup-key": gatherLineupKey,
  "gather-cuts-n": gatherCutsN,
  "posts-a": postsPage(
    ["engine-a", "engine-b", "forge-a", "forge-b"],
    "The engine and the forge at 270 px, E above and W below: each pair side by side, the ring the work anchor, the grey shapes stand-ins for the fixtures (#754)",
  ),
  "posts-b": postsPage(
    ["bellows-a", "bellows-b", "bench-a", "bench-b"],
    "The bellows and the bench at 270 px, E above and W below: each pair side by side, the ring the work anchor (the bellows' is its grip in -a), the grey shapes stand-ins for the fixtures (#754)",
  ),
  "posts-c": postsPage(
    ["crane-a", "crane-b", "galley-a", "galley-b"],
    "The crane and the galley at 270 px, E above and W below: each pair side by side, the ring the work anchor, the grey shapes stand-ins for the fixtures (#754)",
  ),
  "posts-d": postsPage(
    ["hold", "chart", "lookout"],
    "The hold, the chart table and the lookout at 270 px, E above and W below: the ring the work anchor, the grey shapes stand-ins for the fixtures (#754)",
  ),
  "posts-small": postsSmall,
  "posts-40x4": posts40x4,
  "posts-lineup": postsLineup,
  "posts-lineup-key": postsLineupKey,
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
  g.fillStyle = name.startsWith("lineup-key") ? PAPER : GROUND;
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
