// Items, as docs/slice.md section 3.1 has them: three slots, the four weapon
// families' bases, the 19 lines in six tiers, magic, rare and the six uniques
// of 3.9. The tables are rules, so they are code, not content. A roll takes
// the world's generator, so the same seed gives the same items; everything is
// whole numbers. What drops and how often is drops.ts.

import { isInt32 } from "./hash.ts";
import {
  type DamageType,
  type Defender,
  type Element,
  type Modifier,
  weaponDamage,
} from "./hit.ts";
import { nextInt, type Rng } from "./rng.ts";
import { FAMILIES, type Family } from "./weapons.ts";

export const SLOTS = ["weapon", "coat", "charm"] as const;
export type Slot = (typeof SLOTS)[number];

/** An item's rarity. What would be a normal item drops as salvage, which is no item. */
export const RARITIES = ["magic", "rare", "unique"] as const;
export type Rarity = (typeof RARITIES)[number];

/** Item levels run from 1 to this. */
export const MAX_ITEM_LEVEL = 100;

// Orchard shares item rolls and tiers with the camp. Only its reader
// admits the two additional families, and camp drops keep their order.
export type ItemFamily = Family | "musket" | "briar";
export interface Base {
  readonly id: string;
  /** As the card shows it: "long blade". */
  readonly name: string;
  readonly slot: Slot;
  /** The weapon family; null for a coat or a charm. */
  readonly family: ItemFamily | null;
  /** Which of its family's three bases it is, 0 to 2; 0 for a coat or a charm. */
  readonly index: 0 | 1 | 2;
  /** The lowest item level it can be. */
  readonly level: number;
}

/** Each family's three bases come from item level 1, 20 and 45. */
const BASE_LEVELS = [1, 20, 45] as const;

const BASE_NAMES: Readonly<Record<ItemFamily, readonly [string, string, string]>> = {
  musket: ["carbine", "musket", "long musket"],
  briar: ["thorn switch", "briar staff", "elder staff"],
  blade: ["short blade", "long blade", "great blade"],
  maul: ["mallet", "maul", "great maul"],
  spear: ["short spear", "spear", "pike"],
  bow: ["short bow", "long bow", "war bow"],
};

function weaponBases<F extends ItemFamily>(family: F) {
  return BASE_NAMES[family].map((name, index) =>
    Object.freeze({
      id: name.replace(" ", "_"),
      name,
      slot: "weapon" as const,
      family,
      index: index as 0 | 1 | 2,
      level: BASE_LEVELS[index] as number,
    }),
  );
}
type CampBase = Base & { readonly family: Family | null };
/** Camp drop table in its original order. */
export const BASES: readonly CampBase[] = Object.freeze([
  ...FAMILIES.flatMap(weaponBases),
  Object.freeze({
    id: "padded_coat",
    name: "padded coat",
    slot: "coat" as const,
    family: null,
    index: 0 as const,
    level: 1,
  }),
  Object.freeze({
    id: "charm",
    name: "charm",
    slot: "charm" as const,
    family: null,
    index: 0 as const,
    level: 1,
  }),
]);

// A reel inherits a charm resistance. Orchard equips it in the tool slot.
const fieldReel: Base = Object.freeze({
  id: "field_reel",
  name: "field reel",
  slot: "charm",
  family: null,
  index: 0,
  level: 10,
});
const allBases = [...BASES, ...weaponBases("musket"), ...weaponBases("briar"), fieldReel];
const BASE_BY_ID: ReadonlyMap<string, Base> = new Map(allBases.map((b) => [b.id, b]));
export const baseOf = (id: string): Base | undefined => BASE_BY_ID.get(id);

/** The best base of `family` an item of `level` can be. */
export function familyBase<F extends ItemFamily>(
  family: F,
  level: number,
): Base & { readonly family: F } {
  let best = allBases.find((b) => b.family === family) as Base;
  for (const b of allBases) if (b.family === family && b.level <= level) best = b;
  return best as Base & { readonly family: F };
}

/** The base of a coat or a charm: each slot has one. */
const slotBase = (slot: "coat" | "charm"): CampBase => BASES.find((b) => b.slot === slot)!;

