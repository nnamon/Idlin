import { type Element, FULL, hit, rollCrit, weaponDamage } from "../packages/sim/src/hit.ts";
import {
  baseOf,
  familyBase,
  gearDefence,
  gearModifiers,
  type Item,
  itemName,
  lineText,
  MAX_ITEM_LEVEL,
  readItem,
  rollItem,
} from "../packages/sim/src/items.ts";
import { createRng, nextInt } from "../packages/sim/src/rng.ts";

// A piece has one owner (the containing citizen) and one location.
export type Piece = {
  id: number;
  item: Item;
  state: "carried" | "stored" | "worn";
  offer?: string;
};
type Member = {
  name: string;
  identity: number;
  loot?: Piece[];
  rescue?: { lostGear?: unknown };
  style?: string;
  basinStyle?: string;
};
type Town = {
  crew: Member[];
  nextLoot?: number;
  journeys: number;
  phase: string;
  expedition?: unknown;
};
const slots = ["weapon", "padded_coat", "charm"] as const;
const families = ["blade", "musket", "briar", "bow"] as const;
const styles = { blade: "Sword", musket: "Musket", briar: "Briar", bow: "Bow" } as const;
const attackLines = new Set(["physical", "fire", "cold", "lightning", "crit"]);
const allowed = new Set([
  "armour",
  "fire_res",
  "cold_res",
  "lightning_res",
  "fire",
  "cold",
  "lightning",
  "crit",
  "fortune",
]);
export const capacity = 6;
export function worn(member: Member) {
  return member.loot?.filter((piece) => piece.state === "worn") ?? [];
}
function huntItem(item: Item) {
  if (item.rarity === "unique") return false;
  const base = baseOf(item.base)!;
  if (base.slot === "weapon")
    return (
      families.some((f) => f === base.family) &&
      item.lines.every((line) => attackLines.has(line.line))
    );
  return (
    (base.id === "padded_coat" || base.id === "charm") &&
    item.lines.every((line) => allowed.has(line.line))
  );
}
export function validate(town: Town) {
  const ids = new Set<number>();
  const bags = new Set<Piece[]>();
  const next = town.nextLoot === undefined ? 1 : town.nextLoot;
  if (!Number.isSafeInteger(next) || next < 1 || next >= Number.MAX_SAFE_INTEGER)
    throw Error("Invalid item sequence");
  for (const member of town.crew) {
    const receipt = member.rescue?.lostGear;
    if (receipt !== undefined) {
      if (!receipt || typeof receipt !== "object" || Array.isArray(receipt))
        throw Error("Invalid flood receipt");
      const entries = Object.entries(receipt);
      if (!entries.length || entries.length > capacity) throw Error("Invalid flood receipt");
      for (const [label, count] of entries) {
        const match = /^#([1-9][0-9]*) ([A-Za-z][A-Za-z '’–-]{0,119})$/.exec(label);
        const id = Number(match?.[1]);
        if (count !== 1 || !Number.isSafeInteger(id) || id >= next || ids.has(id))
          throw Error("Invalid flood receipt");
        ids.add(id);
      }
    }
    if (member.loot === undefined) continue;
    if (!Array.isArray(member.loot) || member.loot.length > capacity || bags.has(member.loot))
      throw Error("Invalid equipment");
    bags.add(member.loot);
    const equipped = new Set<string>();
    for (const piece of member.loot) {
      const item = readItem(piece?.item, true);
      if (
        !item ||
        !Number.isSafeInteger(piece.id) ||
        piece.id < 1 ||
        piece.id >= next ||
        ids.has(piece.id) ||
        (piece.offer !== undefined &&
          (town.phase !== "travel" ||
            town.expedition ||
            piece.state !== "stored" ||
            !town.crew.some((other) => other !== member && other.name === piece.offer))) ||
        !["stored", "carried", "worn"].includes(piece.state) ||
        (piece.state === "carried" && (town.phase === "travel" || town.phase === "unloading")) ||
        !huntItem(item)
      )
        throw Error("Invalid hunt reward");
      piece.item = item;
      ids.add(piece.id);
      if (piece.state === "worn") {
        const slot = baseOf(item.base)!.slot;
        if (equipped.has(slot)) throw Error("Duplicate equipment slot");
        equipped.add(slot);
      }
    }
  }
}

