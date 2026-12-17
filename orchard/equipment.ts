import type { Piece } from "./loot.ts";

type Kit = {
  name: string;
  inlay: number;
  grip: boolean;
  harness?: boolean | undefined;
  loot?: Piece[];
};
type Party = { crew: Kit[]; expedition?: { crew: Kit[] } };

// A pending order can change the preferred pattern before a refit.
export function validateGlass(member: Kit) {
  if (
    !Number.isInteger(member.inlay) ||
    member.inlay < 0 ||
    member.inlay > 3 ||
    typeof member.grip !== "boolean" ||
    (member.harness !== undefined && typeof member.harness !== "boolean") ||
    (member.harness && !member.grip) ||
    (member.grip && member.inlay > (member.harness ? 1 : 0))
  )
    throw Error("Invalid glass equipment");
}

function glass(member: Kit) {
  return {
    edge: member.inlay,
    feet: member.grip ? "ice-cleats" : null,
    back: member.harness === undefined ? undefined : member.harness ? "pack-harness" : null,
  };
}

export function equipmentRecord(world: Party) {
  return world.crew.map((owner, index) => {
    const scout = world.expedition?.crew?.[index];
    return {
      owner: owner.name,
      glass: glass(owner),
      bag:
        owner.loot?.map(
          ({ id, item, state, offer, plain }): Piece => ({
            id,
            item:
              item.rarity === "glass"
                ? {
                    base: item.base,
                    rarity: item.rarity,
                    edge: item.edge,
                    feet: item.feet,
                    back: item.back,
                    lines: [],
                  }
                : item.rarity === "guard"
                  ? {
                      base: item.base,
                      rarity: item.rarity,
                      lines: [],
                      kind: item.kind,
                      rank: item.rank,
                      finder: item.finder,
                      ...(item.amber !== undefined ? { amber: item.amber } : {}),
                      ...(item.opal !== undefined ? { opal: item.opal } : {}),
                    }
                  : item.rarity === "court"
                    ? {
                        base: item.base,
                        rarity: "court",
                        lines: [],
                        maker: item.maker,
                        at: item.at,
                      }
                    : item.rarity === "tailored"
                      ? { base: item.base, rarity: "tailored", lines: [] }
                      : {
                          base: item.base,
                          level: item.level,
                          rarity: item.rarity,
                          unique: item.unique,
                          lines: item.lines.map(({ line, tier, value }) => ({ line, tier, value })),
                        },
            state,
            ...(plain === undefined ? {} : { plain }),
            ...(offer === undefined ? {} : { offer }),
          }),
        ) ?? null,
      field: scout
        ? { glass: glass(scout), worn: scout.loot?.map((piece) => piece.id) ?? null }
        : null,
    };
  });
}

type RecordEntry = ReturnType<typeof equipmentRecord>[number];

function restoreGlass(member: Kit, slots: RecordEntry["glass"], scout: boolean) {
  if (
    !slots ||
    !Number.isInteger(slots.edge) ||
    slots.edge < 0 ||
    slots.edge > 3 ||
    (slots.feet !== null && slots.feet !== "ice-cleats") ||
    (slots.back !== undefined && slots.back !== null && slots.back !== "pack-harness") ||
    ["loot", "inlay", "grip", "harness"].some((key) => Object.hasOwn(member, key))
  )
    throw Error("Invalid equipment slots");
  member.inlay = slots.edge;
  member.grip = slots.feet !== null;
  // Scouts copy the back slot even before the first visit to the bench.
  if (scout || slots.back !== undefined)
    member.harness = slots.back === undefined ? undefined : slots.back !== null;
}

// The field sees the owner's actual pieces. Resolve serials within this
// bag only. Expedition validation checks the worn set and the loss receipt.
export function restoreEquipment(world: Party, entries: RecordEntry[]) {
  if (!Array.isArray(entries) || entries.length !== world.crew.length)
    throw Error("Invalid equipment roster");
  for (const [index, owner] of world.crew.entries()) {
    const entry = entries[index];
    if (!entry || entry.owner !== owner.name || (entry.bag !== null && !Array.isArray(entry.bag)))
      throw Error("Invalid equipment owner");
    restoreGlass(owner, entry.glass, false);
    if (entry.bag !== null) owner.loot = entry.bag;
    const scout = world.expedition?.crew?.[index];
    const field = entry.field;
    if (!scout) {
      if (field !== null) throw Error("Unexpected expedition equipment");
      continue;
    }
    if (!field || scout.name !== owner.name) throw Error("Missing expedition equipment");
    restoreGlass(scout, field.glass, true);
    if (field.worn === null) continue;
    if (!Array.isArray(field.worn) || field.worn.length > (owner.loot?.length ?? 0))
      throw Error("Invalid worn equipment");
    scout.loot = field.worn.map((id) => {
      const piece = owner.loot?.find((p) => p?.id === id);
      if (!piece) throw Error("Unknown worn item");
      return piece;
    });
  }
}
