import { basinStrike, canSweep } from "./combat.ts";
import * as jewels from "./jewels.ts";
import * as loot from "./loot.ts";
import { parries } from "./styles.ts";
import { basinTarget, type retreat } from "./tactics.ts";

export const basinPace = 3.3;
export const basinStyles = {
  Sword: { range: 0, cycle: 12, release: 6, flight: 0, damage: 2 },
  Musket: { range: 138, cycle: 36, release: 10, flight: 1, damage: 8 },
  Bow: { range: 82, cycle: 14, release: 7, flight: 3, damage: 3 },
  Briar: { range: 48, cycle: 20, release: 9, flight: 4, damage: 3 },
};

export type Scout = Parameters<typeof loot.stagger>[0] &
  Parameters<typeof retreat>[0] & {
    index: number;
    site: Site;
    style: keyof typeof basinStyles;
    state: string;
    run: number;
    beat: number;
    recovery: number;
    casualties: number;
    bundle: number;
    fell: number;
    jewel?: jewels.Jewel | null;
    lostJewel?: string | null;
    lostKit?: Record<string, number>;
    hoisted?: number;
  };
type Site = {
  id?: string;
  engine: string | null;
  guard: string | null;
  danger: string | null;
  springDrake?: boolean;
  road: { length: number };
  hp: number;
  hits: number;
  charge: number;
  rootUntil: number;
  fall: number;
  rush?: number;
  lastShove?: unknown;
  landing?: number[];
  target?: Scout | null;
};
type Field = { tick: number; lost: number; sites: Site[]; crew: Scout[] };
type Town = { journeys: number; crew: Parameters<typeof parries>[1][] };
type LoseKit = (member: Scout) => Record<string, number>;

// Spring drakes can follow a runner down the last stretch of the Opal road.
// Give fighters priority until takeoff. Once airborne, finish the same leap.
export function inPursuit(site: Site, member?: Scout | null) {
  return (
    site.springDrake &&
    member?.site === site &&
    member.state === "back" &&
    member.run > 0 &&
    site.road.length - member.run <= 72
  );
}
export function fieldStagger(member: Scout) {
  const ticks = 9 - jewels.basin(member.jewel);
  if (!member.loot?.length) return ticks;
  return loot.stagger(
    member,
    ticks,
    member.site.engine ? "lightning" : member.site.guard === "veil" ? "cold" : "fire",
  );
}

function candidates(site: Site, crew: readonly Scout[]) {
  const group = crew.filter((member) => member.site === site && member.state === "fight");
  if (site.springDrake) {
    const committed = site.charge > 0 && site.charge <= 5;
    if (committed) {
      const locked = site.target;
      return locked && (group.includes(locked) || inPursuit(site, locked)) ? [locked] : [];
    }
    if (!group.length) {
      for (const runner of crew) {
        if (!inPursuit(site, runner)) continue;
        // A new pursuit needs twenty steps of reach. Recheck before
        // takeoff in case a root delayed the charge.
        const steps = site.target === runner && site.charge ? site.charge - 1 : 20;
        if (site.road.length - runner.run + steps * basinPace > 72) continue;
        group.push(runner);
      }
    }
  }

  return group;
}

export function wound(world: Field, target: Scout, loseFieldKit: LoseKit) {
  const style = basinStyles[target.style];
  const cycle = style.cycle - loot.recoveryGain(target);
  const phase = target.beat % cycle;
  target.recovery =
    style.range && phase >= style.release ? Math.min(cycle, phase + fieldStagger(target)) : 0;
  if (target.state === "back") target.returnLength ??= target.run;
  target.wounds++;
  target.state = "hurt";
  if (target.wounds >= 5) {
    const serial = loot.tearHoist(target);
    if (serial) {
      target.hoisted = serial;
      target.wounds = 4;
      target.push = false;
      target.nextSite = null;
      target.recall = true;
      delete target.lastRecovery;
    } else {
      delete target.hoisted;
      target.state = "fallen";
      if (target.lastRecovery?.hurt) delete target.lastRecovery;
      target.casualties++;
      target.lostJewel ??= target.jewel?.kind ?? null;
      target.lostKit ??= loseFieldKit(target);
      target.push = false;
      target.nextSite = null;
      target.recall = true;
      world.lost += target.bundle;
      target.bundle = 0;
      target.fell = world.tick;
    }
  }
  target.beat = 0;
}

// Only the primary target is locked. A second fighter can leave the
// sweep before impact, even after the drake commits to its dive.
export function sweepTarget(journeys: number, site: Site, crew: readonly Scout[]) {
  const target = site.target;
  if (!canSweep(journeys, site) || target?.state !== "fight" || target.site !== site) return;
  return crew.find(
    (m) => m !== target && m.site === site && m.state === "fight" && m.style === target.style,
  );
}

function splitRanks(journeys: number, site: Site, group: readonly Scout[]) {
  return (
    journeys >= 48 &&
    site.id === "quartz" &&
    site.guard === "keeper" &&
    group.some((m) => m.style !== group[0]!.style)
  );
}
export function backLineTarget(journeys: number, member: Scout, crew: readonly Scout[]) {
  const site = member.site;
  return (
    member.state === "fight" &&
    site.target === member &&
    site.charge > 0 &&
    site.hits % 2 === 1 &&
    splitRanks(journeys, site, candidates(site, crew))
  );
}

// Resolve the whole enemy pass after projectile impacts and before anyone recovers.
export function strikes(
  world: Field,
  town: Town | undefined,
  basinAim: (target: Scout) => number[],
  loseFieldKit: LoseKit,
) {
  for (const site of world.sites) {
    if (site.lastShove && world.tick - site.fall >= 13) delete site.lastShove;
    if (!site.hp) continue;
    const group = candidates(site, world.crew);
    if (!group.length) {
      site.charge = 0;
      site.target = null;
      continue;
    }
    // Keep the keeper's live front-line response. Other enemies must give
    // a replacement a full warning, even if the last scout left at contact.
    if (site.guard === "keeper" || !site.charge || !site.target || !group.includes(site.target)) {
      if (site.guard !== "keeper") site.charge = 0;
      // Each rank rotates on its own swings. Equal ranges keep the usual crew order.
      const split = splitRanks(town?.journeys ?? 0, site, group);
      const reach = split && site.hits % 2 === 1;
      const chosen = basinTarget(
        reach ? "reach" : (site.danger ?? ""),
        group,
        split ? Math.floor(site.hits / 2) : site.hits,
        (m) =>
          m.state === "back" ? Math.round(site.road.length - m.run) : basinStyles[m.style].range,
      );
      if (!chosen) throw Error("Missing Basin target");
      site.target = chosen;
    }
    const target = site.target;
    if (basinStrike(town?.journeys ?? 0, site, group.length, world.tick)) {
      const parried = town && parries(town.journeys, town.crew[target.index], target);
      site.rush = world.tick;
      site.hits++;
      if (parried) continue;
      if (site.guard) site.landing = basinAim(target);
      const second = sweepTarget(town?.journeys ?? 0, site, world.crew);
      wound(world, target, loseFieldKit);
      if (second) wound(world, second, loseFieldKit);
    }
  }
}
