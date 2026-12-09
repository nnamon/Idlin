// The live landing's bitmaps in the batcher's pages: citizens' frames, keyed
// on the look and never on who wears it, in a group with a cap; monsters,
// places, markers and the odd effect in a group without one (there are only so
// many); and lettering in a capped group of its own. A citizen frame is baked
// the first time it's asked for, within a time budget a frame; past the
// budget the caller is told to make do with one already baked, so a crowd
// arriving at once doesn't stall a frame. Frames of looks nobody on the
// landing wears are forgotten, and their pages are the first reused.

import { paint } from "../citizen/atlas.ts";
import type { Load } from "../citizen/figure.ts";
import type { Look } from "../citizen/look.ts";
import type { Facing, Pose } from "../citizen/pose.ts";
import type { Family, Facing as MFacing, Pose as MPose } from "../lookdev/c-monster.ts";
import { Group, type Page, type Region } from "./batch.ts";
import { bakeDrawing, type Drawing, type Works } from "./draw.ts";
import { bakeMonster, type Ink } from "./page.ts";

/** A bitmap in a page with its ground anchor and the anchors a citizen frame has. */
export interface Sprite {
  readonly r: Region;
  /** The page's generation when it went in: a page reused since makes it stale. */
  readonly gen: number;
  readonly ax: number;
  readonly ay: number;
  readonly tip: readonly [number, number] | null;
  readonly hand: readonly [number, number] | null;
  readonly work: readonly [number, number] | null;
  readonly works: Works | null;
}

/** Pages a citizen group may hold, and a lettering group. */
export const CITIZEN_PAGES = 4;
export const TEXT_PAGES = 2;
/** Milliseconds a frame may spend baking citizen frames before it makes do. */
export const BAKE_MS = 3;

export const lookKey = (l: Look): string => `${l.helm}/${l.cut}/${l.dye}`;

/**
 * A citizen frame's key. Only a `carry-` frame draws the bundle, so the load is part of the key
 * for those alone: a bare pose is the same bitmap at every load.
 */
export const citizenKey = (
  look: Look,
  pose: Pose,
  facing: Facing,
  px: number,
  load: Load,
): string => `c/${lookKey(look)}/${pose}/${facing}/${px}/${pose.startsWith("carry-") ? load : 0}`;

export class Frames {
  readonly citizens: Group;
  /**
   * The bare standing frames, which stand in for any frame not baked yet. They have a group of
   * their own with no cap, so reusing a page of the others never takes them: at most 96 looks
   * in eight facings, which is under one page.
   */
  readonly stands: Group;
  readonly things: Group;
  readonly text: Group;
  private readonly map = new Map<string, Sprite>();
  /** The frame counter pages are stamped with when drawn. */
  frame = 0;
  /** Until when, on performance.now(), this frame may bake. */
  deadline = Number.POSITIVE_INFINITY;
  /** Baking done so far: citizen frames and the time they took. */
  baked = 0;
  bakeMs = 0;

  constructor(pageSize: number) {
    this.citizens = new Group(pageSize, CITIZEN_PAGES);
    this.stands = new Group(pageSize);
    this.things = new Group(pageSize);
    this.text = new Group(Math.min(pageSize, 2048), TEXT_PAGES);
    const drop = (page: Page): void => {
      for (const [k, s] of this.map) if (s.r.page === page) this.map.delete(k);
    };
    this.citizens.onDrop = drop;
    this.text.onDrop = drop;
  }

  private live(key: string): Sprite | null {
    const s = this.map.get(key);
    if (!s) return null;
    if (s.r.page.generation !== s.gen) {
      this.map.delete(key);
      return null;
    }
    s.r.page.used = this.frame;
    return s;
  }

  private put(
    key: string,
    group: Group,
    img: HTMLCanvasElement,
    a: Omit<Sprite, "r" | "gen">,
  ): Sprite {
    const r = group.add(img, this.frame);
    const s: Sprite = { r, gen: r.page.generation, ...a };
    this.map.set(key, s);
    return s;
  }

  /** A citizen frame if it is baked already, without baking it. */
  peek(look: Look, pose: Pose, facing: Facing, px: number, load: Load): Sprite | null {
    return this.live(citizenKey(look, pose, facing, px, load));
  }

  /**
   * A citizen frame, baked if the budget allows or `force` is set; null if it isn't baked and
   * the frame's budget has run out.
   */
  citizen(
    look: Look,
    pose: Pose,
    facing: Facing,
    px: number,
    load: Load,
    force = false,
  ): Sprite | null {
    const key = citizenKey(look, pose, facing, px, load);
    const hit = this.live(key);
    if (hit) return hit;
    if (!force && performance.now() > this.deadline) return null;
    const start = performance.now();
    // Without the sheet's shadow under the feet: the landing casts one from the bitmap.
    const b = paint(look, pose, facing, px, load, false);
    this.bakeMs += performance.now() - start;
    this.baked++;
    return this.put(key, pose === "stand" ? this.stands : this.citizens, b.canvas, {
      ax: b.ax,
      ay: b.ay,
      tip: b.tip,
      hand: b.hand,
      work: b.work,
      works: null,
    });
  }

  /** A monster frame for a citizen `px` tall, in an ink and one of its family's builds. */
  monster(
    family: Family,
    pose: MPose,
    facing: MFacing,
    px: number,
    ink: Ink = "awake",
    build = 0,
  ): Sprite {
    const key = `m/${family}/${pose}/${facing}/${px}/${ink}/${build}`;
    const hit = this.live(key);
    if (hit) return hit;
    const b = bakeMonster(family, pose, facing, px, ink, build);
    return this.put(key, this.things, b.canvas, {
      ax: b.ax,
      ay: b.ay,
      tip: null,
      hand: null,
      work: null,
      works: null,
    });
  }

  /** A set piece, by its drawing's key. */
  drawing(d: Drawing): Sprite {
    const key = `d/${d.key}`;
    const hit = this.live(key);
    if (hit) return hit;
    const b = bakeDrawing(d);
    return this.put(key, this.things, b.canvas, {
      ax: b.ax,
      ay: b.ay,
      tip: null,
      hand: null,
      work: null,
      works: b.works,
    });
  }

  /** A bitmap painted on demand under `key` (lettering, effects), anchored at (ax, ay). */
  painted(
    key: string,
    lettering: boolean,
    make: () => { canvas: HTMLCanvasElement; ax: number; ay: number },
  ): Sprite {
    const k = `p/${key}`;
    const hit = this.live(k);
    if (hit) return hit;
    const b = make();
    return this.put(k, lettering ? this.text : this.things, b.canvas, {
      ax: b.ax,
      ay: b.ay,
      tip: null,
      hand: null,
      work: null,
      works: null,
    });
  }

  /** Forgets the citizen frames of every look not in `worn`. */
  forgetLooks(worn: ReadonlySet<string>): void {
    for (const key of this.map.keys()) {
      if (!key.startsWith("c/")) continue;
      const look = key.split("/").slice(1, 4).join("/");
      if (!worn.has(look)) this.map.delete(key);
    }
  }

  /** How many citizen frames are held, and the pages each group uses. */
  stats(): { frames: number; citizenPages: number; thingPages: number; textPages: number } {
    let frames = 0;
    for (const key of this.map.keys()) if (key.startsWith("c/")) frames++;
    return {
      frames,
      citizenPages: this.citizens.pages.length + this.stands.pages.length,
      thingPages: this.things.pages.length,
      textPages: this.text.pages.length,
    };
  }
}
