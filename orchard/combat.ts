// Tick-stamped contacts belong to the target. A late viewer needs every
// attacker, even when several blows land between consecutive frames.
type Contact = {
  at: number;
  name: string;
  crit?: true;
  damage?: number;
  finish?: true;
  burst?: number;
  spell?: "storm" | "frost" | "sun";
  twin?: true;
  ember?: 1 | 2;
  arcs?: number;
  serial?: number;
  rare?: boolean;
};
type Target = { contacts?: Contact[]; entry?: number };
export const lifetime = 20;

export function impact(
  target: Target,
  at: number,
  name: string,
  crit: boolean,
  damage: number,
  remaining: number,
) {
  target.contacts ??= [];
  const contact: Contact = { at, name, damage };
  if (crit) contact.crit = true;
  if (remaining <= 0) contact.finish = true;
  target.contacts.push(contact);
  return contact;
}

// Ignore loot awards, including those on the finishing tick. Older
// contacts have no damage breakdown.
export function followedHit(target: Target, name: string, clock: number) {
  const hit = target.contacts?.findLast(
    (c) => c.name === name && c.serial === undefined && c.at <= clock,
  );
  if (!hit?.damage || clock - hit.at >= 9) return;
  return hit;
}

export function award(target: Target, at: number, name: string, serial: number, rare: boolean) {
  target.contacts ??= [];
  target.contacts.push({ at, name, serial, rare });
}

// Reconstruct each drop from its award so a viewer joining mid-flight
// sees the same arc. The second hop has a quarter of the initial height.
export function dropPose(contact: Contact, clock: number, slot: number) {
  const age = clock - contact.at;
  if (!contact.serial || age < 0 || age >= lifetime) return;
  const flight = 8 + (contact.serial % 3);
  const first = Math.min(1, age / flight);
  const hop = Math.max(0, Math.min(1, (age - flight) / (flight / 2)));
  const height = (contact.rare ? 65 : 39) + (contact.serial % 5) * 3;
  const rise = height * (4 * first * (1 - first) + hop * (1 - hop));
  const angle = slot * 2.4;
  const radius = Math.min(82, 21 + 12 * Math.sqrt(slot));
  const spread = (first * 2 + hop) / 3;
  return {
    x: Math.cos(angle) * radius * spread,
    y: Math.sin(angle) * radius * 0.29 * spread,
    rise,
    alpha: Math.min(1, (lifetime - age) / 5),
  };
}

export function expire(target: Target, tick: number) {
  const list = target.contacts;
  if (!list || tick - list[0]!.at < lifetime) return;
  const first = list.findIndex((c) => tick - c.at < lifetime);
  if (first < 0) delete target.contacts;
  else list.splice(0, first);
}

export function validate(
  target: Target,
  tick: number,
  crew: { name: string }[],
  nextLoot = 0,
  secondRank = 0,
) {
  const list = target.contacts;
  if (list === undefined) return;
  if (!Array.isArray(list) || !list.length || list.length > crew.length * lifetime * 2)
    throw Error("Invalid combat history");
  let last = Math.max(0, tick - lifetime + 1);
  const seen = new Set<string>();
  for (const c of list) {
    if (
      !c ||
      !Number.isSafeInteger(c.at) ||
      c.at < last ||
      c.at > tick ||
      !crew.some((m) => m.name === c.name) ||
      (c.damage !== undefined &&
        (!Number.isSafeInteger(c.damage) || c.damage < 1 || c.serial !== undefined)) ||
      (c.spell !== undefined &&
        (!c.damage || (c.spell !== "frost" && c.spell !== "storm" && c.spell !== "sun"))) ||
      (c.twin !== undefined && (c.spell !== "sun" || c.twin !== true)) ||
      (c.ember !== undefined && (!c.spell || (c.ember !== 1 && c.ember !== 2))) ||
      (c.arcs !== undefined &&
        (c.spell !== "storm" || !Number.isSafeInteger(c.arcs) || c.arcs < 1 || c.arcs > 63)) ||
      (c.finish !== undefined && (c.finish !== true || c.damage === undefined)) ||
      (c.burst !== undefined &&
        (!c.finish ||
          target.entry !== c.at ||
          c.burst !== Math.floor(secondRank / 2) ||
          c.burst < 1)) ||
      (c.crit !== undefined && c.crit !== true) ||
      (c.serial === undefined
        ? c.rare !== undefined
        : c.crit !== undefined ||
          !Number.isSafeInteger(c.serial) ||
          c.serial < 1 ||
          c.serial >= nextLoot ||
          typeof c.rare !== "boolean")
    )
      throw Error("Invalid combat contact");
    const key = c.serial === undefined ? `${c.at}/${c.name}` : String(c.serial);
    if (seen.has(key)) throw Error("Duplicate combat contact");
    seen.add(key);
    last = c.at;
  }
}

