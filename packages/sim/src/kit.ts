// A starting kit for captures (#852): a content file (content/kits/) that
// names chatters and gives each an Arms, a coat and a weapon, so a run can
// start with its crowd already at hour 1, 10 and 100. The items are rolled
// with the sim's own functions on the kit's own generator, so the same names
// wear the same items on every run, and worn under the sim's own rule. After
// tick 0 everything is the simulation's. Only the viewer's `?kit=` and the
// capture tool's `--kit` use it; a run without one never reaches this file.
//
// The format, one directive a line, `#` for a comment:
//
//   seed 852                        seeds the items' lines
//   joshyboy88 58 68:rare blade:68:rare
//
// A citizen's line is its name, its Arms (1 to 99, which is also its
// Hitpoints level), its coat and its weapon. The coat is `-` for none, or
// `level:rarity`. The weapon is a family on its own (`blade`) for the bare
// weapon a citizen joins with, or `family:level:rarity`, on the best base of
// that family the level allows. A unique weapon is its family's own: The Blot
// for a blade, Heave-Ho for a maul, Rally for a spear. A unique coat is Hoist.

import type { ChatInput } from "./inputs.ts";
import { USERNAME } from "./inputs.ts";
import {
  BASES,
  type Base,
  canWear,
  familyBase,
  type Item,
  MAX_ITEM_LEVEL,
  RARITIES,
  type Rarity,
  rollItem,
  rollUnique,
  UNIQUES,
} from "./items.ts";
import { createRng } from "./rng.ts";
import { MAX_LEVEL, SKILLS, XP_TABLE } from "./skills.ts";
import { FAMILIES, type Family } from "./weapons.ts";
import { ADVENTURER, citizenKind, join, type World } from "./world.ts";

export class KitError extends Error {
  override name = "KitError";
}

export interface Piece {
  readonly level: number;
  readonly rarity: Rarity;
}

export interface Kit {
  readonly arms: number;
  readonly coat: Piece | null;
  readonly family: Family;
  /** Null for the bare weapon a citizen joins with. */
  readonly weapon: Piece | null;
}

export interface Kits {
  readonly seed: number;
  /** By name in lower case. */
  readonly kits: ReadonlyMap<string, Kit>;
}

const COAT = BASES.find((b) => b.slot === "coat") as Base;
const UNIQUE_COAT = UNIQUES.findIndex((u) => u.slot === "coat");
const uniqueOfFamily = (family: Family): number => UNIQUES.findIndex((u) => u.family === family);

/** A whole number written as plain digits; NaN for anything else, `0x10` and `1e1` among them. */
const whole = (text: string | undefined): number =>
  text !== undefined && /^[0-9]{1,10}$/.test(text) ? Number(text) : Number.NaN;

function piece(text: string, line: number): Piece {
  const [level, rarity, ...rest] = text.split(":");
  const n = whole(level);
  if (rest.length > 0 || !Number.isInteger(n) || n < 1 || n > MAX_ITEM_LEVEL)
    throw new KitError(`line ${line}: "${text}" is not level:rarity with a level from 1 to 100`);
  if (!RARITIES.includes(rarity as Rarity))
    throw new KitError(`line ${line}: the rarity must be one of ${RARITIES.join(", ")}`);
  return { level: n, rarity: rarity as Rarity };
}

