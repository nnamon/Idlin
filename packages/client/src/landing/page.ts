// What a landing sheet page is made of: bitmaps put down in order. Set pieces,
// citizens and monsters are baked once and drawn from atlas textures by
// gl.ts, so a page goes down the way the live landing will.

import { bake } from "../citizen/atlas.ts";
import { type Gear, type Look, NEWCOMER } from "../citizen/look.ts";
import type { Facing, Pose } from "../citizen/pose.ts";
import {
  CLUB,
  EYE,
  type Family,
  HIDE,
  type Facing as MFacing,
  type Pose as MPose,
  monsterFrame,
  RED,
  TOOTH,
} from "../lookdev/c-monster.ts";
import { bakeDrawing, context2d, type Drawing } from "./draw.ts";
import type { Sprite } from "./gl.ts";
import { BLACK, HIDE_TONES } from "./palette.ts";

export const W = 1920;
export const H = 1080;
export const LABEL = "#2e2b26";

const labels = new Map<string, HTMLCanvasElement>();
const blocks = new Map<string, HTMLCanvasElement>();
const monsters = new Map<string, { canvas: HTMLCanvasElement; ax: number; ay: number }>();

export class Page {
  readonly sprites: Sprite[] = [];

  /** A label with its baseline at y: left-aligned, centred or right-aligned on x. */
  text(
    s: string,
    x: number,
    y: number,
    size = 16,
    align: "left" | "center" | "right" = "left",
    colour = LABEL,
  ): void {
    const key = `${s}/${size}/${colour}`;
    let img = labels.get(key);
    if (!img) {
      const probe = context2d(document.createElement("canvas"));
      probe.font = `${size}px sans-serif`;
      const w = Math.ceil(probe.measureText(s).width) + 4;
      img = document.createElement("canvas");
      img.width = Math.max(1, w);
      img.height = Math.ceil(size * 1.4);
      const g = context2d(img);
      g.font = `${size}px sans-serif`;
      g.fillStyle = colour;
      g.textBaseline = "alphabetic";
      g.fillText(s, 2, Math.round(size * 1.05));
      labels.set(key, img);
    }
    const dx = align === "left" ? 0 : align === "center" ? img.width / 2 : img.width;
    this.sprites.push({ img, x: x - dx, y: y - Math.round(size * 1.05) });
  }

  title(s: string): void {
    this.text(s, 24, 34, 22);
  }

  /** A flat block of colour. */
  block(colour: string, x: number, y: number, w: number, h: number): void {
    const key = `${colour}/${w}/${h}`;
    let img = blocks.get(key);
    if (!img) {
      img = document.createElement("canvas");
      img.width = Math.max(1, Math.round(w));
      img.height = Math.max(1, Math.round(h));
      const g = context2d(img);
      g.fillStyle = colour;
      g.fillRect(0, 0, img.width, img.height);
      blocks.set(key, img);
    }
    this.sprites.push({ img, x, y });
  }

  /** A bitmap with its top left at (x, y). */
  image(img: HTMLCanvasElement, x: number, y: number, s = 1): void {
    this.sprites.push({ img, x, y, s });
  }

  /** A set piece with its ground anchor at (x, y), `s` times its baked size. */
  piece(d: Drawing, x: number, y: number, s = 1): void {
    const b = bakeDrawing(d);
    this.sprites.push({
      img: b.canvas,
      x: Math.round(x) - b.ax * s,
      y: Math.round(y) - b.ay * s,
      s,
    });
  }

  /** A citizen from the citizen sheet's baked frames, ground anchor at (x, y). */
  citizen(
    look: Look,
    pose: Pose,
    facing: Facing,
    px: number,
    x: number,
    y: number,
    s = 1,
    gear: Gear = NEWCOMER,
  ): void {
    const b = bake(look, gear, pose, facing, px);
    this.sprites.push({
      img: b.canvas,
      x: Math.round(x) - b.ax * s,
      y: Math.round(y) - b.ay * s,
      s,
    });
  }

