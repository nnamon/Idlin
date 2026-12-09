import { linked, tileAt } from "./atlas.ts";

import { partOf } from "./field.ts";
import { blackAt, blackClock } from "./front.ts";
import { gridOf, tallyOf } from "./grid.ts";
import { isInt32 } from "./hash.ts";
import { addToHaul, type Carried, roomFor } from "./haul.ts";
import type { Landing } from "./landing.ts";
import { PACK_KINDS } from "./laying.ts";
import { NEIGHBOURS, type Point } from "./map.ts";
import { FIRST_LANDING_NODE, LANDING_NODE_NAMES } from "./nodes.ts";
import { landingOf } from "./packs.ts";
import { recordDug } from "./tally.ts";
import { type Actor, ADVENTURER, armsOf, type World, type WorldEvent } from "./world.ts";

export const WORK_TRIES = 5;
const WORK_TICKS = 12;
const CHEST_TICKS = 80;
const GUARD = PACK_KINDS.indexOf("guard");

export interface WorkSite extends Point {
  readonly kind: "pile" | "seam" | "chest";
  readonly level: number;
  readonly chest: number;
}

export type WorkJob = [site: number, left: number];
export type WorkedSite = [site: number, tries: number];

const sitesByLanding = new WeakMap<Landing, readonly WorkSite[]>();

/** The work sites, in snapshot order, with coordinates relative to the city. */
export function workSites(landing: Landing): readonly WorkSite[] {
  const known = sitesByLanding.get(landing);
  if (known) return known;
  const sites: WorkSite[] = [];
  for (const [kind, places] of [
    ["pile", landing.piles],
    ["seam", landing.seams],
    ["chest", landing.caches],
  ] as const) {
    places.forEach((place, index) => {
      sites.push({
        kind,
        x: place.x - landing.city.x,
        y: place.y - landing.city.y,
        level: landing.districts[place.district]?.level ?? 1,
        chest: kind === "chest" ? index : -1,
      });
    });
  }
  sitesByLanding.set(landing, sites);
  return sites;
}

function reward(site: WorkSite, actor: Actor): Carried {
  return {
    owner: actor.id,
    kind: site.kind === "seam" ? "ore" : "salvage",
    count: site.kind === "seam" ? 5 : 10,
    item: null,
  };
}

function canWork(
  world: World,
  actor: Actor,
  site: WorkSite,
  index: number,
  guarded: boolean,
): boolean {
  const program = world.programs[actor.program];
  const over = program?.params.findIndex((p) => p.name === "over") ?? -1;
  if (site.level > armsOf(actor) + (actor.params[over] ?? 10)) return false;
  if (site.kind === "chest")
    return (
      !world.plate?.opened.includes(site.chest) &&
      (guarded ||
        !world.plate?.packs.some((p) => p.kind === GUARD && p.x === site.x && p.y === site.y))
    );
  return (
    (actor.worked.find(([i]) => i === index)?.[1] ?? 0) < WORK_TRIES &&
    roomFor(actor.haul, reward(site, actor), actor.id) !== null
  );
}

const distance = (a: Point, b: Point): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const timeAt = (site: WorkSite): number => (site.kind === "chest" ? CHEST_TICKS : WORK_TICKS);

function atSite(world: World, actor: Point, site: WorkSite): boolean {
  return linked(world.atlas, actor.x, actor.y, site.x, site.y);
}

