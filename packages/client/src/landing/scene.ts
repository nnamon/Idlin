// A stretch of a real landing put together for the sheet: the baked ground,
// the black if it has come, the city, then the places, the horde's bodies and
// any citizens and monsters asked for, sorted by the screen height of their
// ground anchors as the art brief on #753 orders them. Lying and standing
// aside, this is the order the live landing draws in.

import {
  type CitySize,
  createCity,
  type Edge,
  frontOf,
  type Landing,
  type LandingInput,
  landingFor,
} from "@idlin/sim";
import { bake } from "../citizen/atlas.ts";
import { type Gear, type Look, NEWCOMER } from "../citizen/look.ts";
import type { Facing, Pose } from "../citizen/pose.ts";
import type { Family, Facing as MFacing, Pose as MPose } from "../lookdev/c-monster.ts";
import { bodiesAt, heldAt, paintBlack } from "./black.ts";
import { cityParts, citySky, DECK_Z } from "./city.ts";
import { bakeDrawing, context2d } from "./draw.ts";
import { bakeGround, type GroundPlan, PAD, planGround, standOn } from "./ground.ts";
import { bakeMonster } from "./page.ts";
import { placeDrawing } from "./places.ts";
import { toScreen, type View } from "./project.ts";

/** A figure to stand on the landing, in tiles; `z` lifts it onto the deck or the ramp. */
export type Figure =
  | {
      readonly kind: "citizen";
      readonly look: Look;
      /** What the sim dresses it in; the newcomer's kit if left out. */
      readonly gear?: Gear;
      readonly pose: Pose;
      readonly facing: Facing;
      readonly x: number;
      readonly y: number;
      readonly z?: number;
    }
  | {
      readonly kind: "monster";
      readonly family: Family;
      readonly pose: MPose;
      readonly facing: MFacing;
      readonly x: number;
      readonly y: number;
    };

/** The landing the seed-1 world draws for its first cycle. */
export function seedOneInput(): LandingInput {
  const cycle = createCity(1).cycle;
  if (!cycle) throw new Error("the seed-1 world has no cycle");
  return cycle.landing;
}

const plans = new Map<string, { landing: Landing; plan: GroundPlan }>();

/** A landing and its ground plan, kept. */
export function landingOf(
  size: CitySize,
  input: LandingInput,
): { landing: Landing; plan: GroundPlan } {
  const key = `${size}/${input.seed}/${input.size}/${input.biome}/${input.level}`;
  const hit = plans.get(key);
  if (hit) return hit;
  const landing = landingFor(size, input);
  const out = { landing, plan: planGround(landing) };
  plans.set(key, out);
  return out;
}

export interface Shot {
  readonly size: CitySize;
  readonly landing: Landing;
  readonly plan: GroundPlan;
  readonly view: View;
  readonly width: number;
  readonly height: number;
  /** The citizen's height scenery and figures are drawn for. */
  readonly px: number;
  /** The ramp's side, or null while it is up. */
  readonly ramp?: Edge | null;
  /** The cycle's tick, for the black. Left out, no black. */
  readonly tick?: number;
  readonly figures?: readonly Figure[];
  /** Leave the city out. */
  readonly noCity?: boolean;
}

interface Item {
  readonly key: number;
  readonly order: number;
  readonly draw: (g: CanvasRenderingContext2D) => void;
}

