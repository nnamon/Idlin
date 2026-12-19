import * as programs from "./programs.ts";
import { damage } from "./progression.ts";

type Worker = programs.Actor & {
  school?: string;
  preference: number;
  destination?: number | null;
  expeditions: number;
  xp?: { hunting?: number; engineering?: number };
  contact?: number;
  stash: number;
  inlay: number;
  identity: number;
  role: number;
};
type Landing<T> = {
  crew: T[];
  tick: number;
  fuel: number;
  parts: number;
  oil: number;
  iron: number;
  dispatchGap: number;
};

export function allocate<T extends Worker>(town: Landing<T>) {
  const jobs = new Map<T, string>();
  for (const m of town.crew)
    if (m.plans) {
      const choice = programs.decide(
        m,
        "job",
        town.tick,
        { glass: m.stash, fuel: town.fuel, parts: town.parts },
        (a) => a === "quay" || town.crew.length >= 6,
      );
      if (choice !== "default") jobs.set(m, choice);
    }
  const preference = (m: T) => (jobs.has(m) ? (jobs.get(m) === "quay" ? -1 : 1) : m.preference);
  const trails = new Map([
    ["first", 0],
    ["second", 1],
    ["third", 2],
  ]);
  const trail = (m: T) => (jobs.has(m) ? trails.get(jobs.get(m)!) : m.destination);
  const score = (member: T) =>
    member.expeditions * 10 + member.stash + member.inlay - member.identity / 4294967296;
  const ordered = town.crew
    .slice()
    .sort(
      (first, second) => preference(second) - preference(first) || score(first) - score(second),
    );
  const requests = ordered.filter((member) => preference(member) === 1).length;
  const willing = ordered.filter((member) => preference(member) >= 0).length;
  const duties = [2, 3, 4, 0, 1];
  if (requests > ordered.length - 5 && ordered.length >= 6) {
    const batch = ordered.length < 10 ? 1 : 2;
    duties.length = 0;
    for (const [supply, raw, worker] of [
      [town.fuel, town.oil, 0],
      [town.parts, town.iron, 1],
    ] as const) {
      if (supply < 2) duties.push(worker + 2);
      if (raw < (2 - supply) * batch) duties.push(worker);
    }
    duties.push(4);
  }
  const heroes = ordered.some((m) => m.school) && ordered.length >= 6;
  const scouts = heroes
    ? willing
    : Math.max(
        0,
        Math.min(
          ordered.length - duties.length,
          willing,
          Math.max(requests, Math.ceil(ordered.length * 0.4), ordered.length - 12),
        ),
      );
  town.dispatchGap = Math.min(9, Math.floor(78 / Math.max(1, scouts - 1)));
  const parties: T[][] = [[], [], []];
  for (const member of ordered.slice(0, scouts))
    if (trail(member) != null) parties[trail(member)!]!.push(member);
  for (const member of ordered.slice(0, scouts))
    if (trail(member) == null) {
      const smallest = (heroes ? [parties[0]!, parties[2]!] : parties).reduce((best, party) =>
        party.length < best.length ? party : best,
      );
      smallest.push(member);
    }
  if (ordered.length > 20) {
    // Let new hunters reach their first damage bonus. Within each group,
    // rotate the hunters who last struck a blow to the rear.
    for (const [trail, party] of parties.entries()) {
      if (trail === 1 && party.length > 22) {
        // Winding earns Engineering. Give waiting volunteers a turn.
        party.sort(
          (a, b) =>
            preference(b) - preference(a) || (a.xp?.engineering ?? 0) - (b.xp?.engineering ?? 0),
        );
        continue;
      }
      party.sort(
        (a, b) =>
          preference(b) - preference(a) ||
          Number(damage(a) > 0) - Number(damage(b) > 0) ||
          (a.contact ?? 0) - (b.contact ?? 0) ||
          (a.xp?.hunting ?? 0) - (b.xp?.hunting ?? 0),
      );
    }
    town.dispatchGap = Math.max(2, town.dispatchGap);
  }
  // Only trade stations on the existing roster. Every essential job
  // keeps its worker and a later request cannot displace an earlier one.
  const roles = ["oil", "iron", "still", "forge", "lift", "first", "second", "third"];
  if (heroes) duties.splice(0, duties.length, 0, 1, 2, 3);
  const stations = ordered
    .slice(scouts)
    .map((_, i) => (ordered.length < 6 ? 0 : (duties[i] ?? (i - duties.length) % 2)));
  if (ordered.length >= 6) {
    const reserved = new Set();
    for (const [i, m] of ordered.slice(scouts).entries()) {
      if (!m.plans?.some((p) => p.context === "work")) continue;
      const station = (action: string) =>
        stations.findIndex((role, j) => !reserved.has(j) && roles[role] === action);
      const choice = programs.decide(
        m,
        "work",
        town.tick,
        { glass: m.stash, fuel: town.fuel, parts: town.parts },
        (a) => station(a) >= 0,
      );
      if (choice !== "default") {
        const j = station(choice);
        [stations[i], stations[j]] = [stations[j]!, stations[i]!];
        reserved.add(i);
      }
    }
  }
  for (const [rank, member] of ordered.entries()) {
    const duty = rank - scouts;
    const role =
      ordered.length < 6
        ? 0
        : duty < 0
          ? 5 + parties.findIndex((party) => party.includes(member))
          : stations[duty]!;
    member.role = role;
    programs.applied(member, "job", roles[role]!);
    if (duty >= 0 && ordered.length >= 6) programs.applied(member, "work", roles[role]!);
  }
  return { ordered, scouts, parties };
}
