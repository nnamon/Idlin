// What a citizen is drawn wearing (#853). Two things decide it, and they never
// mix: the chatter's username picks the colours, the hair cut and the crest,
// and the simulation's state picks the gear: the head from Arms, the body from
// the coat it wears and the weapon from its family, base and rarity. A
// material is three tones: shade, base, light.

import { type Actor, armsOf, baseOf, type Family, type Rarity } from "@idlin/sim";

export type Tones = readonly [shade: string, base: string, light: string];

export const DYES = ["amber", "red", "mustard", "green", "blue", "plum"] as const;
export type Dye = (typeof DYES)[number];

/**
 * The six dyes of the day palette (art.md, section 3; the art brief on #839). The first dye of a
 * pair is the surcoat, the cloak and, in a tunic, the sleeves (the art brief on #932).
 */
export const DYE_TONES: Readonly<Record<Dye, Tones>> = {
  amber: ["#a8481a", "#ee7a2c", "#ffb062"],
  red: ["#8e1a26", "#d8323a", "#ff7a72"],
  mustard: ["#a87c0c", "#f2c133", "#ffe27e"],
  green: ["#17704a", "#2fae6e", "#7ae0a6"],
  blue: ["#1d4ea6", "#3a7ee8", "#8cbcff"],
  plum: ["#5e2a86", "#9a4fd0", "#cf9cf5"],
};

/** A dye a step darker: its shade, then halfway to it, then its base. */
export function darker(t: Tones): Tones {
  const mix = (a: string, b: string): string => {
    const p = (s: string, i: number): number => Number.parseInt(s.slice(i, i + 2), 16);
    const hex = (v: number): string => Math.round(v).toString(16).padStart(2, "0");
    return `#${[1, 3, 5].map((i) => hex((p(a, i) * 3 + p(b, i)) / 4)).join("")}`;
  };
  return [mix(t[0], "#000000"), mix(t[0], t[1]), t[1]];
}

/** The eight hair cuts, each its own shape in black on a bare head at 40 px. */
export const HAIRS = [
  "crop",
  "topknot",
  "tail",
  "spikes",
  "bob",
  "mohawk",
  "braids",
  "curls",
] as const;
export type Hair = (typeof HAIRS)[number];

/** Hair colours, none grey: dark brown, black, chestnut, copper and straw. */
export const HAIR_TONES: readonly Tones[] = [
  ["#2c1a12", "#4a2c1c", "#6e4630"],
  ["#14121a", "#26222e", "#423c4c"],
  ["#4e2412", "#7a3a1c", "#a8582e"],
  ["#7a3410", "#b2541c", "#de8040"],
  ["#8a6a2a", "#c49a48", "#e8c878"],
];

/** The four crests on the great helm, by id: a comb, a brush across, a horsehair tail, a plume. */
export const CRESTS = [0, 1, 2, 3] as const;
export type Crest = (typeof CRESTS)[number];

/** What the username decides. */
export interface Look {
  /** The first dye: the surcoat, the cloak and a tunic's sleeves. */
  readonly first: Dye;
  /** The second: the belt, the bandana or crest, the shield's face and the pennon. */
  readonly second: Dye;
  readonly hair: Hair;
  readonly hairTone: number;
  readonly crest: Crest;
}

export const lookKey = (l: Look): string =>
  `${l.first}.${l.second}.${l.hair}.${l.hairTone}.${l.crest}`;

/**
 * The head by Arms: hair and a bandana under 15, a kettle hat from 15, a horned helm from 45, and
 * a closed great helm in plate.
 */
export type HeadStep = 0 | 1 | 2;
/** The body by the coat: none, a jack under item level 20, mail to 44, plate from 45. */
export type CoatStep = 0 | 1 | 2 | 3;
/** Which of its family's three bases the weapon is. */
export type BaseStep = 0 | 1 | 2;
/** The weapon's rarity; `common` is the issued weapon, which is no item. */
export type Grade = "common" | Rarity;

/** What the simulation decides. */
export interface Gear {
  readonly head: HeadStep;
  readonly coat: CoatStep;
  readonly family: Family;
  readonly base: BaseStep;
  readonly grade: Grade;
}

/** One letter a family, since blade and bow share their first. */
const FAMILY_KEY: Readonly<Record<Family, string>> = {
  blade: "s",
  maul: "m",
  spear: "p",
  bow: "b",
};

export const gearKey = (g: Gear): string =>
  `${g.head}${g.coat}${FAMILY_KEY[g.family]}${g.base}${g.grade[0]}`;

/** The head for an Arms level. */
export const headFor = (arms: number): HeadStep => (arms < 15 ? 0 : arms < 45 ? 1 : 2);
/** The body for the worn coat's item level, or null for no coat. */
export const coatFor = (level: number | null): CoatStep =>
  level === null ? 0 : level < 20 ? 1 : level < 45 ? 2 : 3;

/**
 * A citizen's gear from what the simulation says it is: its Arms, the item level of the coat it
 * wears (null for none), its weapon family, and the worn weapon's base and rarity (null for the
 * issued weapon, which is the family's first base in plain iron).
 */
