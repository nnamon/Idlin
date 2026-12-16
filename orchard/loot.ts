import { type Element, FULL, hit, rollCrit } from "../packages/sim/src/hit.ts";
import {
  baseOf,
  gearDefence,
  gearModifiers,
  type Item,
  itemName,
  lineText,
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
type Member = { name: string; identity: number; loot?: Piece[] };
type Town = {
  crew: Member[];
  nextLoot?: number;
  journeys: number;
  phase: string;
  expedition?: unknown;
};
const slots = ["padded_coat", "charm"] as const;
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
export function validate(town: Town) {
  const ids = new Set<number>();
  const bags = new Set<Piece[]>();
  const next = town.nextLoot === undefined ? 1 : town.nextLoot;
  if (!Number.isSafeInteger(next) || next < 1 || next >= Number.MAX_SAFE_INTEGER)
    throw Error("Invalid item sequence");
  for (const member of town.crew) {
    if (member.loot === undefined) continue;
    if (!Array.isArray(member.loot) || member.loot.length > capacity || bags.has(member.loot))
      throw Error("Invalid equipment");
    bags.add(member.loot);
    const equipped = new Set<string>();
    for (const piece of member.loot) {
      const item = readItem(piece?.item);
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
        !slots.some((base) => base === item.base) ||
        item.rarity === "unique" ||
        item.lines.some((line) => !allowed.has(line.line))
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
  const base = baseOf(slots[nextInt(rng, slots.length)]!)!;
  const fortune =
    worn(member)
      .flatMap((p) => p.item.lines)
      .find((r) => r.line === "fortune")?.value ?? 0;
  const rare = nextInt(rng, 10000) < 25 * (100 + fortune);
  const item = rollItem(rng, base, 1 + town.journeys, rare ? "rare" : "magic", allowed);
  pieces.push({ id, item, state: "carried" });
  town.nextLoot = id + 1;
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

export function strike(member: Member, tick: number, blow: number) {
  const charm = worn(member).find((p) => p.item.base === "charm");
  if (!charm) return blow;
  const mods = gearModifiers([charm.item]);
  if (!mods.length) return blow;
  const crit = rollCrit(createRng(member.identity ^ tick), mods);
  return hit({ blow, family: FULL }, { armour: 0 }, mods, crit).amount;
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