/** A coat's armour: three times its item level. */
export const coatArmour = (level: number): number => 3 * level;

/** The item level each tier needs, from T6 to T1. */
export const TIER_LEVELS = [1, 10, 22, 36, 50, 65] as const;
/** The worst tier's number. Tiers are named T6 to T1, and T1 is the best. */
export const WORST_TIER = 6;

export interface Line {
  readonly id: string;
  /** Its name word, which goes into a magic item's name: "Heavy", "of Haste". */
  readonly word: string;
  /** How the card shows it, with N for the value. */
  readonly shown: string;
  readonly kind: "prefix" | "suffix";
  readonly slots: readonly Slot[];
  /** Only on a weapon of this family; null for any. */
  readonly family: Family | null;
  /** Each tier's range, from T6 to T1. */
  readonly tiers: readonly (readonly [number, number])[];
}

const line = (
  id: string,
  word: string,
  shown: string,
  kind: "prefix" | "suffix",
  slots: readonly Slot[],
  tiers: readonly (readonly [number, number])[],
  family: Family | null = null,
): Line => Object.freeze({ id, word, shown, kind, slots, family, tiers });

const ELEMENT_TIERS = [
  [1, 2],
  [4, 6],
  [10, 14],
  [19, 29],
  [34, 48],
  [54, 78],
] as const;
const RESIST_TIERS = [
  [6, 10],
  [11, 15],
  [16, 20],
  [21, 26],
  [27, 33],
  [34, 40],
] as const;
const W: readonly Slot[] = ["weapon"];
const WC: readonly Slot[] = ["weapon", "charm"];
const CC: readonly Slot[] = ["coat", "charm"];
const C: readonly Slot[] = ["coat"];
const H: readonly Slot[] = ["charm"];

/**
 * The 19 lines of 3.1, prefixes first. Values are whole: a percent line's
 * value is its percent, so "+14% damage" is 14. Append only.
 */
export const LINES: readonly Line[] = Object.freeze([
  line("physical", "Heavy", "+N physical", "prefix", W, [
    [1, 2],
    [3, 5],
    [8, 12],
    [16, 24],
    [28, 40],
    [45, 65],
  ]),
  line("fire", "Flaming", "+N fire", "prefix", WC, ELEMENT_TIERS),
  line("cold", "Frosted", "+N cold", "prefix", WC, ELEMENT_TIERS),
  line("lightning", "Charged", "+N lightning", "prefix", WC, ELEMENT_TIERS),
  line("damage", "Keen", "+N% damage", "prefix", WC, [
    [8, 12],
    [13, 18],
    [19, 25],
    [26, 34],
    [35, 44],
    [45, 60],
  ]),
  line("life", "Stout", "+N life", "prefix", CC, [
    [5, 9],
    [12, 20],
    [30, 45],
    [60, 90],
    [110, 160],
    [190, 260],
  ]),
  line("armour", "Plated", "+N% armour", "prefix", C, [
    [10, 15],
    [16, 24],
    [25, 34],
    [35, 49],
    [50, 69],
    [70, 100],
  ]),
  line("bag", "Roomy", "+N bag slots", "prefix", C, [
    [1, 1],
    [1, 1],
    [1, 1],
    [2, 2],
    [2, 2],
    [3, 3],
  ]),
  line("haste", "of Haste", "N% faster", "suffix", W, [
    [3, 5],
    [6, 8],
    [9, 12],
    [13, 16],
    [17, 21],
    [22, 28],
  ]),
  line("crit", "of Crits", "+N% crit", "suffix", WC, [
    [2, 3],
    [4, 5],
    [6, 8],
    [9, 11],
    [12, 15],
    [16, 20],
  ]),
  line("knockback", "of Knockback", "+N knockback", "suffix", W, [
    [1, 1],
    [1, 1],
    [2, 2],
    [2, 2],
    [3, 3],
    [4, 4],
  ]),
  line(
    "pierce",
    "of Piercing",
    "arrows pierce N",
    "suffix",
    W,
    [
      [1, 1],
      [1, 1],
      [1, 1],
      [2, 2],
      [2, 2],
      [3, 3],
    ],
    "bow",
  ),
  line("penetration", "of Penetration", "ignores N% resistance", "suffix", W, [
    [5, 8],
    [9, 12],
    [13, 16],
    [17, 20],
    [21, 25],
    [26, 30],
  ]),
  line("fire_res", "of Fire Resistance", "+N% fire res", "suffix", CC, RESIST_TIERS),
  line("cold_res", "of Cold Resistance", "+N% cold res", "suffix", CC, RESIST_TIERS),
  line("lightning_res", "of Lightning Resistance", "+N% lightning res", "suffix", CC, RESIST_TIERS),
  line("flask", "of the Flask", "+N drinks", "suffix", C, [
    [1, 1],
    [1, 1],
    [1, 1],
    [1, 1],
    [2, 2],
    [2, 2],
  ]),
  line("leech", "of Leech", "+N life a kill", "suffix", WC, [
    [1, 1],
    [2, 2],
    [4, 4],
    [7, 7],
    [11, 11],
    [16, 16],
  ]),
  line("fortune", "of Fortune", "+N% rare and unique drops", "suffix", H, [
    [4, 6],
    [7, 9],
    [10, 13],
    [14, 18],
    [19, 24],
    [25, 30],
  ]),
]);