/** Puts a stretch of landing together into one bitmap. */
export function shoot(s: Shot): HTMLCanvasElement {
  const { landing, plan, view: v } = s;
  const canvas = bakeGround(landing, plan, {
    view: v,
    width: s.width,
    height: s.height,
    px: s.px,
    bare: true,
  });
  const g = context2d(canvas);
  let held: Uint8Array | null = null;
  if (s.tick !== undefined) {
    held = heldAt(landing, frontOf(landing), plan.grid, s.tick);
    paintBlack(g, v, plan.grid, held);
  }
  const free = (x: number, y: number): boolean => {
    if (!held) return true;
    const gx = Math.floor(x) + PAD;
    const gy = Math.floor(y) + PAD;
    return held[gy * plan.grid.w + gx] !== 1;
  };
  standOn(
    g,
    v,
    { view: v, width: s.width, height: s.height, px: s.px },
    plan.scenery.filter((t) => free(t.x, t.y)),
  );
  const items: Item[] = [];
  const at = (x: number, y: number, z = 0): [number, number] => toScreen(v, x, y, z);
  const put =
    (img: HTMLCanvasElement, ax: number, ay: number, x: number, y: number) =>
    (c: CanvasRenderingContext2D): void => {
      c.drawImage(img, Math.round(x) - ax, Math.round(y) - ay);
    };
  for (const p of plan.places) {
    if (!free(p.x, p.y)) continue;
    const b = bakeDrawing(placeDrawing(p.kind, p.build, s.px));
    const [x, y] = at(p.x, p.y);
    items.push({ key: y, order: 0, draw: put(b.canvas, b.ax, b.ay, x, y) });
  }
  // The city, whole, under everything that stands: no figure is ever behind it.
  if (!s.noCity) {
    const cx = landing.city.x;
    const cy = landing.city.y;
    for (const part of [citySky(s.size, v.tile, 0), ...cityParts(s.size, v.tile, s.ramp ?? null)]) {
      const b = bakeDrawing(part.drawing);
      const [x, y] = at(cx + part.x, cy + part.y);
      put(b.canvas, b.ax, b.ay, x, y)(g);
    }
  }
  if (held && s.tick !== undefined) {
    const spacing = Math.max(1, Math.round((s.px * 1.4) / v.tile));
    for (const body of bodiesAt(landing, plan.grid, held, s.tick, spacing)) {
      const b = bakeMonster(body.family, body.pose, body.facing, s.px);
      const [x, y] = at(body.x, body.y);
      items.push({ key: y, order: 10, draw: put(b.canvas, b.ax, b.ay, x, y) });
    }
  }
  for (const f of s.figures ?? []) {
    if (f.kind === "citizen") {
      const b = bake(f.look, f.gear ?? NEWCOMER, f.pose, f.facing, s.px);
      const z = f.z ?? 0;
      const [x, y] = at(f.x, f.y, z);
      items.push({
        key: standKey(v, landing.city, f.x, f.y, z),
        order: 10,
        draw: put(b.canvas, b.ax, b.ay, x, y),
      });
    } else {
      const b = bakeMonster(f.family, f.pose, f.facing, s.px);
      const [x, y] = at(f.x, f.y);
      items.push({ key: y, order: 10, draw: put(b.canvas, b.ax, b.ay, x, y) });
    }
  }
  items.sort((a, b) => a.key - b.key || a.order - b.order);
  for (const it of items) it.draw(g);
  return canvas;
}

/**
 * The sort key of a citizen standing at (x, y) tiles, raised `z` tiles. On the ground, the ramp
 * included, it is the screen height of their feet. On the deck it is the screen height of the
 * hull's near edge under them, a little later the further south they stand, so everyone aboard
 * sorts with the ground just south of the hull. The city itself is drawn before every figure.
 */
export function standKey(
  v: View,
  city: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
  x: number,
  y: number,
  z: number,
): number {
  const aboard =
    z > 0 && x >= city.x && x <= city.x + city.width && y >= city.y && y <= city.y + city.height;
  if (!aboard) return toScreen(v, x, y)[1];
  return toScreen(v, x, city.y + city.height)[1] + 0.01 + (y - city.y) * 0.001;
}

/** A view that puts tile (x, y) at screen (sx, sy). */
export function viewAt(tile: number, x: number, y: number, sx: number, sy: number): View {
  const [ox, oy] = toScreen({ tile, ox: 0, oy: 0 }, x, y);
  return { tile, ox: sx - ox, oy: sy - oy };
}

export { DECK_Z };
