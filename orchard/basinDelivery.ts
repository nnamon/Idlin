import { basinPace } from "./basinCombat.ts";
import { type Actor, chooseSite as selectSite } from "./programs.ts";
import { fastReturn, riskXP } from "./progression.ts";

export const basinDeadline = 2650;
type Site = {
  id: string;
  name: string;
  stock: number;
  banked: number;
  road: { length: number };
  firstDelivery?: number;
};
export type Carrier = {
  index: number;
  state: string;
  run: number;
  priorRun: number;
  returnLength: number | null;
  deckAt: number;
  delay: number;
  checkReturn?: boolean;
  pickup: unknown;
  site: Site;
  nextSite: Site | null;
  bundle: number;
  saved: number;
  deliveries?: Record<string, number>;
  unloading: boolean;
  recall: boolean;
  millOrder: boolean;
  milled: boolean;
  push: boolean;
  wounds: number;
  pendingHunting: number;
  hoisted?: number;
  lastRecovery?: { hurt?: unknown };
  madderEarned?: boolean;
};
type Field = {
  tick: number;
  banked: number;
  sites: Site[];
  mill: Site;
  rememberCloth?: (member: Carrier) => void;
};
type Town = {
  crew: (Actor & { xp?: { hauling?: number } })[];
  tick: number;
  stores?: Record<string, number>;
};
type Reachable = (world: Field, member: Carrier, delay?: number) => boolean;
export function order(
  member: Carrier,
  site: Site | null,
  world: Field | undefined,
  timeForHarvest: Reachable,
  wardPace: (world: Field) => number,
) {
  if (member.state === "fallen") return;
  if (site === member.site && !member.recall && member.state !== "home" && !member.nextSite) return;
  delete member.checkReturn;

  // An order for the next trip must not erase a risk already taken.
  if (!member.bundle) member.push = false;
  if (!member.run && !member.bundle) member.unloading = false;
  if (site && member.lastRecovery?.hurt) delete member.lastRecovery;
  member.recall = !site;
  member.nextSite = site;
  member.millOrder = false;
  if (member.run > 0 || member.bundle) member.state = "back";
  else if (site) {
    member.site = site;
    member.nextSite = null;
    member.state = "out";
    // A late order accepted as a gamble stays a gamble.
    if (world && member.deckAt)
      member.checkReturn = timeForHarvest(
        world,
        member,
        Math.ceil(member.deckAt / wardPace(world)),
      );
    member.delay = 0;
  } else {
    member.state = "home";
    member.delay = 0;
  }
}

export function chooseSite(
  world: Field,
  member: Carrier,
  town: Town | undefined,
  timeForHarvest: Reachable,
) {
  if (town)
    selectSite(
      town.crew[member.index],
      town.tick,
      town.stores,
      member,
      world.sites,
      basinDeadline - world.tick,
      (site) => timeForHarvest(world, { ...member, site }),
    );
}

// Only a fresh departure from the quay needs a new style decision.
// A mill detour keeps the barley aboard and continues the current trip.
export function step(
  world: Field,
  member: Carrier,
  town: Town | undefined,
  timeForHarvest: Reachable,
) {
  const site = member.site;
  member.returnLength ??= member.run;
  if (member.run <= site.road.length) member.pickup = null;
  const loaded = member.bundle && !fastReturn(town?.crew[member.index], member);
  member.run = Math.max(0, member.run - (loaded ? basinPace * 0.85 : basinPace));
  if (member.run !== 0) return false;
  if (
    member.millOrder &&
    site.name === "Barley" &&
    member.bundle &&
    !member.recall &&
    !member.nextSite
  ) {
    member.millOrder = false;
    member.site = world.mill;
    member.priorRun = 0;
    member.state = "out";
    return false;
  }
  delete member.hoisted;
  world.banked += member.bundle;
  if (member.lastRecovery?.hurt) delete member.lastRecovery;
  member.returnLength = null;
  const origin = site === world.mill ? world.sites.find((item) => item.name === "Barley")! : site;
  const depot = member.milled ? world.mill : origin;
  if (member.bundle) {
    depot.firstDelivery ??= world.tick;
    const cargo = depot === world.mill ? "Flour" : depot.name;
    // Older saves recorded a total without the names of the goods.
    member.deliveries ??= member.saved ? { "Earlier cargo": member.saved } : {};
    member.deliveries[cargo] = (member.deliveries[cargo] ?? 0) + member.bundle;
  }
  depot.banked += member.bundle;
  member.unloading = member.bundle > 0;
  member.saved += member.bundle;
  if (member.push && member.wounds === 4 && member.bundle) member.pendingHunting += riskXP;
  member.push = false;
  if (origin.name === "Madder" && member.bundle && !member.madderEarned) {
    member.madderEarned = true;
    world.rememberCloth?.(member);
  }
  member.milled = false;
  member.millOrder = false;
  member.bundle = 0;
  member.site = member.nextSite ?? origin;
  if (!member.recall && !member.nextSite) chooseSite(world, member, town, timeForHarvest);
  member.wounds = 0;
  member.nextSite = null;
  member.state =
    !member.recall && member.site.stock && timeForHarvest(world, member) ? "out" : "home";
  member.delay = 14;
  return member.state === "out";
}
