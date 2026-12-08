import { LIFT_TALLY } from "./downs.ts";
import { isInt32 } from "./hash.ts";
import type { Carried } from "./haul.ts";
import { type Item, itemInts, itemName, readItem } from "./items.ts";
import type { Actor, World } from "./world.ts";

export interface LandingRecord {
  brought: number;
  ore: number;
  revived: number;
  kills: number;
  best?: Item;
}

export const landingRecord = (actor: Actor): LandingRecord =>
  (actor.landingRecord ??= { brought: 0, ore: 0, revived: 0, kills: 0 });

/** A seam's ore counts for its digger when it goes into the bag, whatever happens to it after. */
export function recordDug(actor: Actor, count: number): void {
  const record = landingRecord(actor);
  record.ore = Math.min(0x7fffffff, record.ore + count);
}

const worth = (item: Item): number =>
  (item.rarity === "unique" ? 3 : item.rarity === "rare" ? 2 : 1) * 1000 + item.level;

/** Everything banked counts as brought home; ore was already counted as dug. */
export function recordBank(actor: Actor, owner: Actor, { count, item }: Carried): void {
  const record = landingRecord(actor);
  record.brought = Math.min(0x7fffffff, record.brought + count);
  if (!item) return;
  const opened = landingRecord(owner);
  if (!opened.best || worth(item) > worth(opened.best)) opened.best = item;
}

export function readLandingRecord(raw: unknown): LandingRecord | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const { brought, ore, revived, kills, best } = raw as Record<string, unknown>;
  const count = (n: unknown): n is number => isInt32(n) && n >= 0;
  if (!count(brought) || !count(ore) || !count(revived) || !count(kills)) return null;
  const item = best === undefined ? undefined : readItem(best);
  if (item === null) return null;
  return { brought, ore, revived, kills, ...(item ? { best: item } : {}) };
}

export const landingRecordInts = ({
  brought,
  ore,
  revived,
  kills,
  best,
}: LandingRecord): number[] => [
  brought,
  ore,
  revived,
  kills,
  ...(best ? [1, ...itemInts(best)] : [0]),
];

export interface LiftTally {
  readonly at: number;
  readonly lines: readonly TallyLine[];
}

export type TallyLine =
  | {
      readonly actor: number;
      readonly kind: "brought" | "ore" | "revived" | "kills";
      readonly count: number;
    }
  | { readonly actor: number; readonly kind: "best" | "loss"; readonly item: string };

export function liftTally(world: World): LiftTally | undefined {
  const at =
    world.cycle?.lastLift ?? world.actors.find((a) => a.winch?.loss !== undefined)?.winch?.at;
  if (at === undefined || world.tick - at >= LIFT_TALLY) return undefined;
  const lines: TallyLine[] = [];
  const leader = (score: (record: LandingRecord) => number): Actor | undefined => {
    let best: Actor | undefined;
    let most = 0;
    for (const actor of world.actors) {
      const value = actor.landingRecord ? score(actor.landingRecord) : 0;
      if (value <= most) continue;
      most = value;
      best = actor;
    }
    return best;
  };
  for (const kind of ["brought", "ore", "best", "revived", "kills"] as const) {
    if (kind === "best") {
      const actor = leader((record) => (record.best ? worth(record.best) : 0));
      const item = actor?.landingRecord?.best;
      if (actor && item) lines.push({ actor: actor.id, kind, item: itemName(item) });
    } else {
      const actor = leader((record) => record[kind]);
      if (actor?.landingRecord)
        lines.push({ actor: actor.id, kind, count: actor.landingRecord[kind] });
    }
  }
  for (const actor of world.actors)
    if (actor.winch?.loss !== undefined && actor.winch.at === at)
      lines.push({ actor: actor.id, kind: "loss", item: actor.winch.loss });
  return lines.length ? { at, lines } : undefined;
}
