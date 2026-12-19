import {
  critChance,
  type Element,
  FULL,
  hit,
  rollCrit,
  weaponDamage,
} from "../packages/sim/src/hit.ts";
import {
  baseOf,
  familyBase,
  gearDefence,
  gearModifiers,
  type Item,
  type ItemLine,
  itemName,
  lineOf,
  lineText,
  MAX_ITEM_LEVEL,
  readItem,
  rollItem,
  tiersAt,
  WORST_TIER,
} from "../packages/sim/src/items.ts";
import { createRng, nextInt } from "../packages/sim/src/rng.ts";
import * as court from "./court.ts";
import { sites } from "./destinations.ts";
import * as glass from "./glass.ts";
import * as jewels from "./jewels.ts";
import * as programs from "./programs.ts";
import { engineeringLevel, haulingLevel, packLevel, silverLevel } from "./progression.ts";

// A piece has one owner (the containing citizen) and one location.
export type Piece = {
  id: number;
  item: Item | Mantle | court.Weaving | jewels.Jewel | glass.Glass;
  state: "carried" | "stored" | "worn" | "stashed";
  offer?: string;
  plain?: true;
};
type Member = court.Client & {
  name: string;
  identity: number;
  readyGear?: number;
  fighting?: unknown;
  booking?: unknown;
  settingTrip?: unknown;
  inlay: number;
  grip: boolean;
  harness?: boolean;
  mantle?: number;

  rescue?: { lostGear?: unknown };
  style?: string;
  basinStyle?: string;
};
type Town = {
  stores?: Record<string, number>;
  crew: Member[];
  nextLoot?: number;
  nextRoll?: number;
  kitVersion?: number;
  commission?: { maker: object; client: object } | null;
  tailored?: number;
  woven?: number;
  jeweled?: number;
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
export const stashCapacity = 12;
export function worn(member: Member) {
  return member.loot?.filter((piece) => piece.state === "worn") ?? [];
}
type Mantle = {
  base: "tawny_mantle" | "silver_mantle";
  rarity: "tailored";
  lines: [];
  level?: never;
  unique?: never;
};
function cloth(rank: number): Mantle {
  if (rank !== 1 && rank !== 2) throw Error("Invalid mantle rank");
  return { base: rank === 2 ? "silver_mantle" : "tawny_mantle", rarity: "tailored", lines: [] };
}
export function rank(piece: Piece) {
  return piece.item.base === "silver_mantle" ? 2 : piece.item.base === "tawny_mantle" ? 1 : 0;
}
function isRolled(item: Piece["item"]): item is Item {
  return (
    item.rarity !== "glass" &&
    item.rarity !== "guard" &&
    item.rarity !== "court" &&
    item.rarity !== "tailored"
  );
}
function title(item: Piece["item"]) {
  if (item.rarity === "glass") return glass.name(item);
  if (item.rarity === "guard") return jewels.name(item);
  if (item.rarity === "court") return court.name(item.base);
  return item.rarity === "tailored"
    ? item.base === "silver_mantle"
      ? "Silver mantle"
      : "Tawny mantle"
    : itemName(item);
}
function kind(item: Piece["item"]) {
  return isRolled(item) ? "hunt" : item.rarity;
}
function slotOf(piece: Piece) {
  const item = piece.item;
  switch (kind(item)) {
    case "glass":
      return "glass";
    case "guard":
      return "jewel";
    case "court":
      return item.base;
    case "tailored":
      return "shoulder";
    case "hunt":
      return item.unique === "reel" ? "tool" : baseOf(item.base)!.slot;
  }
}
export function shoulder(member: Member) {
  return member.loot?.find((p) => p.state === "worn" && rank(p));
}
function project(member: Member) {
  const piece = shoulder(member);
  if (piece || member.mantle) member.mantle = piece ? rank(piece) : 0;
}
// One shoulder fitting can accompany a full hunt bag, including during
// conversion. Additional mantles use ordinary places. Gifts need free space.
const places = {
  hunt: { bag: true, gift: true },
  tailored: { bag: true, gift: true },
  court: { bag: false, gift: true },
  guard: { bag: false, gift: false },
  glass: { bag: false, gift: false },
} as const;
function bagCount(pieces: Piece[]) {
  return pieces.filter((p) => p.state !== "stashed" && places[kind(p.item)].bag).length;
}
export function load(pieces: Piece[]) {
  return bagCount(pieces) - Number(pieces.some((p) => kind(p.item) === "tailored"));
}
function tailor(town: Town, member: Member, tier: number) {
  const id = town.nextLoot ?? 1;
  const piece: Piece = { id, item: cloth(tier), state: "worn" };
  town.nextLoot = id + 1;
  town.tailored = (town.tailored ?? 0) + 1;
  member.loot ??= [];
  member.loot.push(piece);
  project(member);
  return piece;
}
type Customer = Member & { fur?: number; stash: number };
export function canFit(member: Customer) {
  return (
    !!member.fur &&
    member.fur > (member.mantle ?? 0) &&
    !!(member.mantle || member.stash) &&
    bagCount(member.loot ?? []) <= capacity + Number(!!member.mantle)
  );
}
export function fitMantle(town: Town & { setGlass: number }, member: Customer) {
  if (!canFit(member)) return false;
  const worn = shoulder(member);
  if (worn) {
    worn.item = cloth(member.fur!);
    project(member);
  } else {
    tailor(town, member, member.fur!);
    member.stash--;
    town.setGlass++;
  }
  member.fur = 0;
  return true;
}
type Scout = Member & { lostKit?: Record<string, number>; casualties?: number };
export function restoreMantles(town: Town & { expedition?: { crew: Scout[] } }) {
  const legacy = town.tailored === undefined;
  for (const [i, member] of town.crew.entries()) {
    const scout = town.expedition?.crew[i];
    if (legacy && member.mantle) {
      const piece = tailor(town, member, member.mantle);
      if (scout?.lostKit) {
        const label = title(piece.item);
        if (scout.lostKit[label] !== 1) throw Error("Invalid mantle loss");
        delete scout.lostKit[label];
        scout.lostKit["#" + piece.id + " " + label] = 1;
      } else if (scout) {
        scout.loot ??= [];
        scout.loot.push(piece);
      }
    }
    for (const actor of [member, scout]) {
      if (!actor) continue;
      const piece = shoulder(actor);
      if ((actor.mantle ?? 0) !== (piece ? rank(piece) : 0)) throw Error("Invalid worn mantle");
    }
  }
}
const uniqueLevel = 10;
const fortuneLine = new Set(["fortune"]);
export function rattles(member: Member) {
  return (
    member.loot?.some(
      (p) => p.state === "worn" && p.item.rarity === "unique" && p.item.unique === "rattle",
    ) ?? false
  );
}
function huntItem(item: Item) {
  if (item.rarity === "unique") {
    if (item.level < uniqueLevel) return false;
    if (item.unique === "reel")
      return item.base === "field_reel" && item.lines[0]?.line.endsWith("_res");
    if (item.unique === "rattle") return item.base === "charm" && item.lines[0]?.line === "fortune";
    if (item.unique === "hoist" || item.unique === "buckram")
      return item.base === "padded_coat" && allowed.has(item.lines[0]!.line);
    if (item.unique !== "kestrel" && item.unique !== "blot" && item.unique !== "bindweed")
      return false;
  }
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
export function validate(town: Town, frame = false) {
  const ids = new Set<number>();
  const bags = new Set<Piece[]>();
  const next = town.nextLoot === undefined ? 1 : town.nextLoot;
  if (!Number.isSafeInteger(next) || next < 1 || next >= Number.MAX_SAFE_INTEGER)
    throw Error("Invalid item sequence");
  let issued = town.jeweled === undefined ? 0 : town.jeweled;
  if (!Number.isSafeInteger(issued) || issued < 0) throw Error("Invalid jewel sequence");
  let woven = town.woven === undefined ? 0 : town.woven;
  let remaining = town.tailored === undefined ? 0 : town.tailored;
  if (!Number.isSafeInteger(woven) || woven < 0 || woven + remaining + issued >= next)
    throw Error("Invalid tailored sequence");
  if (!Number.isSafeInteger(remaining) || remaining < 0 || remaining >= next)
    throw Error("Invalid tailored sequence");
  // Older owners numbered every award but seeded only hunt drops.
  const expected = next - remaining - woven - issued;
  const kits = town.kitVersion !== undefined;
  if (kits && town.kitVersion !== 1) throw Error("Invalid glass kit version");
  if (frame && town.nextRoll !== undefined) throw Error("Private hunt sequence");
  const roll = town.nextRoll ?? expected;
  if (
    kits && !frame
      ? !Number.isSafeInteger(town.nextRoll) || roll < 1 || roll >= expected
      : town.nextRoll !== undefined && town.nextRoll !== expected
  )
    throw Error("Invalid hunt sequence");
  let rolls = roll - 1;
  let kitLimit = kits ? expected - (frame ? 1 : roll) : 0;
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
    if (member.readyGear !== undefined && (frame || !canReady(town, member, member.readyGear)))
      throw Error("Invalid ready gear");
    if (member.loot === undefined) {
      if (kits && (member.inlay || member.grip)) throw Error("Missing glass kit");
      continue;
    }
    if (
      !Array.isArray(member.loot) ||
      member.loot.length > capacity + stashCapacity + 7 ||
      bags.has(member.loot)
    )
      throw Error("Invalid equipment");
    bags.add(member.loot);
    let hasKit = false;
    const equipped = new Set<string>();
    const commissions = new Set<string>();
    const clasps = new Set<string>();
    for (const piece of member.loot) {
      const raw = piece?.item;
      if (raw?.rarity === "glass") {
        if (hasKit || --kitLimit < 0 || (frame && --rolls < 0))
          throw Error("Invalid glass ownership");
        glass.validate(piece, member);
        hasKit = true;
      }
      const tailored = raw?.rarity === "tailored";
      if (
        tailored &&
        (!rank(piece) ||
          --remaining < 0 ||
          piece.state === "carried" ||
          !Array.isArray(raw.lines) ||
          raw.lines.length ||
          raw.level !== undefined ||
          raw.unique !== undefined)
      )
        throw Error("Invalid tailored equipment");
      if (raw?.rarity === "guard") {
        jewels.validate(raw, town.crew);
        if (--issued < 0 || piece.state === "carried" || clasps.has(raw.kind))
          throw Error("Invalid jewel ownership");
        clasps.add(raw.kind);
      }
      if (raw?.rarity === "court") {
        if (
          --woven < 0 ||
          (raw.base !== "sash" && raw.base !== "laurel") ||
          commissions.has(raw.base) ||
          piece.state === "carried" ||
          !Array.isArray(raw.lines) ||
          raw.lines.length ||
          raw.level !== undefined ||
          raw.unique !== undefined ||
          !Number.isSafeInteger(raw.at) ||
          !town.crew.some((m) => m.name === raw.maker)
        )
          throw Error("Invalid court equipment");
        commissions.add(raw.base);
      }
      const item =
        raw?.rarity === "glass" || raw?.rarity === "court" || raw?.rarity === "guard"
          ? raw
          : tailored
            ? cloth(rank(piece))
            : readItem(raw, true);
      if (
        !item ||
        (piece.plain !== undefined && (piece.plain !== true || item.rarity !== "magic")) ||
        !Number.isSafeInteger(piece.id) ||
        piece.id < 1 ||
        piece.id >= next ||
        ids.has(piece.id) ||
        (piece.offer !== undefined &&
          (town.phase !== "travel" ||
            town.expedition ||
            piece.state !== "stored" ||
            !town.crew.some((other) => other !== member && other.name === piece.offer))) ||
        (piece.state === "stashed"
          ? !isRolled(item)
          : !["stored", "carried", "worn"].includes(piece.state)) ||
        (piece.state === "carried" && (town.phase === "travel" || town.phase === "unloading")) ||
        (isRolled(item) && !huntItem(item))
      )
        throw Error("Invalid hunt reward");
      if (isRolled(item) && --rolls < 0) throw Error("Invalid hunt sequence");
      piece.item = item;
      ids.add(piece.id);
      if (piece.state === "worn") {
        const slot = slotOf(piece);
        if (equipped.has(slot)) throw Error("Duplicate equipment slot");
        equipped.add(slot);
      }
    }
    if (kits && !hasKit && (member.inlay || member.grip)) throw Error("Missing glass kit");
    if (load(member.loot) > capacity || stashed(member.loot) > stashCapacity)
      throw Error("Invalid equipment capacity");
  }
  if (!frame && town.nextRoll === undefined && expected > 1) town.nextRoll = expected;
}

export function drop(
  town: Town,
  member: Member,
  rattled = false,
  source: "hunt" | "titan" | "edge" = "hunt",
) {
  member.loot ??= [];
  const pieces = member.loot;
  if (source === "edge" && pieces.some((p) => isRolled(p.item))) return;
  const overflow = load(pieces) >= capacity;
  if (overflow && (source !== "titan" || stashed(pieces) >= stashCapacity)) return;
  const id = town.nextLoot ?? 1;
  const rollNumber = town.nextRoll ?? 1;
  const seed = member.identity ^ Math.imul(rollNumber, 0x9e3779b9);
  const rng = createRng(seed);
  const slot = slots[nextInt(rng, slots.length)]!;
  const fortune =
    worn(member)
      .flatMap((p) => p.item.lines)
      .find((r) => r.line === "fortune")?.value ?? 0;
  const rarity = nextInt(rng, 10000);
  const threshold = 25 * (100 + fortune);
  // The party bonus cannot change a unique, weapon family or subsequent roll.
  const rare =
    source !== "edge" &&
    (rarity < threshold || (rattled && nextInt(createRng(~seed), 10000) < threshold));
  const level = Math.min(MAX_ITEM_LEVEL, 1 + town.journeys);
  // Half the weapon rolls favour the current style. The other half
  // draw from all four families, including pieces to trade.
  const unique = source !== "edge" && level >= uniqueLevel;
  const blot = unique && rarity < 100;
  const rattle = unique && rarity >= 100 && rarity < 200;
  const roll = !blot && slot === "weapon" ? nextInt(rng, 8) : 0;
  const family =
    roll < 4
      ? (families.find((f) => styles[f] === styleOf(member)) ?? "blade")
      : families[roll - 4]!;
  const base = rattle
    ? baseOf("charm")!
    : blot
      ? familyBase("blade", level)
      : slot === "weapon"
        ? familyBase(family, level)
        : baseOf(slot)!;
  const item: Item =
    blot || rattle
      ? {
          base: base.id,
          level,
          rarity: "unique",
          unique: rattle ? "rattle" : "blot",
          lines: rollItem(
            rng,
            base,
            level,
            "magic",
            rattle ? fortuneLine : attackLines,
          ).lines.slice(0, 1),
        }
      : rollItem(
          rng,
          base,
          level,
          rare ? "rare" : "magic",
          slot === "weapon" ? attackLines : allowed,
        );
  pieces.push({
    id,
    item,
    state: overflow ? "stashed" : "carried",
    ...(item.rarity === "magic" ? { plain: true as const } : {}),
  });
  town.nextLoot = id + 1;
  town.nextRoll = rollNumber + 1;
  return rare;
}

export function bank(member: Member) {
  for (const piece of member.loot ?? []) if (piece.state === "carried") piece.state = "stored";
}
export function lose(member: Member, state: "carried" | "worn") {
  const lost: Record<string, number> = {};
  const losesJewel =
    state === "worn" && member.loot?.some((p) => p.item.rarity === "guard" && p.state === "worn");
  const losesMantle = state === "worn" && shoulder(member);
  if (member.loot)
    member.loot = member.loot.filter((piece) => {
      if (piece.state !== state) return true;
      if (piece.item.rarity === "glass") glass.project(member);
      if (piece.item.rarity === "court") delete member[piece.item.base];
      lost["#" + piece.id + " " + title(piece.item)] = 1;
      return false;
    });
  if (losesMantle) project(member);
  if (losesJewel) jewels.project(member);
  return lost;
}

export function giftCount(pieces: Piece[]) {
  return pieces.filter((p) => p.state !== "stashed" && places[kind(p.item)].gift).length;
}
export function giftsFull(pieces: Piece[], piece: Piece) {
  return places[kind(piece.item)].gift && giftCount(pieces) >= capacity;
}
export function canReceive(member: Member, piece: Piece) {
  const item = piece.item;
  if (item.rarity === "glass") return false;
  if (item.rarity === "guard")
    return !member.loot?.some((p) => p.item.rarity === "guard" && p.item.kind === item.kind);
  return !court.reserved(member, piece) && !giftsFull(member.loot ?? [], piece);
}

export function stashed(pieces: Piece[]) {
  return pieces.filter((p) => p.state === "stashed").length;
}

export function transfer(pieces: Piece[], piece: Piece) {
  if (!isRolled(piece.item) || piece.offer) return;
  if (piece.state === "stored" && stashed(pieces) < stashCapacity) return "stash";
  if (piece.state === "stashed" && load(pieces) < capacity) return "take";
}

// Old saves cannot distinguish natural rolls from crafted lines. Leave them in the bag.
export function packSpare(
  member: programs.Actor & { loot?: Piece[]; readyGear?: number; xp?: { hauling?: number } },
  tick: number,
) {
  if (!member.plans?.some((plan) => plan.context === "pack")) return;
  const pieces = member.loot ?? [];
  const level = haulingLevel(member);
  const spare = pieces
    .filter((p) => p.plain && p.id !== member.readyGear && transfer(pieces, p) === "stash")
    .sort((a, b) => a.id - b.id)[0];
  const choice = programs.decide(
    member,
    "pack",
    tick,
    { level, bag: load(pieces), room: stashCapacity - stashed(pieces) },
    () => level >= packLevel && !!spare,
  );
  if (choice === "stash" && spare) {
    spare.state = "stashed";
    programs.applied(member, "pack", "stash #" + spare.id);
  } else programs.applied(member, "pack", "default");
}

function rollUnit(line: string) {
  return line.endsWith("_res") || ["armour", "crit", "fortune"].includes(line) ? "%" : "";
}
function rollText(roll: ItemLine) {
  return roll.line === "fortune" ? `+${roll.value}% rare drops T${roll.tier}` : lineText(roll);
}
type Smith = { xp?: { engineering?: number } };
export const silverCost = 4;
export function tempering(piece: Piece, index: number, smith?: Smith) {
  const { item } = piece;
  if (piece.state !== "stored" || piece.offer || !isRolled(item) || item.unique) return;
  const roll = item.lines[index - 1];
  if (!roll) return;
  const tiers = lineOf(roll.line)?.tiers;
  const at = WORST_TIER - roll.tier;
  const range = tiers?.[at];
  if (!range) return;
  const step = roll.value === range[1];
  const next = tiers?.[at + 1];
  if (step && (!next || at + 1 >= tiersAt(item.level))) return;
  if (smith && (!step || engineeringLevel(smith) < silverLevel)) return;
  const improved =
    step && next
      ? { ...roll, tier: roll.tier - 1, value: next[smith ? 1 : 0] }
      : { ...roll, value: roll.value + 1 };
  return {
    cost: step ? 3 : 1,
    before: rollText(roll),
    after: `+${improved.value}${rollUnit(roll.line)} T${improved.tier}`,
    item: { ...item, lines: item.lines.map((line, i) => (i === index - 1 ? improved : line)) },
  };
}

export function silverReady(stores?: Record<string, number>) {
  return (stores?.Silver ?? 0) >= silverCost && (stores?.Salt ?? 0) >= silverCost;
}
export function temper(
  town: Town & { setGlass: number; stores?: Record<string, number> },
  member: Customer & Smith,
  command: string,
) {
  const match = /^temper ([1-9][0-9]*) ([1-9])( silver)?$/.exec(command);
  if (!match || glass.locked(town, member)) return false;
  const piece = member.loot?.find((p) => p.id === Number(match[1]));
  if (!piece) return false;
  const recipe = tempering(piece, Number(match[2]), match[3] ? member : undefined);
  if (!recipe || !(member.stash >= recipe.cost)) return false;
  if (match[3]) {
    const { stores } = town;
    if (!stores || !silverReady(stores)) return false;
    stores.Silver! -= silverCost;
    stores.Salt! -= silverCost;
  }
  member.stash -= recipe.cost;
  town.setGlass += recipe.cost;
  delete piece.plain;
  piece.item = recipe.item;
  return true;
}

export const bindHold = 18;
export const buckramGain = 3;
export function trailStagger(member: Member, ticks: number, element: Element) {
  const stiff = worn(member).some((p) => p.item.unique === "buckram");
  return stagger(member, ticks - (stiff ? buckramGain : 0), element);
}
const rigGlass = 3;
export const reelTicks = 14;
export function gatherTicks(member: Pick<Member, "loot">) {
  return member.loot?.some((p) => p.state === "worn" && p.item.unique === "reel") ? reelTicks : 26;
}
export const coverDamage = 6;
export const coverEffect =
  "Bow · +" + coverDamage + " when a Basin foe targets another fighter at release.";
export function cover(
  member: Member & { site: object; state: string },
  target?: { site: object; state: string } | null,
) {
  if (!target || target === member || target.state !== "fight" || target.site !== member.site)
    return 0;
  return activeWeapon(member)?.item.unique === "kestrel" ? coverDamage : 0;
}
const rigging = {
  fletch: {
    unique: "kestrel",
    name: "Kestrel",
    materials: { Flax: 4, Salt: 6 },
    effect: coverEffect,
  },
  reel: {
    unique: "reel",
    name: "Field reel",
    materials: { Tin: 4, Flax: 6 },
    effect: "Tool · Gather in " + reelTicks + " ticks instead of 26.",
  },
  starch: {
    unique: "buckram",
    name: "Buckram",
    materials: { Flour: 8, Wool: 2 },
    effect: "Trail stagger −" + buckramGain + " ticks (min 3).",
  },
  hoist: {
    unique: "hoist",
    name: "Hoist",
    materials: { Hemp: 4, Wool: 2 },
    effect: "Survive one lethal Basin hit at 1 HP.",
  },
  bind: {
    unique: "bindweed",
    name: "Bindweed",
    materials: { Reeds: 4, Copper: 2 },
    effect: "Briar · Hold a charge for " + bindHold + " ticks.",
  },
};
type Supplies = {
  stores?: Record<string, number>;
  expedition?: { sites: { name: string; banked: number }[]; mill: { banked: number } };
};
function stockReply(town: Supplies, glass: number, message: string) {
  if (message === "!stock") return programs.help("stock");
  const key = message.slice(7).toLowerCase().replaceAll(" ", "-");
  const { stores, expedition: field } = town;
  const stored = (name: string) => stores?.[name] ?? 0;
  const banked = (name: string) =>
    name === "Flour"
      ? (field?.mill.banked ?? 0)
      : (field?.sites.find((site) => site.name === name)?.banked ?? 0);
  if (Object.hasOwn(rigging, key)) {
    const recipe = rigging[key as keyof typeof rigging];
    const lines = [recipe.name, "Your glass " + glass + "/" + rigGlass];
    let suggestion = "";
    for (const [name, cost] of Object.entries(recipe.materials)) {
      const pending = banked(name);
      if (!suggestion && programs.stockTotal(stores, name, pending) < cost) {
        const site = sites.find((s) => s.name === name);
        suggestion =
          key === "hoist"
            ? "On hunts, boarding or travel, !salvage N destroys a spare drop for 4 Hemp and 2 Wool"
            : site
              ? "Try !rule site " + site.id + " if stock<" + cost
              : "Gather Barley and send !mill";
      }
      lines.push(
        name + " " + stored(name) + "/" + cost + (pending ? " (+" + pending + " banked)" : ""),
      );
    }
    if (suggestion) lines.push(suggestion);
    return { accepted: true, hint: lines.join(" · ") };
  }
  const name = key === "flour" ? "Flour" : sites.find((site) => site.id === key)?.name;
  if (!name) return { accepted: false, hint: "Unknown material or recipe. Try !help stock." };
  const pending = banked(name);
  const total = programs.stockTotal(stores, name, pending);
  return {
    accepted: true,
    hint:
      name +
      " · " +
      stored(name) +
      " stored" +
      (field ? " + " + pending + " banked · " + total + " before settlement" : ""),
  };
}

export function fittings(piece: Piece, starch = false) {
  const { item } = piece;
  if (
    piece.state !== "stored" ||
    piece.offer ||
    !isRolled(item) ||
    item.rarity !== "magic" ||
    item.level < uniqueLevel
  )
    return [];
  if (starch && item.base !== "padded_coat") return [];
  const family = baseOf(item.base)?.family;
  const verb =
    item.base === "charm"
      ? "reel"
      : item.base === "padded_coat"
        ? starch
          ? "starch"
          : "hoist"
        : family === "bow"
          ? "fletch"
          : family === "briar"
            ? "bind"
            : null;
  if (!verb) return [];
  return item.lines.flatMap((line, i) =>
    verb === "reel" && !line.line.endsWith("_res")
      ? []
      : {
          index: i + 1,
          verb,
          command: verb + " " + piece.id + " keep " + (i + 1),
          keep: rollText(line),
          lose: item.lines[1 - i] && rollText(item.lines[1 - i]!),
          ...rigging[verb],
          glass: rigGlass,
          item: {
            ...item,
            base: verb === "reel" ? "field_reel" : item.base,
            rarity: "unique",
            unique: rigging[verb].unique,
            lines: [line],
          } as Item,
        },
  );
}
export function rig(
  town: Town & { stores?: Record<string, number>; setGlass: number },
  member: Customer,
  command: string,
) {
  const match = /^(?:hoist|bind|starch|reel|fletch) ([1-9][0-9]*) keep [12]$/.exec(command);
  if (!match || glass.locked(town, member, command.startsWith("hoist "))) return false;
  const piece = member.loot?.find((p) => p.id === Number(match[1]));
  if (!piece || piece.id === member.readyGear) return false;
  const recipe = fittings(piece, command.startsWith("starch ")).find((r) => r.command === command);
  const { stores } = town;
  if (
    !recipe ||
    !stores ||
    !(
      member.stash >= recipe.glass &&
      Object.entries(recipe.materials).every(([name, n]) => (stores[name] ?? 0) >= n)
    )
  )
    return false;
  member.stash -= recipe.glass;
  town.setGlass += recipe.glass;
  for (const [name, n] of Object.entries(recipe.materials)) stores[name]! -= n;
  delete piece.plain;
  piece.item = recipe.item;
  return true;
}

export function tearHoist(scout: { loot?: Piece[] }) {
  const coat = scout.loot?.find(
    (p) => p.state === "worn" && isRolled(p.item) && p.item.unique === "hoist",
  );
  if (!coat || !isRolled(coat.item)) return;
  coat.item = { ...coat.item, rarity: "magic", unique: "" };
  return coat.id;
}

const reforgeMaterials = { fire: "Copper", cold: "River glass", lightning: "Lead" };
const materialCost = 2;

export function reforging(piece: Piece, stores: Record<string, number> = {}) {
  const { item } = piece;
  if (piece.state !== "stored" || piece.offer || !isRolled(item) || item.unique) return [];
  return item.lines.flatMap((roll, i) => {
    if (!roll.line.endsWith("_res")) return [];
    return Object.entries(reforgeMaterials).flatMap(([element, material]) => {
      const line = element + "_res";
      if (item.lines.some((other) => other.line === line)) return [];
      const result = readItem(
        { ...item, lines: item.lines.map((old, index) => (index === i ? { ...old, line } : old)) },
        true,
      );
      if (!result) return [];
      return [
        {
          command: "reforge " + piece.id + " " + (i + 1) + " " + element,
          index: i + 1,
          element,
          material,
          cost: materialCost,
          stock: stores[material] ?? 0,
          from: roll.line.slice(0, -4),
          value: roll.value,
          item: result,
        },
      ];
    });
  });
}

export function reforge(
  town: Town & { stores?: Record<string, number>; setGlass: number },
  member: Customer,
  command: string,
) {
  const match = /^reforge ([1-9][0-9]*) [1-9] (fire|cold|lightning)$/.exec(command);
  if (!match || !town.stores || !(member.stash >= 1) || glass.locked(town, member)) return false;
  const piece = member.loot?.find((p) => p.id === Number(match[1]));
  if (!piece) return false;
  const recipe = reforging(piece, town.stores).find((r) => r.command === command);
  if (!recipe || !(recipe.stock >= recipe.cost)) return false;
  town.stores[recipe.material] = recipe.stock - recipe.cost;
  member.stash--;
  town.setGlass++;
  delete piece.plain;
  piece.item = recipe.item;
  return true;
}

function canReady(town: Town, member: Member, id: number) {
  if (town.expedition || (town.phase !== "landing" && town.phase !== "boarding")) return false;
  const piece = member.loot?.find((p) => p.id === id);
  if (!piece || piece.offer || !isRolled(piece.item)) return false;
  return (
    piece.state === "stored" ||
    (piece.state === "stashed" && worn(member).some((p) => slotOf(p) === slotOf(piece)))
  );
}

// Swap locations so even a full bag can take a replacement from the stash.
export function dressForDeparture(member: Member) {
  if (member.readyGear === undefined) return;
  const piece = member.loot?.find((p) => p.id === member.readyGear);
  delete member.readyGear;
  if (!piece) return;
  const old = worn(member).find((p) => slotOf(p) === slotOf(piece));
  if (old) old.state = piece.state;
  else if (piece.state === "stashed") return;
  piece.state = "worn";
}

export function order(town: Town, member: Member, command: string) {
  if (command === "ready cancel" && member.readyGear !== undefined) {
    delete member.readyGear;
    return true;
  }
  const ready = /^ready ([1-9][0-9]*)$/.exec(command);
  if (ready) {
    const id = Number(ready[1]);
    if (!canReady(town, member, id)) return false;
    member.readyGear = id;
    return true;
  }
  const onHunt = town.phase === "landing" || town.phase === "boarding";
  if (
    town.expedition ||
    (town.phase !== "travel" && !(onHunt && /^(stash|salvage) /.test(command)))
  )
    return false;
  const accept = /^accept ([1-9][0-9]*)$/.exec(command);
  if (accept) {
    for (const donor of town.crew) {
      const bag = donor.loot;
      const piece = bag?.find((p) => p.id === Number(accept[1]) && p.offer === member.name);
      if (!bag || !piece || piece.state !== "stored") continue;
      if (!canReceive(member, piece)) return false;
      delete piece.offer;
      bag.splice(bag.indexOf(piece), 1);
      member.loot ??= [];
      member.loot.push(piece);
      if (piece.item.rarity === "guard") {
        jewels.project(member);
        jewels.project(donor);
      }
      if (piece.item.rarity === "court") {
        court.project(member, piece.item.base);
        court.project(donor, piece.item.base);
      }
      return true;
    }
    return false;
  }
  const match = /^(wear|store|give|salvage|discard|stash|take) ([1-9][0-9]*)(?: (\S+))?$/.exec(
    command,
  );
  if (!match || !member.loot) return false;
  const [, verb, serial, name] = match;
  const piece = member.loot.find((p) => p.id === Number(serial));
  if (!piece || piece.state === "carried" || (verb === "give") !== !!name) return false;
  if (verb === "salvage") {
    if (
      glass.locked(town, member, true) ||
      piece.offer ||
      member.readyGear === piece.id ||
      (piece.state !== "stored" && piece.state !== "stashed") ||
      !isRolled(piece.item)
    )
      return false;
    member.loot.splice(member.loot.indexOf(piece), 1);
    town.stores ??= {};
    for (const [name, n] of Object.entries(rigging.hoist.materials))
      town.stores[name] = (town.stores[name] ?? 0) + n;
    return true;
  }
  if (verb === "stash" || verb === "take") {
    if (member.readyGear === piece.id || transfer(member.loot, piece) !== verb) return false;
    piece.state = verb === "stash" ? "stashed" : "stored";
    return true;
  }
  if (piece.state === "stashed") return false;
  if (piece.item.rarity === "glass") {
    if (glass.locked(town, member)) return false;
    if (verb === "store" && piece.state === "worn") {
      piece.state = "stored";
      glass.project(member);
    } else if (verb === "wear" && piece.state === "stored") {
      piece.state = "worn";
      glass.project(member, piece.item);
    } else return false;
    return true;
  }
  if (piece.item.rarity === "guard" && (verb === "wear" || verb === "store")) {
    if (jewels.locked(member) || piece.state !== (verb === "wear" ? "stored" : "worn"))
      return false;
    jewels.setWorn(member, verb === "wear" ? piece.item.kind : null);
    return true;
  }
  if (verb === "store") {
    if (piece.state !== "worn") return false;
    piece.state = "stored";
  } else {
    if (piece.state !== "stored") return false;
    if (verb === "wear") {
      delete piece.offer;
      const slot = slotOf(piece);
      for (const other of worn(member)) if (slotOf(other) === slot) other.state = "stored";
      piece.state = "worn";
    } else {
      if (verb === "give") {
        const recipient = town.crew.find((m) => m.name === name);
        if (!recipient || recipient === member || !canReceive(recipient, piece)) return false;
        piece.offer = recipient.name;
        return true;
      }
      member.loot.splice(member.loot.indexOf(piece), 1);
    }
  }
  project(member);
  if (piece.item.rarity === "guard") jewels.project(member);
  if (piece.item.rarity === "court") court.project(member, piece.item.base);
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
export function validShot(shot: { crit?: true; style?: string; span?: number; hold?: number }) {
  return (
    !!shot &&
    typeof shot === "object" &&
    !Array.isArray(shot) &&
    (shot.crit === undefined || shot.crit === true) &&
    (shot.span === undefined || (shot.style === "Musket" && [0, 1, 2].includes(shot.span))) &&
    (shot.hold === undefined ||
      (shot.style === "Briar" && (shot.hold === bindHold || holds.some((n) => n === shot.hold))))
  );
}
export function holdTicks(member: Member, piece = weapon(member)) {
  if (styleOf(member) !== "Briar" || !piece || weaponStyle(piece) !== "Briar") return 5;
  if (piece.item.unique === "bindweed") return bindHold;
  return holds[baseOf(piece.item.base)!.index];
}

export function strike(member: Member, tick: number, blow: number) {
  return resolveHit(member, tick, blow).damage;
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
export function weapon(member: Pick<Member, "loot">) {
  return member.loot?.find((p) => p.state === "worn" && weaponStyle(p));
}
export function activeWeapon(member: Member) {
  const piece = weapon(member);
  return piece && weaponStyle(piece) === styleOf(member) ? piece : undefined;
}

export function blotBurst(member: Member, health: number) {
  const item = activeWeapon(member)?.item;
  return item?.rarity === "unique" && item.unique === "blot" ? Math.floor(health / 2) : 0;
}

// An inventory comparison supplies a replacement and leaves the tick unset.
// The owner and field scout use the same calculation at contact or release.
export function resolveHit(
  member: Member,
  tick: number | undefined,
  blow: number,
  choice = weapon(member),
) {
  const items: Item[] = [];
  const charm = member.loot?.find((p) => p.state === "worn" && p.item.base === "charm");
  if (charm && isRolled(charm.item)) items.push(charm.item);
  if (choice && isRolled(choice.item) && weaponStyle(choice) === styleOf(member))
    items.push(choice.item);
  if (!items.length) return { damage: blow, crit: false, chance: 0 };
  const mods = gearModifiers(items);
  if (!mods.length) return { damage: blow, crit: false, chance: 0 };
  const crit = tick !== undefined && rollCrit(createRng(member.identity ^ tick), mods);
  const rolled = hit({ blow, family: FULL }, { armour: 0 }, mods, false).amount - blow;
  const bonus = huntBonus(rolled);
  const amount = blow + (styleOf(member) === "Briar" ? Math.ceil(bonus / 2) : bonus);
  return {
    damage: amount + (crit ? Math.ceil(amount / 4) : 0),
    crit,
    chance: critChance(mods) / 100,
  };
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
    if (!part || !isRolled(part.item) || weaponStyle(part) !== styleOf(member)) continue;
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
    before: resolveHit(member, undefined, blow).damage,
    after: resolveHit(member, undefined, blow, piece).damage,
    changes: [...changes]
      .filter(([, delta]) => delta)
      .map(
        ([stat, delta]) =>
          (delta > 0 ? "+" : "") + delta + (stat === "crit" ? "%" : "") + " " + stat,
      ),
  };
}
export function stagger(member: Member, ticks: number, element: Element) {
  const defence = gearDefence(worn(member).flatMap((p) => (isRolled(p.item) ? [p.item] : [])));
  const protection =
    Math.ceil(defence.armour / 30) + Math.ceil((defence.resist?.[element] ?? 0) / 1000);
  return Math.max(3, ticks - protection);
}
export function describe(piece: Piece) {
  return {
    id: piece.id,
    state: piece.state,
    name: title(piece.item),
    rarity: piece.item.rarity,
    level: piece.item.level,
    lines: rank(piece)
      ? ["Road stagger −" + 2 * rank(piece) + " ticks", "Boar knock-down 12 → 7 ticks"]
      : piece.item.lines.map(rollText),
  };
}

function itemAdvice(piece: Piece): string[] {
  const unique = piece.item.unique;
  if (unique === "blot") return ["Sword · Kill the first trail rank to halve the next rank’s HP"];
  if (unique === "rattle")
    return [
      "Draw the next trail charge. Finish the fight as the target to give fighters a second roll for rare loot",
    ];
  if (unique) {
    const effect = Object.values(rigging).find((recipe) => recipe.unique === unique)?.effect;
    return effect ? [effect.slice(0, -1)] : [];
  }
  const recipes = [fittings(piece), fittings(piece, true)].flatMap((options) => {
    const first = options[0];
    if (!first) return [];
    const other = options[1];
    return [
      "!" + first.command + (other ? " (or " + other.index + ")" : "") + " · !stock " + first.verb,
    ];
  });
  if (!recipes.length) return [];
  const timing = fittings(piece)[0]?.verb === "hoist" ? "Rig a coat" : "Craft during travel";
  return [timing + (piece.item.lines.length > 1 ? ". Lose the other line" : ""), ...recipes];
}

// A Basin loss clears the scout's gear before the owner's bag settles.
export function inventory(
  member: Member & { stash?: number },
  lost: boolean,
  message: string,
  town: Supplies = {},
) {
  if (/^!stock(?: |$)/.test(message)) return stockReply(town, member.stash ?? 0, message);
  const pieces = (member.loot ?? []).filter((p) => !lost || p.state !== "worn");
  const serial = /^!item ([1-9][0-9]*)$/.exec(message);
  const status = (p: Piece) =>
    p.id === member.readyGear ? "next hunt" : p.offer ? "offered" : p.state;
  const label = (p: Piece) => "#" + p.id + " " + title(p.item) + " (" + status(p) + ")";
  if (serial) {
    const piece = pieces.find((p) => p.id === Number(serial[1]));
    if (!piece) return { accepted: false, hint: "No such item in your gear. Try !bag." };
    const item = describe(piece);
    const lines = item.lines.map((line, i) => i + 1 + ". " + line);
    lines.push(...itemAdvice(piece));
    const level = isRolled(piece.item) ? [item.rarity + " Lv " + item.level] : [];
    return {
      accepted: true,
      help: [label(piece), ...level, ...lines].join(" · ") + ". Back to",
      example: "!bag",
    };
  }
  const match = /^!bag(?: ([1-9][0-9]*))?$/.exec(message);
  const page = Number(match?.[1] ?? 1);
  const pages = Math.max(1, Math.ceil(pieces.length / 3));
  if (!match || page > pages)
    return { accepted: false, hint: "Try !bag for your gear or !item followed by its number." };
  const header =
    "Bag " + load(pieces) + "/" + capacity + " · Stash " + stashed(pieces) + "/" + stashCapacity;
  if (!pieces.length)
    return { accepted: true, help: header + " · No gear yet.", example: "!help hunt" };
  pieces.sort((a, b) => a.id - b.id);
  const rows = pieces.slice((page - 1) * 3, page * 3);
  let warning = "";
  if (load(pieces) >= capacity) {
    const spare = pieces.find(
      (p) => p.state === "stored" && !p.offer && p.id !== member.readyGear && isRolled(p.item),
    );
    warning = !spare
      ? "Full. No trail drops."
      : stashed(pieces) < stashCapacity
        ? "Full. !stash " + spare.id + " frees a slot."
        : "Full. !salvage N destroys stored gear.";
  }
  const example = "!item " + rows[0]!.id;
  const pageText = (labels: string[]) =>
    [header, warning, "Page " + page + "/" + pages, ...labels].filter(Boolean).join(" · ") +
    (page < pages ? ". Next !bag " + (page + 1) : "") +
    ". Inspect with";
  let help = pageText(rows.map(label));
  if (help.length + 1 + example.length > 280)
    help = pageText(rows.map((p) => "#" + p.id + " " + status(p)));
  return { accepted: true, help, example };
}

type Stat = {
  label: string;
  value: number;
  previous: number | undefined;
  unit: string;
  tier: number | undefined;
  benefit: number;
};

const attributes: Record<string, string> = {
  physical: "Physical",
  fire: "Fire",
  cold: "Cold",
  lightning: "Lightning",
  fire_res: "Fire resist",
  cold_res: "Cold resist",
  lightning_res: "Lightning res",
  crit: "Crit bonus",
  armour: "Armour bonus",
  fortune: "Rare drops",
};

// A comparison is a hypothetical equip. It cannot consume a roll or move an offer.
export function inspection(member: Member, piece: Piece, blow: number, cycle: number) {
  const slot = slotOf(piece);
  const current = worn(member).find((p) => slotOf(p) === slot);
  const style = weaponStyle(piece);
  const inactive = !!style && style !== styleOf(member);
  const compare = !inactive && piece.state !== "worn";
  const stats: Stat[] = [];
  function row(label: string, value: number, before: number, unit = "", tier?: number) {
    const previous = compare ? before : undefined;
    const lower =
      label === "Lynx stagger" ||
      label === "Ice slow" ||
      label === "Basin stagger" ||
      label === "Cycle" ||
      label === "Stagger" ||
      label === "Knockdown";
    stats.push({
      label,
      value,
      previous,
      unit,
      tier,
      benefit: compare ? Math.sign(value - before) * (lower ? -1 : 1) : 0,
    });
  }
  if (piece.item.rarity === "glass") {
    const { edge, feet, back } = piece.item;
    if (edge) row("Hunt hit", edge, 0);
    if (feet) {
      row("Lynx stagger", -glass.brace, 0, " t");
      row("Ice slow", 1 / glass.iceRelief, 1);
    }
    if (back) row("Laden pace", glass.ladenPace - 100, 0, "%");
  } else if (piece.item.rarity === "guard") {
    const item = piece.item,
      prior = current?.item.rarity === "guard" ? current.item : undefined;
    row("Stagger", -jewels.road(item), -jewels.road(prior), " t");
    for (const kind of ["drake", "keeper"] as const) {
      const before = jewels.amber(prior, kind),
        after = jewels.amber(item, kind);
      if (before || after) row(kind === "drake" ? "Elite hit" : "Elite glass", after, before);
    }
    if (prior?.opal || item.opal)
      row("Basin stagger", -jewels.basin(item), -jewels.basin(prior), " t");
  } else if (rank(piece)) {
    row("Stagger", -2 * rank(piece), current ? -2 * rank(current) : 0, " t");
    row("Knockdown", 7, current ? 7 : 12, " t");
  } else if ((style && !inactive) || slot === "charm") {
    const proposed = {
      ...member,
      loot: [...worn(member).filter((p) => p !== current), { ...piece, state: "worn" as const }],
    };
    const before = resolveHit(member, undefined, blow);
    const after = resolveHit(proposed, undefined, blow);
    row("Hit", after.damage, before.damage);
    row("Crit", after.chance, before.chance, "%");
    if (style === "Musket")
      row("Cycle", cycle - recoveryGain(proposed), cycle - recoveryGain(member), " t");
    if (style === "Briar") row("Hold", holdTicks(proposed), holdTicks(member), " t");
  } else if (slot === "coat" && isRolled(piece.item)) {
    row(
      "Armour",
      gearDefence([piece.item]).armour,
      current && isRolled(current.item) ? gearDefence([current.item]).armour : 0,
    );
  }
  const old =
    current && !inactive && (!weaponStyle(current) || current === activeWeapon(member))
      ? current.item.lines
      : [];
  const lines = new Set([...piece.item.lines, ...old].map((r) => r.line));
  for (const line of lines) {
    const roll = piece.item.lines.find((r) => r.line === line);
    const prior = old.find((r) => r.line === line);
    const unit = rollUnit(line);
    row(attributes[line] ?? line, roll?.value ?? 0, prior?.value ?? 0, unit, roll?.tier);
  }
  return {
    stats,
    inactive,
    slot: style || slot,
    replaces: piece.state !== "worn" ? current?.id : undefined,
  };
}
