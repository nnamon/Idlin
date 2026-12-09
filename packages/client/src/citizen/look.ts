// What a citizen wears in direction C (#751): one of four helms, one of four
// cuts of one dyed cloth and one of six dyes, picked from the username alone,
// and the colours everyone shares. A material is three values: shade, base,
// light.

export type Tones = readonly [shade: string, base: string, light: string];

export const HELMS = ["dome", "comb", "kettle", "coif"] as const;
export const CUTS = ["cape", "cowl", "tabard", "wrap"] as const;
export const DYES = ["amber", "bone", "mustard", "moss", "blue", "plum"] as const;

export type Helm = (typeof HELMS)[number];
export type Cut = (typeof CUTS)[number];
export type Dye = (typeof DYES)[number];

export interface Look {
  readonly helm: Helm;
  readonly cut: Cut;
  readonly dye: Dye;
}

export const DYE_TONES: Readonly<Record<Dye, Tones>> = {
  amber: ["#845737", "#af7948", "#d6a168"],
  bone: ["#8f8263", "#bbad89", "#d9cca6"],
  mustard: ["#8c7430", "#bf9f40", "#dcc06e"],
  moss: ["#4e5a2f", "#6f7e44", "#96a565"],
  blue: ["#436480", "#608ba9", "#8fb2c9"],
  plum: ["#5e3855", "#865079", "#ad7aa1"],
};

/** The shared colours: blue-grey iron, grey-olive cloth, browns, pale gauntlets and the ink. */
export const INK = "#243034";
export const IRON: Tones = ["#283c41", "#415758", "#708480"];
/** Lit plate edges, for the flecks at full size. */
export const IRON_EDGE = "#adbaaa";
export const CLOTH: Tones = ["#323a33", "#4b554a", "#6c7563"];
export const SLEEVE: Tones = ["#2f3733", "#454f48", "#636d61"];
export const LEATHER: Tones = ["#3a2c24", "#5a4434", "#7c624a"];
export const BELT: Tones = ["#5e4430", "#8a6543", "#a9845d"];
export const CUFF: Tones = ["#46362a", "#68513d", "#866a50"];
export const CANVAS: Tones = ["#5f6152", "#83846f", "#a7a68d"];
/**
 * Canvas on the head away from the face: the coif's hood behind and the kettle's neck cloth.
 * No tone is lighter than the iron's base, so the back of a head never reads as a face.
 */
export const CANVAS_BACK: Tones = ["#2f3129", "#3d3f34", "#4d4e41"];
export const GAUNTLET: Tones = ["#9a937a", "#c6bd9f", "#ddd4b6"];
export const GRIP: Tones = ["#2a2420", "#4a3a2e", "#6a5440"];
export const BRASS: Tones = ["#6e5a3a", "#9c8256", "#c2a878"];
export const BLADE: Tones = ["#6f7f7c", "#9faea7", "#f3e5bc"];
/** The helm's opening: a dark slot with one warm plane inside. */
export const SLOT = "#16262b";
export const SLOT_WARM = "#e0c8a1";
export const SHADOW = "#5a4a3e";

/**
 * The hash's salt. Chosen by search so the fifteen names of content/chat/crowd-15.txt get
 * fifteen different sets, no helm or cut on more than four, no dye on more than three, and
 * only three pairs that differ in just one of the three choices (the best of the first two
 * million salts).
 */
export const LOOK_SALT = 222966;

/** A 32-bit hash of the lower-cased name: FNV-1a, then a final mix. */
export function nameHash(name: string, salt = LOOK_SALT): number {
  let h = (0x811c9dc5 ^ salt) >>> 0;
  for (const ch of name.toLowerCase()) {
    h ^= ch.codePointAt(0) as number;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/** A citizen's look, from their username alone. */
export function lookOf(name: string, salt = LOOK_SALT): Look {
  const h = nameHash(name, salt);
  return {
    helm: HELMS[h % 4] as Helm,
    cut: CUTS[(h >>> 8) % 4] as Cut,
    dye: DYES[(h >>> 16) % 6] as Dye,
  };
}
