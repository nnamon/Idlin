import type { Piece } from "./loot.ts";

const kinds = ["sash", "laurel"] as const;
type Kind = (typeof kinds)[number];
type RecordOfWork = { maker: string; at: number };
export type Weaving = RecordOfWork & {
  rarity: "court";
  base: Kind;
  lines: [];
  level?: never;
  unique?: never;
};
export type Client = Partial<Record<Kind, RecordOfWork & { worn: boolean }>> & {
  loot?: Piece[];
  loomOrder?: { kind: Kind; maker?: string } | null;
};
type Ledger = { nextLoot?: number; woven?: number; tick: number };

export function name(kind: Kind) {
  return kind === "sash" ? "Silver sash" : "Laurel cloak";
}
function find(client: Client, kind: Kind) {
  return client.loot?.find((p) => p.item.rarity === "court" && p.item.base === kind);
}
export function reserved(client: Client, piece: Piece) {
  const item = piece.item;
  return (
    item.rarity === "court" && (client.loomOrder?.kind === item.base || !!find(client, item.base))
  );
}
export function project(client: Client, kind: Kind) {
  const piece = find(client, kind);
  if (!piece || piece.item.rarity !== "court") delete client[kind];
  else client[kind] = { maker: piece.item.maker, at: piece.item.at, worn: piece.state === "worn" };
}
export function toggle(client: Client, kind: Kind) {
  const piece = find(client, kind);
  if (!piece) return;
  delete piece.offer;
  piece.state = piece.state === "worn" ? "stored" : "worn";
  project(client, kind);
}
function weave(town: Ledger, client: Client, base: Kind, work: RecordOfWork, worn: boolean) {
  const id = town.nextLoot ?? 1;
  const piece: Piece = {
    id,
    state: worn ? "worn" : "stored",
    item: { base, rarity: "court", maker: work.maker, at: work.at, lines: [] },
  };
  client.loot ??= [];
  client.loot.push(piece);
  town.nextLoot = id + 1;
  town.woven = (town.woven ?? 0) + 1;
  return piece;
}
export function finish(town: Ledger, client: Client, kind: Kind, maker: string) {
  const order = client.loomOrder;
  if (order?.kind !== kind || order.maker !== maker || find(client, kind)) return false;
  weave(town, client, kind, { maker, at: town.tick }, true);
  project(client, kind);
  client.loomOrder = null;
  return true;
}
type Scout = Client & { lostKit?: Record<string, number> };
// Older saves share the clothing record with the field scout. Keep that
// reference and give the field either the owner's piece or its receipt.
export function restore(town: Ledger & { crew: Client[]; expedition?: { crew: Scout[] } }) {
  const legacy = town.woven === undefined;
  for (const [i, client] of town.crew.entries()) {
    const scout = town.expedition?.crew[i];
    for (const kind of kinds) {
      const record = client[kind];
      if (legacy && record) {
        const piece = weave(town, client, kind, record, record.worn);
        if (scout && record.worn) {
          if (scout.lostKit) {
            const label = name(kind);
            if (scout.lostKit[label] !== 1) throw Error("Invalid court loss");
            delete scout.lostKit[label];
            scout.lostKit["#" + piece.id + " " + label] = 1;
          } else {
            scout.loot ??= [];
            scout.loot.push(piece);
          }
        }
      }
      const piece = find(client, kind);
      if (!piece && !record) continue;
      if (
        !record ||
        !piece ||
        piece.item.rarity !== "court" ||
        record.maker !== piece.item.maker ||
        record.at !== piece.item.at ||
        record.worn !== (piece.state === "worn")
      )
        throw Error("Invalid court equipment");
    }
  }
}