export function drop(town: Town, member: Member) {
  member.loot ??= [];
  const pieces = member.loot;
  if (pieces.length >= capacity) return;
  const id = town.nextLoot ?? 1;
  const rng = createRng(member.identity ^ Math.imul(id, 0x9e3779b9));
  const slot = slots[nextInt(rng, slots.length)]!;
  const fortune =
    worn(member)
      .flatMap((p) => p.item.lines)
      .find((r) => r.line === "fortune")?.value ?? 0;
  const rare = nextInt(rng, 10000) < 25 * (100 + fortune);
  const level = Math.min(MAX_ITEM_LEVEL, 1 + town.journeys);
  // Half the weapon rolls favour the current style. The other half
  // draw from all four families, including pieces to trade.
  const roll = slot === "weapon" ? nextInt(rng, 8) : 0;
  const family =
    roll < 4
      ? (families.find((f) => styles[f] === styleOf(member)) ?? "blade")
      : families[roll - 4]!;
  const base = slot === "weapon" ? familyBase(family, level) : baseOf(slot)!;
  const item = rollItem(
    rng,
    base,
    level,
    rare ? "rare" : "magic",
    slot === "weapon" ? attackLines : allowed,
  );
  pieces.push({ id, item, state: "carried" });
  town.nextLoot = id + 1;
  return rare;
}

export function bank(member: Member) {
  for (const piece of member.loot ?? []) if (piece.state === "carried") piece.state = "stored";
}
export function lose(member: Member, state: "carried" | "worn") {
  const lost: Record<string, number> = {};
  if (member.loot)
    member.loot = member.loot.filter((piece) => {
      if (piece.state !== state) return true;
      lost["#" + piece.id + " " + itemName(piece.item)] = 1;
      return false;
    });
  return lost;
}

export function order(town: Town, member: Member, command: string) {
  if (town.phase !== "travel" || town.expedition) return false;
  const accept = /^accept ([1-9][0-9]*)$/.exec(command);
  if (accept) {
    if ((member.loot?.length ?? 0) >= capacity) return false;
    for (const donor of town.crew) {
      const bag = donor.loot;
      const piece = bag?.find((p) => p.id === Number(accept[1]) && p.offer === member.name);
      if (!bag || !piece || piece.state !== "stored") continue;
      delete piece.offer;
      bag.splice(bag.indexOf(piece), 1);
      member.loot ??= [];
      member.loot.push(piece);
      return true;
    }
    return false;
  }
  const match = /^(wear|store|give|discard) ([1-9][0-9]*)(?: (\S+))?$/.exec(command);
  if (!match || !member.loot) return false;
  const [, verb, serial, name] = match;
  const piece = member.loot.find((p) => p.id === Number(serial));
  if (!piece || piece.state === "carried" || (verb === "give") !== !!name) return false;
  if (verb === "store") {
    if (piece.state !== "worn") return false;
    piece.state = "stored";
  } else {
    if (piece.state !== "stored") return false;
    if (verb === "wear") {
      delete piece.offer;
      const slot = baseOf(piece.item.base)!.slot;
      for (const other of worn(member))
        if (baseOf(other.item.base)!.slot === slot) other.state = "stored";
      piece.state = "worn";
    } else {
      if (verb === "give") {
        const recipient = town.crew.find((m) => m.name === name);
        if (!recipient || recipient === member || (recipient.loot?.length ?? 0) >= capacity)
          return false;
        piece.offer = recipient.name;
        return true;
      }
      member.loot.splice(member.loot.indexOf(piece), 1);
    }
  }
  return true;
}

// Item rolls use the shared economy's scale. Convert added points into
// hunt damage at successively wider thresholds so late rolls still improve a hit.
function huntBonus(points: number) {
  let bonus = 0;
  while (points > 0) {
    bonus++;
    points -= bonus * bonus;
  }
  return bonus;
}

// Shorten only the recovery. Release and projectile travel keep their
// original timing, including when an animal interrupts the wind-up.
export function recoveryGain(member: Member, piece = weapon(member)) {
  if (styleOf(member) !== "Musket" || !piece || weaponStyle(piece) !== "Musket") return 0;
  return 2 + 3 * baseOf(piece.item.base)!.index;
}
export function huntTier(journeys: number) {
  return Math.min(4, Math.floor((journeys + 1) / 10));
}
const holds = [9, 10, 15] as const;
export function validShot(shot: { style?: string; span?: number; hold?: number }) {
  return (
    !!shot &&
    typeof shot === "object" &&
    !Array.isArray(shot) &&
    (shot.span === undefined || (shot.style === "Musket" && [0, 1, 2].includes(shot.span))) &&
    (shot.hold === undefined || (shot.style === "Briar" && holds.some((n) => n === shot.hold)))
  );
}
export function holdTicks(member: Member, piece = weapon(member)) {
  if (styleOf(member) !== "Briar" || !piece || weaponStyle(piece) !== "Briar") return 5;
  return holds[baseOf(piece.item.base)!.index];
}