/** The free footing of the nearest usable landing site, in straight grid steps. */
export function nearestWork(
  world: World,
  actor: Actor,
  kindId: number,
  canApproach?: (point: Point) => boolean,
): Point | null {
  const kind = LANDING_NODE_NAMES[kindId - FIRST_LANDING_NODE];
  if (!kind || actor.kind !== ADVENTURER) return null;
  const on = landingOf(world);
  if (!on) return null;
  const { atlas } = world;
  const { standing, ending } = tallyOf(gridOf(world));
  const home = tileAt(atlas, actor.x, actor.y);
  const part = partOf(atlas, home);
  const black = blackClock(world);
  let nearest: Point | null = null;
  let steps = Infinity;
  const consider = (point: Point): void => {
    const away = distance(actor, point);
    if (away >= steps) return;
    const tile = tileAt(atlas, point.x, point.y);
    if (partOf(atlas, tile) !== part) return;
    if ((standing[tile] ?? 0) + (ending[tile] ?? 0) > (tile === home ? 1 : 0)) return;
    if (black && black(point.x, point.y) <= world.tick + away * 6) return;
    if (canApproach && !canApproach(point)) return;
    nearest = point;
    steps = away;
  };
  workSites(on.landing).forEach((site, index) => {
    if (kind !== "take" && kind !== site.kind && !(kind === "dig" && site.kind !== "chest")) return;
    if (!canWork(world, actor, site, index, kind === "chest")) return;
    for (const [dx, dy] of NEIGHBOURS) {
      const point = { x: site.x + dx, y: site.y + dy };
      if (atSite(world, point, site)) consider(point);
    }
  });
  return nearest;
}

/** Start one try, or the standing work that opens a chest. */
export function startWork(world: World, actor: Actor): boolean {
  if (actor.kind !== ADVENTURER) return false;
  const on = landingOf(world);
  if (!on) return false;
  const sites = workSites(on.landing);
  const index = sites.findIndex(
    (site, i) => atSite(world, actor, site) && canWork(world, actor, site, i, false),
  );
  const site = sites[index];
  if (!site) return false;
  actor.work = [index, timeAt(site)];
  return true;
}

/**
 * A try counts only when its last tick finishes on the work tile. It stops
 * when the horde's black takes the citizen's tile, so that it decides again
 * and steps off: a try is up to 80 ticks long, and the black harms from 30.
 */
export function continueWork(world: World, actor: Actor, events: WorldEvent[]): boolean {
  if (!actor.work) return false;
  const [index, left] = actor.work;
  const on = landingOf(world);
  const site = on && workSites(on.landing)[index];
  if (
    !site ||
    !atSite(world, actor, site) ||
    !canWork(world, actor, site, index, false) ||
    blackAt(world, actor.x, actor.y)
  ) {
    actor.work = null;
    return false;
  }
  if (left > 1) {
    actor.work[1]--;
    return true;
  }
  actor.work = null;
  if (site.kind === "chest" && world.plate) {
    world.plate.opened.push(site.chest);
    events.push({
      type: "chest",
      tick: world.tick,
      x: site.x,
      y: site.y,
      level: site.level,
      chest: site.chest,
    });
  } else {
    const work = actor.worked.find(([i]) => i === index);
    const tries = (work?.[1] ?? 0) + 1;
    if (work) work[1] = tries;
    else actor.worked.push([index, tries]);
    if (tries === WORK_TRIES) {
      const got = reward(site, actor);
      addToHaul(actor, got);
      if (got.kind === "ore") recordDug(actor, got.count);
    }
  }
  return true;
}

export function readWorked(raw: unknown, sites: readonly WorkSite[]): WorkedSite[] | null {
  if (!Array.isArray(raw) || raw.length > sites.length) return null;
  const worked: WorkedSite[] = [];
  const seen = new Set<number>();
  for (const entry of raw as unknown[]) {
    if (!Array.isArray(entry) || entry.length !== 2) return null;
    const [i, n] = entry as unknown[];
    if (
      !isInt32(i) ||
      !isInt32(n) ||
      n < 1 ||
      n > WORK_TRIES ||
      !sites[i] ||
      sites[i]?.kind === "chest" ||
      seen.has(i)
    )
      return null;
    seen.add(i);
    worked.push([i, n]);
  }
  return worked;
}

export function readWork(
  raw: unknown,
  sites: readonly WorkSite[],
  world: World,
  at: Point,
): WorkJob | null {
  if (!Array.isArray(raw) || raw.length !== 2) return null;
  const [i, left] = raw as unknown[];
  if (!isInt32(i) || !isInt32(left)) return null;
  const site = sites[i];
  if (!site || left < 1 || left > timeAt(site) || !atSite(world, at, site)) return null;
  return [i, left];
}