/** Reads a kit file. Throws a KitError naming the line for anything it cannot honour. */
export function parseKits(text: string): Kits {
  let seed: number | null = null;
  const kits = new Map<string, Kit>();
  text.split("\n").forEach((raw, i) => {
    const line = i + 1;
    const words = raw.replace(/#.*/, "").trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return;
    if (words[0] === "seed") {
      const n = whole(words[1]);
      if (words.length !== 2 || !Number.isInteger(n) || n < 0 || n > 0x7fffffff)
        throw new KitError(`line ${line}: seed needs one whole number`);
      seed = n;
      return;
    }
    const [name = "", armsText = "", coatText = "", weaponText = "", ...rest] = words;
    if (rest.length > 0 || weaponText === "")
      throw new KitError(`line ${line}: a citizen's line is its name, Arms, coat and weapon`);
    if (!USERNAME.test(name)) throw new KitError(`line ${line}: "${name}" is not a username`);
    if (kits.has(name.toLowerCase())) throw new KitError(`line ${line}: ${name} has a kit already`);
    const arms = whole(armsText);
    if (!Number.isInteger(arms) || arms < 1 || arms > MAX_LEVEL)
      throw new KitError(`line ${line}: Arms must be a whole number from 1 to ${MAX_LEVEL}`);
    const coat = coatText === "-" ? null : piece(coatText, line);
    const [familyText = "", ...weaponRest] = weaponText.split(":");
    if (!FAMILIES.includes(familyText as Family))
      throw new KitError(`line ${line}: the weapon's family must be one of ${FAMILIES.join(", ")}`);
    const family = familyText as Family;
    const weapon = weaponRest.length === 0 ? null : piece(weaponRest.join(":"), line);
    if (weapon?.rarity === "unique" && uniqueOfFamily(family) < 0)
      throw new KitError(`line ${line}: no unique is a ${family}`);
    for (const [slot, worn] of [
      ["coat", coat],
      ["weapon", weapon],
    ] as const) {
      if (worn && !canWear(arms, worn))
        throw new KitError(
          `line ${line}: Arms ${arms} cannot wear a ${slot} of item level ${worn.level}`,
        );
    }
    kits.set(name.toLowerCase(), { arms, coat, family, weapon });
  });
  if (seed === null) throw new KitError("the file has no seed line");
  return { seed, kits };
}

const MELEE = SKILLS.indexOf("melee");
const HITPOINTS = SKILLS.indexOf("hitpoints");

/**
 * Starts a world at tick 0 with `joins` applied, as the chatters' first
 * messages would apply them, each chatter named in `kits` joining with its
 * kit's weapon family at its kit's Arms and Hitpoints level, at full life,
 * wearing its kit. A chatter with no kit joins as chat would join it. The
 * crowd's own join for the same account later is only heard. Throws a
 * KitError if the world has begun, or a kit names nobody in `joins`.
 */
export function startDressed(
  world: World,
  joins: readonly Extract<ChatInput, { type: "join" }>[],
  { seed, kits }: Kits,
): void {
  if (world.tick !== 0 || world.actors.length > 0)
    throw new KitError("a kit dresses a world before its first tick");
  const named = new Set(joins.map((j) => j.name.toLowerCase()));
  for (const name of kits.keys())
    if (!named.has(name)) throw new KitError(`the kit names ${name}, who is not in the crowd`);
  // Every kit's items are rolled first, in the file's order, so a name wears
  // the same items whatever the crowd's order and whoever else is refused.
  const rng = createRng(seed);
  const items = new Map<string, { coat: Item | null; weapon: Item | null }>();
  for (const [name, kit] of kits) {
    const roll = (slot: "coat" | "weapon", worn: Piece | null): Item | null => {
      if (!worn) return null;
      if (worn.rarity === "unique")
        return rollUnique(
          rng,
          worn.level,
          slot === "coat" ? UNIQUE_COAT : uniqueOfFamily(kit.family),
        );
      const base = slot === "coat" ? COAT : familyBase(kit.family, worn.level);
      return rollItem(rng, base, worn.level, worn.rarity);
    };
    const coat = roll("coat", kit.coat);
    items.set(name, { coat, weapon: roll("weapon", kit.weapon) });
  }
  for (const { account, name, role } of joins) {
    const kit = kits.get(name.toLowerCase());
    const before = world.actors.length;
    join(world, account, name, role, kit?.family);
    const citizen = world.actors[before];
    const worn = items.get(name.toLowerCase());
    if (!kit || !worn || world.actors.length === before || citizen?.kind !== ADVENTURER) continue;
    citizen.xp[MELEE] = XP_TABLE[kit.arms] as number;
    citizen.xp[HITPOINTS] = XP_TABLE[kit.arms] as number;
    citizen.hp = citizenKind(kit.arms).hp;
    if (worn.coat) citizen.equipped.coat = worn.coat;
    if (worn.weapon) citizen.equipped.weapon = worn.weapon;
  }
}
