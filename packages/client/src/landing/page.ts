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
  MOUTH,
  type Pose as MPose,
  monsterFrame,
  OUTLINE,
  RED,
  TOOTH,
} from "../lookdev/c-monster.ts";
import { bakeDrawing, context2d, type Drawing } from "./draw.ts";
import type { Sprite } from "./gl.ts";
import { HIDES, HORDE_EYES, HORDE_HIDES, HORDE_OUTLINE, HORDE_RIM } from "./palette.ts";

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
 * The ink a monster is drawn in on the landing (art.md, sections 3 and 6): "awake" for a pack
 * at rest, in a fight or dead, in its family's hide (`HIDES`) with its red eyes; "horde" for the
 * horde, near-black in its family's tint (`HORDE_HIDES`), with a warm rim on its west side and
 * red-orange eyes, no paper and no wood (#897). Neither carries the sheet's shadow: the landing
 * casts its own from the bitmap.
 */
export type Ink = "awake" | "horde";

const num = (hex: string): number => Number.parseInt(hex.slice(1), 16);
/** The sheet's five hide tones, darkest first, as the family hides list theirs. */
const SHEET_HIDE = [HIDE.darkest, HIDE.shade, HIDE.base, HIDE.light, HIDE.top] as const;
/** A horde body's teeth and the inside of its mouth: dull, so only the eyes are lit. */
const HORDE_TOOTH = 0x8a7a64;
const HORDE_MOUTH = 0x2a0e0a;
/** A horde spider's eye: the red middle only, a step below the others' orange. */
const HORDE_SPIDER_EYE = "#d8582a";

/** Each family's tones in an ink, keyed by the sheet colour they replace. */
const tones = new Map<string, Map<number, number>>();
function toneMap(family: Family, ink: Ink): Map<number, number> {
  const key = `${family}/${ink}`;
  const hit = tones.get(key);
  if (hit) return hit;
  const hide = (ink === "horde" ? HORDE_HIDES : HIDES)[family].map(num);
  const m = new Map<number, number>();
  SHEET_HIDE.forEach((c, i) => {
    m.set(c, hide[i] as number);
  });
  // The club's wood takes the hide's middle tones.
  m.set(CLUB.shade, hide[1] as number);
  m.set(CLUB.base, hide[2] as number);
  m.set(CLUB.light, hide[3] as number);
  m.set(OUTLINE, num(HORDE_OUTLINE));
  if (ink === "horde" && family === "fodder") {
    // A spider's one eye is most of its front: only its middle is lit, and a step down, so a
    // swarm reads as spiders and not as a string of beads (#897's look pass).
    m.set(EYE, hide[4] as number);
    m.set(RED, num(HORDE_SPIDER_EYE));
    m.set(TOOTH, HORDE_TOOTH);
    m.set(MOUTH, HORDE_MOUTH);
  } else if (ink === "horde") {
    m.set(EYE, num(HORDE_EYES[0]));
    m.set(RED, num(HORDE_EYES[1]));
    m.set(TOOTH, HORDE_TOOTH);
    m.set(MOUTH, HORDE_MOUTH);
  }
  tones.set(key, m);
  return m;
}

/** A paint's colour and strength in a family's ink, or null to leave it out. */
export function inked(
  rgb: number,
  alpha: number,
  tag: string,
  ink: Ink,
  family: Family = "hunter",
): { rgb: number; alpha: number } | null {
  if (tag === "shadow") return null;
  return { rgb: toneMap(family, ink).get(rgb) ?? rgb, alpha };
}

const hex = (rgb: number): string => `#${rgb.toString(16).padStart(6, "0")}`;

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
  const pad = 3;
  const ax = Math.ceil(-x0) + pad;
  const ay = Math.ceil(-y0) + pad;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(x1 - x0) + pad * 2 + 1;
  canvas.height = Math.ceil(y1 - y0) + pad * 2 + 1;
  const g = context2d(canvas);
  const trace = (pts: readonly number[], dx: number): void => {
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      const x = ax + (pts[i] as number) + dx;
      const y = ay + (pts[i + 1] as number);
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();
  };
  const glow = hex(num(HORDE_EYES[1]));
  for (const p of f.paints) {
    if (ink === "horde" && p.tag === "outline") {
      // The rim on the west side: the outline in the rim's colour, then in the outline's own
      // two pixels east, so the rim shows only on the side toward the key light.
      g.globalAlpha = 1;
      g.fillStyle = HORDE_RIM;
      trace(p.pts, 0);
      g.fill();
      g.fillStyle = HORDE_OUTLINE;
      trace(p.pts, 2);
      g.fill();
      continue;
    }
    const c = inked(p.rgb, p.alpha, p.tag, ink, family);
    if (!c) continue;
    g.globalAlpha = c.alpha;
    g.fillStyle = hex(c.rgb);
    trace(p.pts, 0);
    if (ink === "horde" && family !== "fodder" && (p.tag === "eye" || p.tag === "red")) {
      // A pixel of glow round each eye, no wider.
      g.globalAlpha = 0.45;
      g.strokeStyle = glow;
      g.lineWidth = 2;
      g.stroke();
      g.globalAlpha = c.alpha;
    }
    g.fill();
  }
  g.globalAlpha = 1;
  const out = { canvas, ax, ay };
  monsters.set(key, out);
  return out;
}

