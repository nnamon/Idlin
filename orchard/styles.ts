import { canGuard, canRush, canSweep } from "./combat.ts";
import { hazard, leaderGrade } from "./frost.ts";
import * as loot from "./loot.ts";
import { type Actor, applied, checksPack, decide } from "./programs.ts";
import { huntingLevel, parryLevel } from "./progression.ts";

type Kit = Parameters<typeof loot.weapon>[0];
type Owner = Actor & Kit & { basinStyle?: string };
type Scout = Kit & {
  index: number;
  state: string;
  site: Parameters<typeof canGuard>[1] & {
    guard?: string | null;
    spirits?: { health: number }[];
    flankers?: { health: number }[];
    springDrake?: boolean;
  };
  style: string;
};
const styles = { sword: "Sword", bow: "Bow", musket: "Musket", briar: "Briar" };

export function parries(
  journeys: number,
  owner: Parameters<typeof huntingLevel>[0] | undefined,
  scout: Scout,
) {
  if (
    !owner ||
    scout.site.hits !== 2 ||
    !canRush(journeys, scout.site) ||
    scout.style !== "Sword" ||
    huntingLevel(owner) < parryLevel
  )
    return false;
  const blade = loot.weapon(scout);
  return !!blade && loot.weaponStyle(blade) === "Sword";
}

function select(
  owner: Actor,
  kit: Kit,
  tick: number,
  destination: number,
  friends: number,
  current: string,
  {
    drill = 0,
    reaper = 0,
    sweep = 0,
    pack,
    escort,
  }: {
    escort?: string | null | undefined;
    drill?: number;
    reaper?: number;
    sweep?: number;
    pack?: Parameters<typeof hazard>[0];
  },
) {
  if (!owner.plans?.some((plan) => plan.context === "style")) return;
  const piece = loot.weapon(kit);
  const match = piece && loot.weaponStyle(piece);
  const level = piece && "level" in piece.item ? piece.item.level : 0;
  const foe = hazard(pack);
  const action = decide(
    owner,
    "style",
    tick,
    {
      destination,
      friends,
      level,
      drill,
      reaper,
      sweep,
      rare: Number(!!pack && !pack.rank && leaderGrade(pack) === "rare"),
      brood: Number(escort === "drake" || foe === "brood"),
      thorns: Number(foe === "thorns"),
      nova: Number(foe === "nova"),
      carts: Number(escort === "sower" || foe === "carts"),
      drones: Number(escort === "reaper" || foe === "drones"),
      ward: Number(escort === "keeper" || foe === "ward"),
      leech: Number(foe === "leech"),
      haste: Number(foe === "haste"),
    },
    (choice) => choice !== "match" || !!match,
  );
  const next = action === "match" ? match : styles[action as keyof typeof styles];
  applied(owner, "style", (next || current).toLowerCase());
  return next;
}

export function trail(
  owner: Owner,
  tick: number,
  destination: 1 | 3,
  size: number,
  pack?: Parameters<typeof hazard>[0],
) {
  const style = select(owner, owner, tick, destination, size - 1, owner.basinStyle ?? "Sword", {
    pack,
  });
  if (style) owner.basinStyle = style;
}

type TrailHunter = Owner & {
  role: number;
  direction: number;
  progress: number;
  load: number;
  rescue?: unknown;
  hold: number;
};

// Finish all returns on the opening tick before counting companions.
export function reopen(town: {
  crew: TrailHunter[];
  tick: number;
  packs: Parameters<typeof hazard>[0][];
}) {
  for (const destination of [1, 3] as const) {
    const ready = town.crew.filter(
      (m) =>
        m.role === destination + 4 &&
        m.direction === 1 &&
        !m.progress &&
        !m.load &&
        !m.rescue &&
        !m.hold,
    );
    for (const hunter of ready)
      if (checksPack(hunter))
        trail(hunter, town.tick, destination, ready.length, town.packs[destination - 1]);
  }
}

// Run after every site assignment for this tick has settled. A returning
// carrier no longer counts as a companion at the old site.
export function basin(
  town: { crew: Owner[]; tick: number; journeys: number },
  crew: Scout[],
  leaving: Scout[],
) {
  const departures = new Set(leaving);
  for (const scout of leaving) {
    const owner = town.crew[scout.index]!;
    if (!owner.plans?.some((plan) => plan.context === "style")) continue;
    const companions = crew.filter(
      (other) =>
        other !== scout &&
        other.site === scout.site &&
        !["home", "back", "fallen"].includes(other.state),
    );
    const friends = companions.length;
    // Count departures, never another scout's still-pending weapon decision.
    const sweep = canSweep(town.journeys, scout.site)
      ? 1 + companions.filter((other) => other.index < scout.index || !departures.has(other)).length
      : 0;
    const drill = Number(friends > 0 && canGuard(town.journeys, scout.site));
    const reaper = Number(!friends && scout.site.hp > 0 && canRush(town.journeys, scout.site));
    const style = select(owner, scout, town.tick, 0, friends, scout.style, {
      drill,
      reaper,
      sweep,
      escort: (scout.site.spirits ?? scout.site.flankers)?.some((s) => s.health > 0)
        ? (scout.site.engine ?? scout.site.guard)
        : null,
    });
    if (style) scout.style = style;
  }
}