const LINE_BY_ID: ReadonlyMap<string, Line> = new Map(LINES.map((l) => [l.id, l]));
export const lineOf = (id: string): Line | undefined => LINE_BY_ID.get(id);

export interface Unique {
  readonly id: string;
  readonly name: string;
  readonly slot: Slot;
  readonly family: Family | null;
}

/** The six uniques of 3.9. Their rules come with later pieces; here they drop. Append only. */
export const UNIQUES: readonly Unique[] = Object.freeze([
  Object.freeze({
    id: "blot",
    name: "The Blot",
    slot: "weapon" as const,
    family: "blade" as const,
  }),
  Object.freeze({
    id: "heave_ho",
    name: "Heave-Ho",
    slot: "weapon" as const,
    family: "maul" as const,
  }),
  Object.freeze({ id: "rally", name: "Rally", slot: "weapon" as const, family: "spear" as const }),
  Object.freeze({ id: "hoist", name: "Hoist", slot: "coat" as const, family: null }),
  Object.freeze({ id: "rattle", name: "The Rattle", slot: "charm" as const, family: null }),
  Object.freeze({ id: "last_call", name: "Last Call", slot: "charm" as const, family: null }),
]);
// Crafted in Orchard only. Keep it outside the six-way random drop table.
const reel = Object.freeze({
  id: "reel",
  name: "Field reel",
  slot: "charm",
  family: null,
} as const);
const buckram = Object.freeze({
  id: "buckram",
  name: "Buckram",
  slot: "coat",
  family: null,
} as const);
const bindweed = Object.freeze({
  id: "bindweed",
  name: "Bindweed",
  slot: "weapon",
  family: "briar",
} as const);
const crafted = [
  reel,
  buckram,
  bindweed,
  Object.freeze({ id: "kestrel", name: "Kestrel", slot: "weapon", family: "bow" } as const),
];
export const uniqueOf = (id: string) =>
  crafted.find((u) => u.id === id) ?? UNIQUES.find((u) => u.id === id);

/** How many lines of each kind a rarity may have, and how many it rolls. */
const RULES: Readonly<
  Record<Rarity, { prefixes: number; suffixes: number; min: number; max: number }>
> = {
  magic: { prefixes: 1, suffixes: 1, min: 1, max: 2 },
  rare: { prefixes: 3, suffixes: 3, min: 3, max: 4 },
  unique: { prefixes: 1, suffixes: 1, min: 1, max: 1 },
};
/** The most lines any item holds: three prefixes and three suffixes, the last two from the bench. */
export const MOST_LINES = 6;

export interface ItemLine {
  readonly line: string;
  /** Its tier's number, 6 (T6) to 1 (T1). */
  readonly tier: number;
  readonly value: number;
}

