import type { Piece } from "./loot.ts";

export type Glass = {
  rarity: "glass";
  base: "glass_kit";
  edge: number;
  feet: boolean;
  back: boolean;
  lines: [];
  level?: never;
  unique?: never;
};
type Owner = {
  loot?: Piece[];
  inlay: number;
  grip: boolean;
  harness?: boolean | undefined;
};
type Party = {
  crew: Owner[];
  kitVersion?: number;
  nextLoot?: number;
  nextRoll?: number;
  expedition?: { crew: (Owner & { lostKit?: Record<string, number> })[] };
};

export const brace = 4;
export const iceRelief = 2;
export const ladenPace = 120;

export function name(item: Glass) {
  return item.feet ? "Runner’s kit" : "Glass blade";
}

export function find(owner: { loot?: Piece[] }) {
  return owner.loot?.find((p): p is Piece & { item: Glass } => p?.item?.rarity === "glass");
}

export function held(owner: { loot?: Piece[]; inlay: number; grip: boolean; harness?: unknown }) {
  const kit = find(owner);
  if (kit) return kit.item.edge + Number(kit.item.feet) + Number(kit.item.back);
  return owner.inlay + Number(owner.grip) + Number(!!owner.harness);
}

export function locked(
  town: {
    phase: string;
    expedition?: unknown;
    commission?: { maker: object; client: object } | null;
  },
  owner: { booking?: unknown; settingTrip?: unknown },
  allowHunt = false,
) {
  return (
    (town.phase !== "travel" &&
      !(allowHunt && (town.phase === "landing" || town.phase === "boarding"))) ||
    !!town.expedition ||
    !!owner.booking ||
    !!owner.settingTrip ||
    town.commission?.maker === owner ||
    town.commission?.client === owner
  );
}

export function project(owner: Owner, item?: Glass) {
  owner.inlay = item?.edge ?? 0;
  owner.grip = item?.feet ?? false;
  owner.harness = item?.back ?? false;
}

function issue(town: Party, owner: Owner, item: Glass) {
  const id = town.nextLoot ?? 1;
  town.kitVersion = 1;
  town.nextRoll ??= 1;
  town.nextLoot = id + 1;
  const piece: Piece & { item: Glass } = { id, item, state: "worn" };
  owner.loot ??= [];
  owner.loot.push(piece);
  return piece;
}

export function fit(town: Party, owner: Owner, amount: number, runner: boolean) {
  const kit = find(owner);
  if (kit?.state === "stored" || amount < 1 || amount > 3) throw Error("Invalid glass fitting");
  const feet = runner,
    back = runner && amount >= 2;
  const item: Glass = {
    base: "glass_kit",
    rarity: "glass",
    edge: amount - Number(feet) - Number(back),
    feet,
    back,
    lines: [],
  };
  if (kit) kit.item = item;
  else issue(town, owner, item);
  project(owner, item);
}

export function validate(piece: Piece, owner: Owner & { booking?: unknown; tailoring?: unknown }) {
  const item = piece.item;
  if (
    item.rarity !== "glass" ||
    item.base !== "glass_kit" ||
    piece.offer !== undefined ||
    (piece.state === "stored" && owner.booking && !owner.tailoring) ||
    (piece.state !== "stored" && piece.state !== "worn") ||
    !Array.isArray(item.lines) ||
    item.lines.length ||
    Object.keys(item).length !== 6 ||
    typeof item.feet !== "boolean" ||
    typeof item.back !== "boolean" ||
    !Number.isInteger(item.edge) ||
    item.edge < 0 ||
    (item.feet ? item.edge > Number(item.back) : item.back || item.edge < 1 || item.edge > 3)
  )
    throw Error("Invalid glass kit");
  const worn = piece.state === "worn";
  if (
    owner.inlay !== (worn ? item.edge : 0) ||
    owner.grip !== (worn && item.feet) ||
    !!owner.harness !== (worn && item.back)
  )
    throw Error("Invalid glass projection");
}

// Convert only after the old field aliases and loss receipt have been checked.
export function migrate(town: Party) {
  if (town.kitVersion !== undefined) return;
  for (const [i, owner] of town.crew.entries()) {
    if (!owner.inlay && !owner.grip) continue;
    const piece = issue(town, owner, {
      base: "glass_kit",
      rarity: "glass",
      edge: owner.inlay,
      feet: owner.grip,
      back: !!owner.harness,
      lines: [],
    });
    const scout = town.expedition?.crew[i];
    if (!scout) continue;
    if (scout.lostKit) {
      for (const key of ["Glass inlay", "Ice cleats", "Pack harness"]) delete scout.lostKit[key];
      scout.lostKit["#" + piece.id + " " + name(piece.item)] = 1;
    } else {
      scout.loot ??= [];
      scout.loot.push(piece);
    }
  }
}
