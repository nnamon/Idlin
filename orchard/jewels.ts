import { bankGuards } from "./content.ts";
import type { Piece } from "./loot.ts";

type Kind = keyof typeof bankGuards;
type Find = { kind: Kind; rank: number };
export type Jewel = Find & {
  rarity: "guard";
  base: "jewel";
  finder: string;
  amber?: true;
  opal?: true;
  lines: [];
  level?: never;
  unique?: never;
};
type Ledger = { nextLoot?: number; jeweled?: number };
type Wearer = {
  loot?: Piece[];
  jewel?: Jewel | null;
  jewels?: Partial<Record<Kind, Jewel>>;
  jewelStored?: Kind | null;
};
type Citizen = Wearer & { name: string };
type Scout = Wearer & { lostKit?: Record<string, number> };
type Party = Ledger & { crew: Citizen[]; expedition?: { crew: Scout[] } };

export function name(item: Find) {
  return bankGuards[item.kind].loot[item.rank - 1]!;
}

export function validFind(item: Find) {
  return (
    typeof item.kind === "string" &&
    Object.hasOwn(bankGuards, item.kind) &&
    (item.rank === 1 || item.rank === 2)
  );
}

export function validate(item: Jewel, crew: Citizen[]) {
  if (
    item.base !== "jewel" ||
    !validFind(item) ||
    !crew.some((m) => m.name === item.finder) ||
    !Array.isArray(item.lines) ||
    item.lines.length ||
    (item.amber !== undefined && item.amber !== true) ||
    (item.opal !== undefined && (item.opal !== true || item.amber)) ||
    Object.keys(item).some(
      (k) => !["base", "rarity", "kind", "rank", "finder", "lines", "amber", "opal"].includes(k),
    )
  )
    throw Error("Invalid jewel ownership");
}

// The bag order is also the order of the J command. The clasp and
// family index point to the items themselves, including their settings.
export function project(member: Wearer) {
  delete member.jewels;
  member.jewel = null;
  for (const piece of member.loot ?? []) {
    if (piece.item.rarity !== "guard") continue;
    member.jewels ??= {};
    member.jewels[piece.item.kind] = piece.item;
    if (piece.state === "worn") member.jewel = piece.item;
  }
  if (member.jewelStored && !member.jewels?.[member.jewelStored]) member.jewelStored = null;
}

export function setWorn(member: Wearer, kind: Kind | null) {
  member.jewelStored = kind ? null : (member.jewel?.kind ?? null);
  for (const piece of member.loot ?? []) {
    if (piece.item.rarity !== "guard") continue;
    piece.state = piece.item.kind === kind ? "worn" : "stored";
    if (piece.state === "worn") delete piece.offer;
  }
  project(member);
}

function issue(town: Ledger, member: Citizen, find: Find, worn: boolean) {
  const id = town.nextLoot ?? 1;
  if (!Number.isSafeInteger(id + 1) || id + 1 >= Number.MAX_SAFE_INTEGER)
    throw Error("Invalid item sequence");
  const item: Jewel = {
    base: "jewel",
    rarity: "guard",
    lines: [],
    finder: member.name,
    kind: find.kind,
    rank: find.rank,
  };
  const piece: Piece = { id, item, state: worn ? "worn" : "stored" };
  town.nextLoot = id + 1;
  town.jeweled = (town.jeweled ?? 0) + 1;
  member.loot ??= [];
  member.loot.push(piece);
  return piece;
}

export function bank(town: Ledger, member: Citizen & { find: Find | null }) {
  const find = member.find!;
  const existing = member.jewels?.[find.kind];
  const worn = member.jewel;
  member.find = null;
  if (existing && existing.rank >= find.rank) return false;
  if (existing) existing.rank = find.rank;
  else issue(town, member, find, false);
  if (!member.jewelStored && (!worn || (!worn.amber && !worn.opal && find.rank > worn.rank)))
    setWorn(member, find.kind);
  else project(member);
  return true;
}

// New records contain only bag pieces and the field's worn serials.
export function bind(town: Party) {
  if (town.jeweled === undefined) return;
  for (const [i, member] of town.crew.entries()) {
    const scout = town.expedition?.crew[i];
    if (member.jewel || member.jewels || scout?.jewel || scout?.jewels)
      throw Error("Duplicate jewel ownership");
    if (
      member.jewelStored != null &&
      !member.loot?.some((p) => p.item.rarity === "guard" && p.item.kind === member.jewelStored)
    )
      throw Error("Invalid jewel selection");
    if (member.loot?.some((p) => p.item.rarity === "guard")) project(member);
    if (scout) {
      const clasp = scout.loot?.find((p) => p.item.rarity === "guard");
      if (clasp?.item.rarity === "guard") scout.jewel = clasp.item;
    }
  }
}

// Legacy records have already passed owner, selection and loss checks.
// Append in crew and discovery order after mantle and court conversion.
export function migrate(town: Party) {
  if (town.jeweled !== undefined) return;
  for (const [i, member] of town.crew.entries()) {
    if (!member.jewels) continue;
    const scout = town.expedition?.crew[i];
    for (const prior of Object.values(member.jewels)) {
      const worn = prior === member.jewel;
      const piece = issue(town, member, prior, worn);
      if (piece.item.rarity !== "guard") throw Error("Invalid jewel");
      if (prior.amber) piece.item.amber = true;
      if (prior.opal) piece.item.opal = true;
      if (!scout || !worn) continue;
      if (scout.lostKit) {
        const label = name(prior);
        if (scout.lostKit[label] !== 1) throw Error("Invalid jewel loss");
        delete scout.lostKit[label];
        scout.lostKit["#" + piece.id + " " + label] = 1;
      } else {
        scout.loot ??= [];
        scout.loot.push(piece);
        scout.jewel = piece.item;
      }
    }
    project(member);
  }
}

export function locked(member: Wearer & { fighting?: unknown }) {
  return (
    !!member.fighting && Object.values(member.jewels ?? {}).some((item) => item.amber || item.opal)
  );
}
export function amber(item: Jewel | null | undefined, kind: Kind) {
  return item?.amber && item.kind === kind ? item.rank : 0;
}
export function road(item?: Jewel | null) {
  return (item?.rank ?? 0) + amber(item, "veil");
}
export function basin(item?: Jewel | null) {
  return item?.opal ? item.rank : 0;
}