export interface Item {
  readonly base: string;
  readonly level: number;
  readonly rarity: Rarity;
  /** The unique's id, or "" for a magic or rare item. */
  readonly unique: string;
  /** In the order they were rolled. */
  readonly lines: readonly ItemLine[];
}

/** How many tiers an item of `level` is high enough for. */
export const tiersAt = (level: number): number => {
  let n = 0;
  while (n < TIER_LEVELS.length && (TIER_LEVELS[n] as number) <= level) n++;
  return n;
};

/**
 * The tier a `roll` drawn below `2^k - 1` gives on an item high enough for
 * `k` tiers: each better tier half as likely as the one below, so the worst
 * weighs `2^(k-1)` and the best 1. Returns the tier's number.
 */
export function tierFor(k: number, roll: number): number {
  let left = roll;
  for (let i = 0; i < k; i++) {
    const weight = 2 ** (k - 1 - i);
    if (left < weight) return WORST_TIER - i;
    left -= weight;
  }
  return WORST_TIER - (k - 1);
}

/** A tier for an item of `level`, drawn from `rng`. */
export function rollTier(rng: Rng, level: number): number {
  const k = tiersAt(level);
  return tierFor(k, nextInt(rng, 2 ** k - 1));
}

/** Whether `l` can roll on a `base`. */
const fits = (l: Line, base: Base): boolean =>
  l.slots.includes(base.slot) && (l.family === null || l.family === base.family);

/**
 * Rolls `count` lines onto an item of `base` at `level`, each drawn evenly
 * from the lines that fit the base, are not on the item yet and have room in
 * their kind under `rule`. Each takes a tier by `rollTier` and a value evenly
 * from that tier's range.
 */
function rollLines(
  rng: Rng,
  base: Base,
  level: number,
  rule: { prefixes: number; suffixes: number },
  count: number,
  allowed?: ReadonlySet<string>,
): ItemLine[] {
  const lines: ItemLine[] = [];
  let prefixes = 0;
  let suffixes = 0;
  for (let i = 0; i < count; i++) {
    const pool = LINES.filter(
      (l) =>
        (!allowed || allowed.has(l.id)) &&
        fits(l, base) &&
        !lines.some((r) => r.line === l.id) &&
        (l.kind === "prefix" ? prefixes < rule.prefixes : suffixes < rule.suffixes),
    );
    if (pool.length === 0) break;
    const l = pool[nextInt(rng, pool.length)] as Line;
    const tier = rollTier(rng, level);
    const [min, max] = l.tiers[WORST_TIER - tier] as readonly [number, number];
    lines.push({ line: l.id, tier, value: min + nextInt(rng, max - min + 1) });
    if (l.kind === "prefix") prefixes++;
    else suffixes++;
  }
  return lines;
}

const clampLevel = (level: number): number => Math.min(MAX_ITEM_LEVEL, Math.max(1, level));

/**
 * `item`, frozen with its lines. Every item comes from here, so none is ever
 * changed in place: a worn item's lines are cached by reference (`gearOf` in
 * world.ts), and a change to an item must make a new one.
 */
function made(item: Item): Item {
  for (const line of item.lines) Object.freeze(line);
  Object.freeze(item.lines);
  return Object.freeze(item);
}

/** A magic or rare item of `base` at `level`, with its lines rolled. */
export function rollItem(
  rng: Rng,
  base: Base,
  level: number,
  rarity: "magic" | "rare",
  allowed?: ReadonlySet<string>,
): Item {
  const at = Math.max(clampLevel(level), base.level);
  const rule = RULES[rarity];
  const count = rule.min + nextInt(rng, rule.max - rule.min + 1);
  const lines = rollLines(rng, base, at, rule, count, allowed);
  if (lines.length < rule.min) throw Error("Insufficient affixes for " + base.id);
  return made({
    base: base.id,
    level: at,
    rarity,
    unique: "",
    lines,
  });
}

/**
 * A drop's base at item `level`: the slot evenly of three; for a weapon, the
 * family evenly of four and the best base of it the level allows.
 */
export function dropBase(rng: Rng, level: number): CampBase {
  const slot = SLOTS[nextInt(rng, SLOTS.length)] as Slot;
  if (slot !== "weapon") return slotBase(slot);
  return familyBase(FAMILIES[nextInt(rng, FAMILIES.length)] as Family, level);
}