export function gearOf(
  arms: number,
  coat: number | null,
  family: Family,
  weapon: { readonly base: BaseStep; readonly rarity: Rarity } | null,
): Gear {
  return {
    head: headFor(arms),
    coat: coatFor(coat),
    family,
    base: weapon?.base ?? 0,
    grade: weapon?.rarity ?? "common",
  };
}

/** Everything a citizen frame is drawn from besides its pose: the colours and the gear. */
export interface Dress {
  readonly look: Look;
  readonly gear: Gear;
}
export const dressKey = (d: Dress): string => `${lookKey(d.look)}+${gearKey(d.gear)}`;

/** A citizen's gear read from its actor in the simulation. */
export function gearOfActor(a: Pick<Actor, "xp" | "weapon" | "equipped">): Gear {
  const w = a.equipped.weapon;
  return gearOf(
    armsOf(a as Actor),
    a.equipped.coat?.level ?? null,
    a.weapon === "" ? "blade" : a.weapon,
    w ? { base: baseOf(w.base)?.index ?? 0, rarity: w.rarity } : null,
  );
}

/** The gear of a citizen just come aboard: Arms 1, no coat, the issued blade. */
export const NEWCOMER: Gear = { head: 0, coat: 0, family: "blade", base: 0, grade: "common" };

/** The kit of slice.md section 6's hour 1, 10 and 100, for the sheet and the tests. */
export function gearAt(hour: 1 | 10 | 100, family: Family, grade: Grade = "common"): Gear {
  const step = hour === 1 ? 0 : hour === 10 ? 1 : 2;
  return {
    head: step as HeadStep,
    coat: (hour === 1 ? 0 : hour === 10 ? 2 : 3) as CoatStep,
    family,
    base: step as BaseStep,
    grade,
  };
}

/** The shared colours. */
export const INK = "#243034";
/**
 * The citizen's steel: dark, a clear step below every dye in value, so the surcoat is the lightest
 * thing on the body (the art brief on #932). The light tone falls only on planes facing up.
 */
export const IRON: Tones = ["#2f424d", "#526c7a", "#8fa9b5"];
/** Mail: the same steel a little darker and flatter. */
export const MAIL: Tones = ["#29363f", "#44596a", "#71899a"];
/** Lit plate edges, for the flecks at full size. */
export const IRON_EDGE = "#a9c0ca";
/** The face and the hands of a bare-handed figure: the warm pale of the #848 mockups. */
export const SKIN: Tones = ["#c98a64", "#f0be92", "#ffdcb8"];
export const LEATHER: Tones = ["#4a2e1e", "#7a4e30", "#a8744a"];
/** The jack's sleeves and shoulder: a lighter leather than the boots. */
export const JACK: Tones = ["#5a4028", "#7d5b3a", "#a07a52"];
/** Trousers under the surcoat, and the boots: dark and neutral. */
export const HOSE: Tones = ["#2b2420", "#433830", "#5e5044"];
export const BOOT: Tones = ["#2a1a12", "#47301f", "#6b4a32"];
export const CANVAS: Tones = ["#8a7a5a", "#bba67c", "#e0cfa2"];
/** The jack's quilted collar, a cloth the colour of oiled leather. */
export const PADDED: Tones = ["#6a4a2e", "#9a7246", "#c49a66"];
export const GRIP: Tones = ["#3a2618", "#5e4028", "#86603c"];
/** The weapons' wood: the haft, the shaft and the bow's grip. */
export const WOOD: Tones = ["#5a3a1e", "#8a5e32", "#b8864e"];
/** The city's brass (art.md, section 3). */
export const BRASS: Tones = ["#9a6a1c", "#e0a53a", "#ffd677"];
/** A weapon's steel at no rarity: the issued blade is plain iron, lighter than the armour. */
export const STEEL: Tones = ["#5e7480", "#a6bcc6", "#e6f0f4"];
/** Ink for the eyes and the mouth. */
export const EYE = "#1a1418";
export const SHADOW = "#5a4a3e";

/**
 * A weapon's business end by its rarity, in the loot colours of art.md section 10 (magic
 * `#3e70a2`, rare `#d79a1e`, unique `#d9622b`), as the art brief on #853 starts them.
 */
export const GRADE_TONES: Readonly<Record<Grade, Tones>> = {
  common: STEEL,
  magic: ["#24466e", "#3e70a2", "#7fa8d4"],
  rare: ["#9a6a0e", "#d79a1e", "#f5c95a"],
  unique: ["#93391a", "#d9622b", "#f59a62"],
};

/**
 * The hash's salt. Chosen by search so that no two names of content/chat/crowd-15.txt share both
 * a first dye and a hair cut, no first dye is on more than three of them and no cut on more than
 * two, and no two share both dyes. The first salt from 0 up that does this is 79964; the
 * citizen tests check it.
 */
export const LOOK_SALT = 79964;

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

/** A citizen's look, from their username alone. The two dyes are never the same. */
export function lookOf(name: string, salt = LOOK_SALT): Look {
  const h = nameHash(name, salt);
  const first = h % 6;
  const second = (first + 1 + ((h >>> 4) % 5)) % 6;
  return {
    first: DYES[first] as Dye,
    second: DYES[second] as Dye,
    hair: HAIRS[(h >>> 8) % 8] as Hair,
    hairTone: (h >>> 12) % HAIR_TONES.length,
    crest: ((h >>> 16) % 4) as Crest,
  };
}