type DrillSite = Target & { engine: string | null; hits: number; hp: number };
type Windup = Pick<DrillSite, "engine" | "hits"> & { charge: number; rootUntil: number };

export function canSweep(journeys: number, site: { springDrake?: boolean; hp: number }) {
  return journeys >= 42 && !!site.springDrake && site.hp > 0;
}

export function canRush(journeys: number, site: Pick<Windup, "engine">) {
  return journeys >= 36 && site.engine === "reaper";
}

export function reaperRush(journeys: number, site: Windup, fighters: number) {
  return canRush(journeys, site) && site.hits >= 2 && fighters === 1 && site.charge > 11;
}

export function basinStrike(journeys: number, site: Windup, fighters: number, tick: number) {
  if (!site.charge) site.charge = site.engine ? 28 : 21;
  if (tick < site.rootUntil) return false;
  // Relief can arrive mid-swing. Preserve all ten ticks of red warning.
  if (reaperRush(journeys, site, fighters)) site.charge--;
  return --site.charge === 0;
}

type Fighter = { site: unknown; state: string; style: string };
type Shot = {
  arrival: number;
  site: DrillSite;
  style: string;
  shooter: string;
  spirit?: number;
  crit?: boolean;
  damage?: number;
  hold?: number;
};

export function canGuard(journeys: number, site: DrillSite) {
  return journeys >= 30 && site.engine === "sower" && site.hp > 0 && site.hits < 2;
}

// The seed drill folds its guard after the second swing. Check the line
// at impact so a Sword can open a shot already in flight.
export function drillGuard(journeys: number, site: DrillSite, crew: readonly Fighter[]) {
  if (!canGuard(journeys, site)) return 0;
  let fighters = 0;
  for (const member of crew) {
    if (member.site !== site || member.state !== "fight") continue;
    if (member.style === "Sword") return 0;
    fighters++;
  }
  return fighters >= 2 ? 2 : 0;
}

export function basinShots(
  world: { tick: number; sites: DrillSite[]; crew: Fighter[]; shots: Shot[] },
  journeys: number,
  styles: Record<string, { damage: number }>,
  hit: (
    site: DrillSite,
    style: string,
    tick: number,
    name: string,
    crit: boolean | undefined,
    damage: number,
    hold?: number,
    spirit?: number,
  ) => void,
) {
  const { tick, shots } = world;
  for (const site of world.sites) expire(site, tick);
  for (const shot of shots) {
    if (shot.arrival !== tick) continue;
    const guard = drillGuard(journeys, shot.site, world.crew);
    const damage = shot.damage ?? styles[shot.style]!.damage;
    hit(
      shot.site,
      shot.style,
      tick,
      shot.shooter,
      shot.crit,
      Math.max(1, damage - guard),
      shot.hold,
      shot.spirit,
    );
  }
  if (shots.length) world.shots = shots.filter((shot) => tick < shot.arrival + 13);
}