export function strike(member: Member, tick: number, blow: number) {
  return resolveHit(member, tick, blow);
}

export function weaponLook(member: Member) {
  const active = activeWeapon(member);
  if (!active) return;
  const base = baseOf(active.item.base)!;
  return {
    base: base.id,
    name: base.name,
    index: base.index,
    family: base.family,
    rare: active.item.rarity === "rare",
  };
}
export function weaponStyle(piece: Piece) {
  const family = baseOf(piece.item.base)?.family;
  return family && family !== "maul" && family !== "spear" ? styles[family] : null;
}
export function styleOf(member: Member) {
  return member.style ?? member.basinStyle ?? "Sword";
}
export function weapon(member: Member) {
  return member.loot?.find((p) => p.state === "worn" && weaponStyle(p));
}
export function activeWeapon(member: Member) {
  const piece = weapon(member);
  return piece && weaponStyle(piece) === styleOf(member) ? piece : undefined;
}

// An inventory comparison supplies a replacement and leaves the tick unset.
// The owner and field scout use the same calculation at contact or release.
function resolveHit(
  member: Member,
  tick: number | undefined,
  blow: number,
  choice = weapon(member),
) {
  const items: Item[] = [];
  const charm = member.loot?.find((p) => p.state === "worn" && p.item.base === "charm");
  if (charm) items.push(charm.item);
  if (choice && weaponStyle(choice) === styleOf(member)) items.push(choice.item);
  if (!items.length) return blow;
  const mods = gearModifiers(items);
  if (!mods.length) return blow;
  const crit = tick !== undefined && rollCrit(createRng(member.identity ^ tick), mods);
  const rolled = hit({ blow, family: FULL }, { armour: 0 }, mods, false).amount - blow;
  const bonus = huntBonus(rolled);
  const amount = blow + (styleOf(member) === "Briar" ? Math.ceil(bonus / 2) : bonus);
  return amount + (crit ? Math.ceil(amount / 4) : 0);
}

export function compareWeapon(member: Member, piece: Piece, blow: number) {
  const style = weaponStyle(piece);
  if (!style) return null;
  const current = weapon(member);
  const changes = new Map<string, number>();
  for (const [part, sign] of [
    [current, -1],
    [piece, 1],
  ] as const) {
    if (!part || weaponStyle(part) !== styleOf(member)) continue;
    const base = baseOf(part.item.base)!;
    changes.set(
      "base",
      (changes.get("base") ?? 0) + sign * weaponDamage(part.item.level, base.index),
    );
    for (const roll of part.item.lines)
      changes.set(roll.line, (changes.get(roll.line) ?? 0) + sign * roll.value);
  }
  return {
    style,
    matches: style === styleOf(member),
    current: current?.id,
    recoveryBefore: recoveryGain(member),
    recoveryAfter: recoveryGain(member, piece),
    holdBefore: holdTicks(member),
    holdAfter: holdTicks(member, piece),
    before: resolveHit(member, undefined, blow),
    after: resolveHit(member, undefined, blow, piece),
    changes: [...changes]
      .filter(([, delta]) => delta)
      .map(
        ([stat, delta]) =>
          (delta > 0 ? "+" : "") + delta + (stat === "crit" ? "%" : "") + " " + stat,
      ),
  };
}
export function stagger(member: Member, ticks: number, element: Element) {
  const defence = gearDefence(worn(member).map((p) => p.item));
  const protection =
    Math.ceil(defence.armour / 30) + Math.ceil((defence.resist?.[element] ?? 0) / 1000);
  return Math.max(3, ticks - protection);
}
export function describe(piece: Piece) {
  return {
    id: piece.id,
    state: piece.state,
    name: itemName(piece.item),
    rarity: piece.item.rarity,
    level: piece.item.level,
    lines: piece.item.lines.map((roll) =>
      roll.line === "fortune" ? `+${roll.value}% rare drops T${roll.tier}` : lineText(roll),
    ),
  };
}