/** The unique a `roll` drawn below UNIQUES.length gives. */
export const uniqueFor = (roll: number): Unique => UNIQUES[roll] as Unique;

/**
 * A unique at item `level`, drawn evenly of the six unless `roll` forces one:
 * on the best base of its family the level allows, or its slot's base, with
 * one rolled line for its slot.
 */
export function rollUnique(rng: Rng, level: number, roll = nextInt(rng, UNIQUES.length)): Item {
  const unique = uniqueFor(roll);
  const at = clampLevel(level);
  const base =
    unique.family !== null
      ? familyBase(unique.family, at)
      : slotBase(unique.slot as "coat" | "charm");
  return made({
    base: base.id,
    level: at,
    rarity: "unique",
    unique: unique.id,
    lines: rollLines(rng, base, at, { prefixes: 1, suffixes: 1 }, 1),
  });
}

/** Whether a citizen of `arms` can wear `item`: its Arms is at least half the item level. */
export const canWear = (arms: number, item: Pick<Item, "level">): boolean => 2 * arms >= item.level;

/** What the card and the news call the item: "Heavy long blade of Haste" for a magic one. */
export function itemName(item: Item): string {
  const base = baseOf(item.base) as Base;
  if (item.rarity === "unique") return uniqueOf(item.unique)!.name;
  if (item.rarity === "rare") return base.name;
  const words = (kind: "prefix" | "suffix"): string[] =>
    item.lines.flatMap((r) => {
      const l = lineOf(r.line) as Line;
      return l.kind === kind ? [l.word] : [];
    });
  const name = [...words("prefix"), base.name, ...words("suffix")].join(" ");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** A line as the card shows it, with its tier: "+12 fire T4". */
export const lineText = (r: ItemLine): string =>
  `${(lineOf(r.line) as Line).shown.replace("N", String(r.value))} T${r.tier}`;

const ADDED: Readonly<Record<string, DamageType>> = {
  physical: "physical",
  fire: "fire",
  cold: "cold",
  lightning: "lightning",
};

/**
 * What the items a citizen wears put into its hit (slice.md, section 4.1): a
 * weapon's own damage and every "+N physical" or element as added damage,
 * every "+N% damage" as increased, "+N% crit" and "ignores N% resistance",
 * the percents in hundredths as `hit` takes them. Lines that change no hit
 * put nothing in.
 */
export function gearModifiers(items: readonly Item[]): Modifier[] {
  const out: Modifier[] = [];
  for (const item of items) {
    const base = baseOf(item.base) as Base;
    if (base.slot === "weapon") {
      out.push({ kind: "added", type: "physical", amount: weaponDamage(item.level, base.index) });
    }
    for (const r of item.lines) {
      const type = ADDED[r.line];
      if (type !== undefined) out.push({ kind: "added", type, amount: r.value });
      else if (r.line === "damage") out.push({ kind: "increased", pct: 100 * r.value });
      else if (r.line === "crit") out.push({ kind: "crit", pct: 100 * r.value });
      else if (r.line === "penetration") out.push({ kind: "penetration", pct: 100 * r.value });
    }
  }
  return out;
}

const RESIST_LINES: Readonly<Record<string, Element>> = {
  fire_res: "fire",
  cold_res: "cold",
  lightning_res: "lightning",
};

/**
 * What the items a citizen wears put in the way of a hit on it (slice.md,
 * sections 3.1 and 4.3): a coat's armour, three times its item level, raised
 * by its "+N% armour" lines and rounded down, and every resist line summed
 * per element, in hundredths as `hit` takes them. `hit` holds resistance at
 * 75%, so the sum is left as it is.
 */
export function gearDefence(items: readonly Item[]): Defender {
  let armour = 0;
  const resist: Partial<Record<Element, number>> = {};
  for (const item of items) {
    const base = baseOf(item.base) as Base;
    let raised = 0;
    for (const r of item.lines) {
      const element = RESIST_LINES[r.line];
      if (element !== undefined) resist[element] = (resist[element] ?? 0) + 100 * r.value;
      else if (r.line === "armour") raised += r.value;
    }
    if (base.slot === "coat") armour += Math.floor((coatArmour(item.level) * (100 + raised)) / 100);
  }
  return Object.keys(resist).length === 0 ? { armour } : { armour, resist };
}

/** The item as whole numbers, for the world's hash. */
export const itemInts = (item: Item): number[] => [
  BASES.findIndex((b) => b.id === item.base),
  item.level,
  RARITIES.indexOf(item.rarity),
  UNIQUES.findIndex((u) => u.id === item.unique),
  item.lines.length,
  ...item.lines.flatMap((r) => [LINES.findIndex((l) => l.id === r.line), r.tier, r.value]),
];

const isPlain = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" &&
  v !== null &&
  !Array.isArray(v) &&
  Object.getPrototypeOf(v) === Object.prototype;
const ownField = (o: Record<string, unknown>, key: string): unknown =>
  Object.hasOwn(o, key) ? o[key] : undefined;

/**
 * A copy of the item if `raw` is one a drop could hold, else null: a known
 * base at an item level it allows, the rarity's count of lines and of each
 * kind, each line known, once, on a slot and family it fits, at a tier the
 * item level allows and with its value in that tier's range, and a unique's
 * own base and single line. Snapshots are read through it, so nothing it
 * passes can be other than what a roll makes.
 */
export function readItem(raw: unknown, orchard = false): Item | null {
  if (!isPlain(raw)) return null;
  const baseId = ownField(raw, "base");
  const level = ownField(raw, "level");
  const rarity = ownField(raw, "rarity");
  const unique = ownField(raw, "unique");
  const rawLines = ownField(raw, "lines");
  if (typeof baseId !== "string" || typeof unique !== "string") return null;
  const base = baseOf(baseId);
  if (base === fieldReel && (!orchard || unique !== "reel")) return null;
  if (!orchard && (base?.family === "musket" || base?.family === "briar")) return null;
  if (!base || !isInt32(level) || level < base.level || level > MAX_ITEM_LEVEL) return null;
  // A weapon is on the best base of its family its level allows, as dropBase and firstRoll give it.
  if (base.family !== null && familyBase(base.family, level).id !== base.id) return null;
  if (!RARITIES.includes(rarity as Rarity)) return null;
  const rule = RULES[rarity as Rarity];
  if (rarity === "unique") {
    const u = uniqueOf(unique);
    if (!u) return null;
    const own =
      unique === "reel"
        ? fieldReel
        : u.family !== null
          ? familyBase(u.family, level)
          : slotBase(u.slot as "coat" | "charm");
    if (own.id !== base.id) return null;
  } else if (unique !== "") return null;
  if (!Array.isArray(rawLines) || rawLines.length < rule.min || rawLines.length > MOST_LINES)
    return null;
  // A magic or rare item holds what a roll gave it; the bench, which adds lines, is not built yet.
  if (rawLines.length > rule.max) return null;
  const k = tiersAt(level);
  const lines: ItemLine[] = [];
  let prefixes = 0;
  let suffixes = 0;
  for (let i = 0; i < rawLines.length; i++) {
    if (!Object.hasOwn(rawLines, i)) return null;
    const r = rawLines[i] as unknown;
    if (!isPlain(r)) return null;
    const id = ownField(r, "line");
    const tier = ownField(r, "tier");
    const value = ownField(r, "value");
    if (typeof id !== "string") return null;
    const l = lineOf(id);
    if (!l || !fits(l, base) || lines.some((x) => x.line === id)) return null;
    if (!isInt32(tier) || tier > WORST_TIER || tier < WORST_TIER - k + 1) return null;
    const [min, max] = l.tiers[WORST_TIER - tier] as readonly [number, number];
    if (!isInt32(value) || value < min || value > max) return null;
    if (l.kind === "prefix") prefixes++;
    else suffixes++;
    lines.push({ line: id, tier, value });
  }
  if (prefixes > rule.prefixes || suffixes > rule.suffixes) return null;
  return made({ base: base.id, level, rarity: rarity as Rarity, unique, lines });
}
