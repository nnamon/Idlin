// The live landing's day palette and its light (docs/art.md, sections 3 and
// 4, from mockup a on #834; the values are the art brief's on #839). A
// material is three flat tones: shade, base and lit. One key light comes from
// the west, a little south, and everything that stands casts one hard shadow
// east along the ground, as long as the thing is tall. The citizens' dyes and
// iron are in citizen/look.ts, which the citizen sheet shares.

import type { Tones } from "../citizen/look.ts";
import { DEPTH, SHEAR } from "./project.ts";

/** The first biome's ground. */
export const MEADOW = {
  open: "#93bf55",
  pockets: ["#9cc65c", "#89b64e"],
  outside: "#77a646",
  deep: "#68a344",
  path: "#ead39a",
  shore: "#f0dca2",
  water: "#2f8fd2",
  waterEdge: "#c6ecf7",
  wood: "#4e8d3e",
  darkWood: "#3d7836",
  ridgeTop: "#cbbba2",
  ridgeFall: "#8a88a2",
  den: "#9a6c48",
} as const;

/** Standing things. */
export const LEAF: Tones = ["#2f7a34", "#4ea544", "#8fd46a"];
export const PINE: Tones = ["#1f5f3c", "#2f8a52", "#5cbf78"];
export const ROCK: Tones = ["#7e7a86", "#aaa6b0", "#dcd8de"];

/** A monster's family, as the hides are keyed: spiders, hounds, brutes and elites. */
type HideFamily = "fodder" | "hunter" | "brute" | "elite";
/** Five tones of a hide, from its darkest to its top. */
export type Hide = readonly [string, string, string, string, string];

/**
 * A monster's hide on the live landing, by family, from its darkest tone to its top (#897): the
 * spiders umber, the hounds slate and the brutes and elites oxblood. A pack at rest or in a fight
 * is drawn in these, a few steps lighter than the horde's, so its parts read up close.
 */
export const HIDES: Readonly<Record<HideFamily, Hide>> = {
  fodder: ["#1e1614", "#33241e", "#4a362c", "#5c4535", "#6e5444"],
  hunter: ["#141820", "#262e3c", "#3a4556", "#475670", "#566a90"],
  brute: ["#1e1216", "#3a1e25", "#552c36", "#74404c", "#9a5c68"],
  elite: ["#1e1216", "#3a1e25", "#552c36", "#74404c", "#9a5c68"],
};
/**
 * The horde's hides (#897): near-black, the family told by a tint. The base (the third tone) is
 * spiders `#281c18`, hounds `#191f2a` and brutes `#2e1a1f`, over a shade of HORDE_SHADE. The
 * spiders' umber and the hounds' slate are a step darker than the brief's `#2a1e1a` and
 * `#1f2632`, so a body on the fen's or the pinewood's dusk woods is still 2.5 times darker than
 * the ground.
 */
export const HORDE_HIDES: Readonly<Record<HideFamily, Hide>> = {
  fodder: ["#141218", "#1d1513", "#281c18", "#382820", "#483428"],
  hunter: ["#141218", "#161b25", "#191f2a", "#242e3c", "#323d4e"],
  brute: ["#141218", "#231419", "#2e1a1f", "#3e242b", "#4e2e37"],
  elite: ["#141218", "#231419", "#2e1a1f", "#3e242b", "#4e2e37"],
};
export const HORDE_SHADE = "#141218";
/** The horde's outline, and the outline of a pack at rest. */
export const HORDE_OUTLINE = "#0e0c12";
/** The warm rim along a horde body's west side, toward the key light, 2 px wide. */
export const HORDE_RIM = "#a8723f";
/** A horde body's eyes: the pale of the sheet's eye goes to the light tone, its red to the deep. */
export const HORDE_EYES = ["#ff8a3a", "#ff6a2a"] as const;
/** The black as a flat fill, where the landing sheet lays it over the ground (`black.ts`). */
export const BLACK = "#1c1626";

/**
 * The land the horde holds, on the live landing (#897): the same ground at dusk, cooled,
 * desaturated and darkened, with nothing laid over it. Each channel of the ground's colour goes
 * to a mix of all three plus a constant, `out = M · rgb + k`, fitted by least squares to the
 * brief's targets: the meadow's open ground `#93bf55` comes out `#53604b`, its woods `#4e8d3e`
 * `#35463b`, water `#2f8fd2` `#284566`, paths `#ead39a` `#656356` and the ridge's top
 * `#cbbba2` `#565652`. Rows are r, g, b; columns r, g, b, then the constant on 0 to 1.
 */
export const DUSK: readonly (readonly [number, number, number, number])[] = [
  [0.168, 0.401, -0.058, -0.053],
  [-0.088, 0.658, -0.039, -0.052],
  [-0.173, 0.442, 0.244, -0.018],
];

/** The matrix a share `s` of the way from the day's colours to DUSK. */
export function duskBy(s: number): (readonly [number, number, number, number])[] {
  return DUSK.map((row, i) =>
    row.map((v, j) => (j === i ? 1 : 0) * (1 - s) + v * s),
  ) as unknown as (readonly [number, number, number, number])[];
}