  /** A monster from the monster sheet, for a citizen `px` tall, ground anchor at (x, y). */
  monster(
    family: Family,
    pose: MPose,
    facing: MFacing,
    px: number,
    x: number,
    y: number,
    s = 1,
    ink: Ink = "awake",
    build = 0,
  ): void {
    const b = bakeMonster(family, pose, facing, px, ink, build);
    this.sprites.push({
      img: b.canvas,
      x: Math.round(x) - b.ax * s,
      y: Math.round(y) - b.ay * s,
      s,
    });
  }
}

/**
 * The ink a monster is drawn in on the landing (art.md, sections 3 and 6): its sheet's drawing,
 * or the horde's, the same hide with a light rim along the back, paper eyes and teeth, no red and
 * no wood, so a body in the band reads against the hazed ground (#847). Neither carries the
 * sheet's shadow: the landing casts its own from the bitmap.
 */
export type Ink = "awake" | "horde";

/** The paper of the horde's eyes and teeth. */
const PAPER = 0xefe3c6;
const num = (hex: string): number => Number.parseInt(hex.slice(1), 16);
/** The rim along a horde body's back, and the outline under it. */
const HORDE_RIM = num(HIDE_TONES[4]);
const HORDE_OUTLINE = num(BLACK);
/**
 * The horde's hide, a step lighter than the sheet's, tone for tone, so the band reads as bodies
 * against the dark haze rather than a dark wall of legs; the club's wood takes the hide too.
 */
const HORDE_HIDE = new Map<number, number>([
  [HIDE.darkest, HIDE.shade],
  [HIDE.shade, HIDE.base],
  [HIDE.base, HIDE.light],
  [HIDE.light, HIDE.top],
  [CLUB.shade, HIDE.shade],
  [CLUB.base, HIDE.base],
  [CLUB.light, HIDE.light],
]);

const hex = (rgb: number): string => `#${rgb.toString(16).padStart(6, "0")}`;

/** A paint's colour and strength in an ink, or null to leave it out. */
export function inked(
  rgb: number,
  alpha: number,
  tag: string,
  ink: Ink,
): { rgb: number; alpha: number } | null {
  if (tag === "shadow") return null;
  if (ink !== "horde") return { rgb, alpha };
  if (rgb === EYE || rgb === RED || rgb === TOOTH) return { rgb: PAPER, alpha };
  return { rgb: HORDE_HIDE.get(rgb) ?? rgb, alpha };
}

/** A monster frame painted into a bitmap once, in an ink and one of its family's builds. */
export function bakeMonster(
  family: Family,
  pose: MPose,
  facing: MFacing,
  px: number,
  ink: Ink = "awake",
  build = 0,
): { canvas: HTMLCanvasElement; ax: number; ay: number } {
  const key = `${family}/${pose}/${facing}/${px}/${ink}/${build}`;
  const hit = monsters.get(key);
  if (hit) return hit;
  const f = monsterFrame(family, pose, facing, px, build);
  if (!f) throw new Error(`no monster frame ${key}`);
  const [x0, y0, x1, y1] = f.box;
  const pad = 2;
  const ax = Math.ceil(-x0) + pad;
  const ay = Math.ceil(-y0) + pad;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(x1 - x0) + pad * 2 + 1;
  canvas.height = Math.ceil(y1 - y0) + pad * 2 + 1;
  const g = context2d(canvas);
  const shape = (pts: readonly number[], dy: number): void => {
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      const x = ax + (pts[i] as number);
      const y = ay + (pts[i + 1] as number) + dy;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();
    g.fill();
  };
  for (const p of f.paints) {
    if (ink === "horde" && p.tag === "outline") {
      // The rim along the back: the outline in the hide's top tone, then in the outline's own a
      // pixel and a half lower, so the rim shows only on the side toward the light above.
      g.globalAlpha = 1;
      g.fillStyle = hex(HORDE_RIM);
      shape(p.pts, 0);
      g.fillStyle = hex(HORDE_OUTLINE);
      shape(p.pts, 1.5);
      continue;
    }
    const c = inked(p.rgb, p.alpha, p.tag, ink);
    if (!c) continue;
    g.globalAlpha = c.alpha;
    g.fillStyle = hex(c.rgb);
    shape(p.pts, 0);
  }
  g.globalAlpha = 1;
  const out = { canvas, ax, ay };
  monsters.set(key, out);
  return out;
}
