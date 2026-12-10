// The land under the walking city in transit (docs/art.md, sections 3, 8
// and 12): a field over the plane in the landing's ground palette, meadow
// with deep grass, woods, water with a shore, rock, and sand paths, drawn in
// plan and moving west as the city walks east.
//
// The field is a function of where a tile is on the land, so any piece of it
// is the same however it is cut up. It is baked at the transit camera's scale
// in columns 16 tiles wide in screen space (sheared, so each is an upright
// rectangle on screen), each baked once just before it comes into the frame
// and let go once it has left. Two columns agree along their seam, so no join
// shows. Trees and rocks stand on the land as sprites, at the figures' scale.
//
// Land coordinates are tiles with the hull's north-west corner at (0, 0) when
// the land has not moved; at a shift of `s` tiles a land point (x, y) is drawn
// at (x - s, y) against the hull.

import type { Biome } from "@idlin/sim";
import { context2d } from "./draw.ts";
import {
  curves,
  noise,
  RIDGE,
  type Ring,
  type Standing,
  TRAIL_WIDE,
  tileHash,
  WASHES,
  type Wash,
  WOOD_SHADOW,
  warpOf,
} from "./ground.ts";
import { castOf, SHADOW, SHADOW_ALPHA } from "./palette.ts";
import { DEPTH, SHEAR, toScreen, type View } from "./project.ts";

/** A column's width, in tiles across the screen. */
export const COLUMN = 16;
/** The rows of land a column covers, north and south of the hull's north edge. */
export const NORTH = -44;
export const SOUTH = 44;
/** Tiles past a column's edges its field is worked out over, so its curves close outside it. */
const MARGIN = 5;
/** Samples a tile the masses' edges are traced at. */
const FINE = 3;
/**
 * The rows the city's feet stand in, and south of them the rows a raid's rig runs on (rig.ts:
 * its wheels reach row 18.9), kept open: meadow and deep grass, which paths may cross, so no
 * pad comes down in a lake, a wood or on rock and no wagon drives through one.
 */
const FEET: readonly [number, number] = [-7, 19];

type Terrain = "grass" | "deep_grass" | "tree" | "dark_tree" | "water" | "shore" | "rock";

/** The field of one land: what each tile is, and the sand paths over it. */
export class Field {
  private readonly woods: (x: number, y: number) => number;
  private readonly pines: (x: number, y: number) => number;
  private readonly lakes: (x: number, y: number) => number;
  private readonly deep: (x: number, y: number) => number;
  private readonly rocks: (x: number, y: number) => number;
  private readonly wander: (x: number, y: number) => number;
  readonly seed: number;

  constructor(seed: number) {
    this.seed = seed;
    this.woods = noise(seed ^ 0x7a01, 12);
    this.pines = noise(seed ^ 0x7a02, 23);
    this.lakes = noise(seed ^ 0x7a03, 15);
    this.deep = noise(seed ^ 0x7a04, 7);
    this.rocks = noise(seed ^ 0x7a05, 9);
    this.wander = noise(seed ^ 0x7a06, 31);
  }

  /** The terrain of land tile (x, y), shores aside (`terrainAt` adds them). */
  private massAt(x: number, y: number): Terrain {
    const cx = x + 0.5;
    const cy = y + 0.5;
    // Masses thin toward the feet's rows and are full a few tiles out from them.
    const out = Math.max(FEET[0] - y, y - FEET[1], 0);
    const open = out <= 0 ? 0 : Math.min(1, out / 4);
    if (open > 0) {
      if (this.lakes(cx, cy) > 0.8 - 0.06 * open) return "water";
      if (this.rocks(cx, cy) > 0.83 - 0.04 * open) return "rock";
      if (this.woods(cx, cy) > 0.66 - 0.08 * open)
        return this.pines(cx, cy) > 0.5 ? "dark_tree" : "tree";
    }
    return this.deep(cx, cy) > 0.64 ? "deep_grass" : "grass";
  }