/** A colour put through a dusk matrix. */
export function dusked(hex: string, m: readonly (readonly number[])[] = DUSK): string {
  const c = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
  return `#${m
    .map((row) => {
      const v =
        (row[0] as number) * (c[0] as number) +
        (row[1] as number) * (c[1] as number) +
        (row[2] as number) * (c[2] as number) +
        (row[3] as number);
      return Math.max(0, Math.min(255, Math.round(v * 255)))
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;
}

/**
 * The city (art.md, section 7, from mockup a): iron plate, brass, planks, the rooms' wood, the
 * strake and smoke; the engine house's dark iron and the pistons' steel; the houses' walls in
 * cream, brick and timber, their roofs in red, teal and gold only, and their windows, dark by
 * day; the forge's and furnace's coals, and the vault's gold. The city's ink is LINE.
 */
export const CITY = {
  iron: ["#24485a", "#356f86", "#5aa0b8"] as Tones,
  belly: ["#16242c", "#22394a", "#335166"] as Tones,
  brass: ["#9a6a1c", "#e0a53a", "#ffd677"] as Tones,
  planks: ["#8c5f34", "#b9824a", "#dcaa6c"] as Tones,
  roomWood: ["#5a3a26", "#8a5a38", "#c98d58"] as Tones,
  strake: "#c4532f",
  smoke: ["#a9a7b8", "#e6e3dc", "#ffffff"] as Tones,
  red: ["#8f2d22", "#cf4b34", "#f0775a"] as Tones,
  darkIron: ["#22282e", "#3a434c", "#5f6a74"] as Tones,
  steel: ["#7f8a90", "#c3ccd0", "#eef2f3"] as Tones,
  walls: [
    ["#c9b18c", "#f1dfba", "#fff3d8"],
    ["#9a4a30", "#c96a45", "#e89067"],
    ["#7a5634", "#a8784a", "#cf9d68"],
  ] as readonly Tones[],
  roofs: [
    ["#8f2d22", "#cf4b34", "#f0775a"],
    ["#1f6f6a", "#35a597", "#6fd2c2"],
    ["#a8721a", "#e3a631", "#ffd26a"],
  ] as readonly Tones[],
  window: "#253645",
  coals: ["#a8401a", "#e8762a", "#ffc864"] as Tones,
  gold: ["#b07a12", "#f2c037", "#fff2a0"] as Tones,
  dust: ["#c9a96a", "#e6cf9c", "#f7ecd2"] as Tones,
  line: "#1d2328",
} as const;

/** Every cast shadow: one flat, hard-edged shape in this colour at this strength. */
export const SHADOW = "#1f2a4a";
export const SHADOW_ALPHA = 0.3;

/**
 * Where the light puts a shadow: a point `z` tiles up casts onto the ground `z` tiles east and
 * NORTHWARD times `z` tiles north of its foot, so a shadow is as long as the thing is tall and
 * leans a little north, away from a key light in the west a little south.
 */
export const NORTHWARD = 0.25;

/** The ground under a point (x east, y south, z up, all in tiles) along the light. */
export const castOf = (x: number, y: number, z: number): [number, number] => [
  x + z,
  y - NORTHWARD * z,
];

/**
 * The same in screen pixels for a figure drawn standing up: a pixel `h` above the ground anchor
 * casts onto the ground CAST_X * h right and CAST_Y * h down (CAST_Y is negative: up the screen).
 */
export const CAST_X = 1 + NORTHWARD * SHEAR;
export const CAST_Y = -NORTHWARD * DEPTH;

/**
 * The four screen corners (top left, top right, bottom right, bottom left of the bitmap) that put
 * a bitmap `w` by `h`, whose ground anchor is (ax, ay) in it, down as the shadow it casts with
 * the anchor at (sx, sy). A pixel's height above the anchor is how far east along the light it
 * falls, and its place across the bitmap is taken as the body's depth across the light, north
 * and south on the ground. So a figure's shadow is as wide as the figure, as long as it is
 * tall, and the figure stands on the near end of it. A flat card cast from the west would lie
 * as a sliver one pixel high.
 */
export function castQuad(
  w: number,
  h: number,
  ax: number,
  ay: number,
  sx: number,
  sy: number,
): number[] {
  // Bitmap (x, y) to screen: u = x - ax goes north on the ground, t = ay - y east along the light.
  const at = (x: number, y: number): [number, number] => {
    const u = x - ax;
    const t = ay - y;
    return [sx + SHEAR * u + CAST_X * t, sy - DEPTH * u + CAST_Y * t];
  };
  return [...at(0, 0), ...at(w, 0), ...at(w, h), ...at(0, h)];
}

/**
 * How far apart two colours are: CIE76 delta E, the plain distance in CIE Lab under D65. The day
 * palette keeps the base tones of the six dyes, the monsters' hide and the meadow at least
 * DYE_APART from each other, so a citizen reads against the ground and against a monster.
 */
export function apart(a: string, b: string): number {
  const p = lab(a);
  const q = lab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}
export const DYE_APART = 30;

function lab(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const f = (t: number): number => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  const fx = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const fy = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const fz = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