/** Spiders in a swarm of the horde, in one bitmap. */
export const SWARM_SPIDERS = [4, 5, 6] as const;

/**
 * A swarm of the horde: four to six spiders from the sheet in one bitmap, so a swarm is one
 * drawing (#897). `variant` picks the swarm's layout and which spiders step on which foot; the
 * spiders all face the same way and walk on `step` (0 or 1) or stand. The ground anchor is the
 * swarm's middle.
 */
export function bakeSwarm(
  variant: number,
  facing: MFacing,
  step: 0 | 1 | null,
  px: number,
): { canvas: HTMLCanvasElement; ax: number; ay: number } {
  const key = `swarm/${variant}/${facing}/${step}/${px}`;
  const hit = monsters.get(key);
  if (hit) return hit;
  const n = SWARM_SPIDERS[variant % SWARM_SPIDERS.length] as number;
  // Spiders round the middle, spaced about a spider apart, a little spread across the frame.
  const spots: { x: number; y: number; foot: 0 | 1 }[] = [];
  const unit = px * 0.42;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + variant * 1.3 + (i % 2) * 0.4;
    const r = i === 0 ? 0 : unit * (0.7 + ((i * 7 + variant * 3) % 5) * 0.12);
    spots.push({
      x: Math.cos(a) * r * 1.35,
      y: Math.sin(a) * r * 0.6,
      foot: ((i + variant) % 2) as 0 | 1,
    });
  }
  spots.sort((a, b) => a.y - b.y);
  const frames = spots.map((s) => {
    const pose = (step === null ? "stand" : `walk${(step + s.foot) % 2}`) as MPose;
    return { s, b: bakeMonster("fodder", pose, facing, px, "horde") };
  });
  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (const { s, b } of frames) {
    x0 = Math.min(x0, s.x - b.ax);
    y0 = Math.min(y0, s.y - b.ay);
    x1 = Math.max(x1, s.x - b.ax + b.canvas.width);
    y1 = Math.max(y1, s.y - b.ay + b.canvas.height);
  }
  const ax = Math.ceil(-x0);
  const ay = Math.ceil(-y0);
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(x1 - x0) + 1;
  canvas.height = Math.ceil(y1 - y0) + 1;
  const g = context2d(canvas);
  for (const { s, b } of frames)
    g.drawImage(b.canvas, Math.round(ax + s.x - b.ax), Math.round(ay + s.y - b.ay));
  const out = { canvas, ax, ay };
  monsters.set(key, out);
  return out;
}