  /** The terrain of land tile (x, y): a tile beside water that isn't water is shore. */
  terrainAt(x: number, y: number): Terrain {
    const t = this.massAt(x, y);
    if (t === "water" || t === "rock") return t;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const)
      if (this.massAt(x + dx, y + dy) === "water") return "shore";
    return t;
  }

  /**
   * The sand paths crossing land x0 to x1, as lines of land points: one long path north of the
   * city and one south, wandering, and a path across under the city every 40 to 60 tiles.
   */
  paths(x0: number, x1: number): [number, number][][] {
    const out: [number, number][][] = [];
    const along = (base: number, k: number): [number, number][] => {
      const line: [number, number][] = [];
      for (let x = Math.floor(x0) - 2; x <= Math.ceil(x1) + 2; x += 0.5)
        line.push([
          x,
          base + 3 * Math.sin(x / 13 + k) + 1.4 * Math.sin(x / 5.3 + 2 * k) + 4 * this.wander(x, k),
        ]);
      return line;
    };
    out.push(along(-14, 1), along(21, 4));
    // The crossings: one in each stretch of 50 tiles, placed in it by the stretch's hash.
    for (let j = Math.floor((x0 - 20) / 50); j <= Math.ceil((x1 + 20) / 50); j++) {
      const cx = j * 50 + 10 + tileHash(j, 3, this.seed) * 30;
      const lean = (tileHash(j, 5, this.seed) - 0.5) * 0.5;
      const line: [number, number][] = [];
      for (let y = NORTH - 2; y <= SOUTH + 2; y += 0.5)
        line.push([cx + y * lean + 2 * Math.sin(y / 6 + j), y]);
      out.push(line);
    }
    return out;
  }

  /** Trees and rocks standing on land tile (x, y), at most one a tile. */
  standingAt(x: number, y: number): Standing | null {
    const t = this.terrainAt(x, y);
    const h = tileHash(x, y, this.seed ^ 0x51);
    const at = (kind: Standing["kind"]): Standing => ({
      kind,
      build: Math.floor(tileHash(x, y, this.seed ^ 0x52) * 5),
      x: x + 0.25 + tileHash(x, y, this.seed ^ 0x53) * 0.5,
      y: y + 0.3 + tileHash(x, y, this.seed ^ 0x54) * 0.5,
    });
    if (t === "tree" || t === "dark_tree") return h < 0.07 ? at(t) : null;
    if (t === "rock") return h < 0.05 ? at("rock") : null;
    if (y + 0.5 >= FEET[0] - 1 && y + 0.5 <= FEET[1] + 1) return null;
    if (t === "grass" && h < 0.004) return at("tree");
    if (h < 0.006) return at("rock");
    return null;
  }
}

/** One baked column: its bitmap and what stands on it. */
interface Column {
  readonly canvas: HTMLCanvasElement;
  readonly standing: readonly Standing[];
}

/** The column land point (x, y) falls in. */
export const columnOf = (x: number, y: number): number => Math.floor((x - SHEAR * y) / COLUMN);

/**
 * The land as it is baked and drawn: its field, its biome's washes, and its columns at `tile`
 * pixels a tile, made as they are asked for.
 */
export class TransitLand {
  readonly field: Field;
  readonly wash: Wash;
  readonly tile: number;
  private readonly warp: (x: number, y: number) => readonly [number, number];
  private readonly columns = new Map<number, Column>();

  constructor(seed: number, biome: Biome, tile: number) {
    this.field = new Field(seed);
    this.wash = WASHES[biome];
    this.tile = tile;
    this.warp = warpOf(seed);
  }

  /** The columns in frame at view `v` with the land shifted `shift` tiles, west to east. */
  inFrame(v: View, shift: number, width: number): number[] {
    const u0 = (0 - v.ox) / v.tile + shift;
    const u1 = (width - v.ox) / v.tile + shift;
    const out: number[] = [];
    for (let k = Math.floor(u0 / COLUMN); k <= Math.floor(u1 / COLUMN); k++) out.push(k);
    return out;
  }

  /** Whether column `k` is baked. */
  has(k: number): boolean {
    return this.columns.has(k);
  }

  /** Column `k`, baked now if it isn't yet. */
  column(k: number): Column {
    const had = this.columns.get(k);
    if (had) return had;
    const made = this.bake(k);
    this.columns.set(k, made);
    return made;
  }

  /** Lets go of the columns not in `keep`, and returns their bitmaps for the painter to forget. */
  forget(keep: ReadonlySet<number>): HTMLCanvasElement[] {
    const out: HTMLCanvasElement[] = [];
    for (const [k, c] of this.columns)
      if (!keep.has(k)) {
        out.push(c.canvas);
        this.columns.delete(k);
      }
    return out;
  }

  /** Every bitmap held, for the painter to forget when the land goes. */
  bitmaps(): HTMLCanvasElement[] {
    return [...this.columns.values()].map((c) => c.canvas);
  }

  /** Where column `k`'s bitmap has its top left on screen, and its scale, at `v` and `shift`. */
  placeOf(k: number, v: View, shift: number): [number, number, number] {
    return [
      v.ox + (k * COLUMN - shift) * v.tile,
      v.oy + DEPTH * NORTH * v.tile,
      v.tile / this.tile,
    ];
  }

  /** Bakes column `k`: the open plane, deep grass, paths, shore and water, woods and rock. */
  private bake(k: number): Column {
    const T = this.tile;
    const wash = this.wash;
    const field = this.field;
    const width = Math.ceil(COLUMN * T);
    const height = Math.ceil(DEPTH * (SOUTH - NORTH) * T);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const g = context2d(canvas);
    // Land (x, y) on this bitmap.
    const u0 = k * COLUMN;
    const v: View = { tile: T, ox: -u0 * T, oy: -DEPTH * NORTH * T };
    // The tiles under it, with a margin: x from the column's west edge at its south row to its
    // east edge at its north row.
    const gx0 = Math.floor(u0 + SHEAR * NORTH) - MARGIN;
    const gx1 = Math.ceil(u0 + COLUMN + SHEAR * SOUTH) + MARGIN;
    const gy0 = NORTH - MARGIN;
    const gy1 = SOUTH + MARGIN;
    const gw = gx1 - gx0;
    const gh = gy1 - gy0;
    const at: Terrain[] = new Array(gw * gh);
    for (let j = 0; j < gh; j++)
      for (let i = 0; i < gw; i++) at[j * gw + i] = field.terrainAt(gx0 + i, gy0 + j);
    const warp = (x: number, y: number): readonly [number, number] => this.warp(x + gx0, y + gy0);
    const ringsOf = (names: readonly Terrain[]): Ring[] => {
      const mask = new Uint8Array(gw * gh);
      for (let i = 0; i < mask.length; i++) mask[i] = names.includes(at[i] as Terrain) ? 1 : 0;
      return curves(mask, gw, gh, FINE, warp);
    };
    const path = (rings: readonly Ring[], dx = 0, dy = 0, lift = 0): Path2D => {
      const p = new Path2D();
      for (const ring of rings) {
        ring.forEach(([rx, ry], i) => {
          const [sx, sy] = toScreen(v, rx + gx0 + dx, ry + gy0 + dy, lift);
          if (i === 0) p.moveTo(sx, sy);
          else p.lineTo(sx, sy);
        });
        p.closePath();
      }
      return p;
    };
    const fill = (rings: readonly Ring[], colour: string, lift = 0): void => {
      if (rings.length === 0) return;
      g.fillStyle = colour;
      g.fill(path(rings, 0, 0, lift), "evenodd");
    };
    g.fillStyle = wash.open;
    g.fillRect(0, 0, width, height);
    fill(ringsOf(["deep_grass"]), wash.deep);
    // The paths, in plan through the projection's affine, so one is as wide going north as east.
    g.save();
    g.setTransform(T, 0, -SHEAR * T, DEPTH * T, v.ox, v.oy);
    g.strokeStyle = wash.path;
    g.lineWidth = TRAIL_WIDE;
    g.lineCap = "round";
    g.lineJoin = "round";
    for (const line of field.paths(gx0, gx1)) {
      g.beginPath();
      line.forEach(([x, y], i) => {
        const [dx, dy] = this.warp(x, y);
        if (i === 0) g.moveTo(x + dx, y + dy);
        else g.lineTo(x + dx, y + dy);
      });
      g.stroke();
    }
    g.restore();
    fill(ringsOf(["shore", "water"]), wash.shore);
    const water = ringsOf(["water"]);
    fill(water, wash.water);
    if (water.length > 0) {
      g.strokeStyle = wash.waterEdge;
      g.lineWidth = Math.max(1, T * 0.08);
      g.stroke(path(water));
    }
    const woods = ringsOf(["tree", "dark_tree"]);
    const rock = ringsOf(["rock"]);
    // Each wood casts one shadow for its mass, and each rock one for its raised top, east along
    // the ground, laid once at the shadow's strength.
    if (woods.length > 0 || rock.length > 0) {
      const layer = document.createElement("canvas");
      layer.width = width;
      layer.height = height;
      const l = context2d(layer);
      l.fillStyle = SHADOW;
      for (const [rings, tall] of [
        [woods, WOOD_SHADOW],
        [rock, RIDGE],
      ] as const) {
        if (rings.length === 0) continue;
        const [dx, dy] = castOf(0, 0, tall);
        l.fill(path(rings, dx, dy), "evenodd");
      }
      g.save();
      g.globalAlpha = SHADOW_ALPHA;
      g.drawImage(layer, 0, 0);
      g.restore();
    }
    fill(ringsOf(["tree"]), wash.wood);
    fill(ringsOf(["dark_tree"]), wash.darkWood);
    fill(rock, wash.ridgeFall);
    fill(rock, wash.ridgeTop, RIDGE);
    if (rock.length > 0) {
      g.strokeStyle = wash.ridgeEdge;
      g.lineWidth = Math.max(1, T * 0.06);
      g.stroke(path(rock, 0, 0, RIDGE));
    }
    // What stands on the tiles whose middles fall in this column, so each stands in one column.
    const standing: Standing[] = [];
    for (let y = NORTH; y < SOUTH; y++)
      for (let x = gx0; x < gx1; x++) {
        if (columnOf(x + 0.5, y + 0.5) !== k) continue;
        const s = field.standingAt(x, y);
        if (!s) continue;
        const [dx, dy] = this.warp(s.x, s.y);
        standing.push({ ...s, x: s.x + dx, y: s.y + dy });
      }
    standing.sort((a, b) => a.y - b.y || a.x - b.x);
    return { canvas, standing };
  }
}
