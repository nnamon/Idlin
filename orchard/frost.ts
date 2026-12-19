// A spirit owns its own attack clock. Aim is a seat number, so a released
// bolt and its victim survive roster renames and owner restarts.
type Spirit = {
  health: number;
  max: number;
  aim: number;
  windup: number;
  hit?: number;
  fall?: number;
  cast?: number;
  fed?: number;
};
type Pack = {
  thorns?: boolean;
  nova?: boolean;
  leech?: boolean;
  guard?: string;
  engine?: string;
  rank: number;
  spirits?: Spirit[];
  flankers?: Spirit[];
  shots?: { spirit?: number }[];
  contacts?: { spirit?: number }[];
};
type Hunter = { index: number; grip?: unknown; stun: number; stagger: number; knock: number };

export function brood(tier: number): Spirit[] {
  const max = 6 + Math.min(2, tier) * 2;
  return [0, 1].map(() => ({ health: max, max, aim: -1, windup: 0 }));
}

export function herd(hunters: number): Spirit[] {
  return huntingPair(hunters > 22);
}

export function lynxes(hunters: number, leech = false): Spirit[] {
  if (leech && hunters < 10) return brood(0);
  if (!leech && hunters < 18) return huntingPair(hunters >= 6);
  // Oversized parties reach the den in separate files.
  const count = hunters >= (leech ? 14 : 23) && hunters <= 30 ? 6 : 4;
  return Array.from({ length: count }, () => ({ health: 24, max: 24, aim: -1, windup: 0 }));
}

function huntingPair(large: boolean): Spirit[] {
  const max = large ? 24 : 6;
  return [0, 1].map(() => ({ health: max, max, aim: -1, windup: 0 }));
}

export function gardenFlight(hunters: number): Spirit[] {
  if (hunters < 7) return brood(0);
  const count = hunters < 14 ? 4 : 6;
  const max = count === 4 ? 18 : 24;
  return Array.from({ length: count }, () => ({ health: max, max, aim: -1, windup: 0 }));
}

export function drones(hunters: number): Spirit[] {
  // Above 30, yardWait sends hunters in separate waves down the return lane.
  const count = hunters > 22 && hunters <= 30 ? 6 : hunters >= 10 ? 4 : 2;
  const max = count === 2 ? 6 : 24;
  return Array.from({ length: count }, () => ({ health: max, max, aim: -1, windup: 0 }));
}

// The first ten hunters use the original encounter. A pair of spirits
// shares the leader's health budget, so leave at least four points per
// hunter on the leader. Other escorts have independent health.
function escortHealth(pack: Pack, hunters: number, count: number) {
  if (hunters <= 10) return 0;
  const points = Math.min(pack.spirits && count === 2 ? 14 : 30, 2 * (hunters - 10));
  return Math.ceil((points * hunters) / count);
}
export function rally(pack: Pack, hunters: number) {
  const group = pack.spirits ?? pack.flankers;
  if (!group?.length) return;
  const health = escortHealth(pack, hunters, group.length);
  if (health > 24) for (const s of group) s.health = s.max = health;
}

export function sharedHealth(pack: Pack) {
  return pack.flankers?.[0]?.max === 6 ? 12 : 0;
}

export function haste(pack: Pack) {
  return (
    !pack.engine &&
    !pack.thorns &&
    !pack.nova &&
    !pack.leech &&
    !!pack.flankers?.some((hart) => hart.health)
  );
}

// Style rules run at assignment. Old checkpoints can have a leader without its escorts.
export function hazard(pack?: Pack) {
  if (!pack || pack.rank) return;
  if (pack.spirits?.some((s) => s.health)) return pack.guard === "drake" ? "brood" : "ward";
  if (!pack.flankers?.some((s) => s.health)) return;
  if (pack.engine === "reaper" || pack.engine === "dredger") return "drones";
  if (pack.engine === "sower") return "carts";
  if (pack.leech) return "leech";
  if (pack.thorns) return "thorns";
  if (pack.nova) return "nova";
  if (haste(pack)) return "haste";
}

export function choose(pack: Pack, index: number) {
  const pair = pack.spirits ?? pack.flankers;
  if (!pair) return;
  for (let i = 0; i < pair.length; i++) {
    const slot = (index + i) % pair.length;
    if (pair[slot]!.health) return slot;
  }
}

export function burst<T extends Hunter>(
  source: Spirit,
  hunters: T[],
  tick: number,
  exposure: (hunter: T) => number,
) {
  source.cast = tick;
  for (const hunter of hunters) {
    const stun = exposure(hunter);
    if (stun <= 0) continue;
    hunter.knock = tick;
    hunter.stagger = hunter.stun = Math.max(hunter.stun || 0, stun);
  }
}

export function advance<T extends Hunter>(
  pack: Pack,
  hunters: T[],
  tick: number,
  stagger: (hunter: T, ticks: number) => number,
  reeds = false,
) {
  const pair = pack.spirits ?? pack.flankers;
  if (!pair || pack.rank || pack.guard === "drake" || pack.thorns || pack.engine === "sower")
    return;
  const moths = pack.guard === "keeper";
  for (const [i, spirit] of pair.entries()) {
    if (!spirit.health || (pack.nova && spirit.cast !== undefined)) continue;
    if (
      // Once the amber warning appears, a late arrival cannot steal the bolt.
      ((pair.length === 2 && pack.flankers) || (moths && spirit.windup > 16)) &&
      spirit.aim >= 0 &&
      i === 1 &&
      hunters.length > 1 &&
      pair[0]!.aim === spirit.aim
    )
      spirit.aim = hunters.find((h) => h.index !== pair[0]!.aim)!.index;
    // Spread the salvo before the coils light. Keep the last 16 ticks on one target.
    if (
      pair.length > 2 &&
      spirit.windup > 16 &&
      pair.some((s, j) => j < i && s.health && s.aim === spirit.aim)
    ) {
      const free = hunters.find((h) => !pair.some((s) => s.health && s.aim === h.index));
      if (free) spirit.aim = free.index;
    }
    const target = hunters.find((h) => h.index === spirit.aim);
    if (!target) {
      spirit.aim = hunters[i % Math.max(1, hunters.length)]?.index ?? -1;
      spirit.windup = hunters.length
        ? pack.nova
          ? 20 + i * 21
          : pack.engine
            ? 22 + i * (pair.length > 2 ? 5 : 11)
            : pack.flankers
              ? reeds
                ? 32 + i * 8
                : 14 + i * 7
              : moths
                ? 18 + i * (pair.length > 2 ? 6 : 11)
                : 23 + i * 11
        : 0;
      continue;
    }
    if (--spirit.windup > 0) continue;
    if (pack.nova) {
      burst(spirit, hunters, tick, (h) => stagger(h, 16));
      spirit.aim = -1;
      spirit.windup = 0;
      continue;
    }
    spirit.cast = tick;
    spirit.windup = reeds ? 16 : moths ? 38 : pack.engine ? 36 : pack.flankers ? 24 : 34;
    if (((pack.spirits && !moths) || pack.leech || pack.engine === "dredger") && target.grip)
      continue;
    if (pack.leech && spirit.health < spirit.max) {
      spirit.health = Math.min(spirit.max, spirit.health + 2);
      spirit.fed = tick;
    }
    const stun = stagger(
      target,
      moths || pack.engine ? 12 : pack.leech ? 11 : pack.flankers ? 15 : 9,
    );
    if (stun <= 0) continue;
    target.knock = tick;
    target.stagger = target.stun = Math.max(target.stun || 0, stun);
  }
}

// The first cart ignites the other fuse. A ranged finish never lights it.
export function retreatThreshold(pack: Pack, slot: number, tick: number, tier: number) {
  if (pack.engine !== "sower" || tier < 2) return 0;
  const lit = pack.flankers?.[1 - slot]?.cast;
  if (lit === undefined || tick < lit || tick - lit > 40) return 0;
  // The first blast can stagger a sword fighter for up to 18 ticks.
  return tick - lit <= 18 ? 16 : 18;
}

type Fighter = Hunter & {
  strike: number;
  fighting: boolean;
  direction: number;
  action: string;
};

export function powderBurst<T extends Fighter>(
  pack: Pack,
  slot: number,
  hunters: T[],
  tick: number,
  tier: number,
  exposure: (hunter: T) => number,
) {
  const threshold = retreatThreshold(pack, slot, tick, tier);
  const driven: T[] = [];
  burst(pack.flankers![slot]!, hunters, tick, (hunter) => {
    const stun = exposure(hunter);
    if (!threshold || stun < threshold) return stun;
    hunter.knock = tick;
    hunter.stagger = stun;
    hunter.stun = hunter.strike = 0;
    hunter.fighting = false;
    hunter.direction = -1;
    hunter.action = "Driven back by powder";
    driven.push(hunter);
    return 0;
  });
  return driven;
}

export function shattered(pack: Pack) {
  if (pack.flankers) {
    if (pack.engine || pack.nova || pack.thorns)
      return pack.flankers.every((drone) => !drone.health && drone.cast === undefined);
    if (pack.leech) return pack.flankers.every((cat) => !cat.health && cat.fed === undefined);
    const cats = pack.flankers;
    return cats.every((cat, i) => {
      const mate = cats[i ^ 1];
      return (
        cat.fall !== undefined && mate?.fall !== undefined && Math.abs(cat.fall - mate.fall) <= 10
      );
    });
  }
  return !!pack.spirits?.every((s) => !s.health && s.cast === undefined);
}

// The leader steps in as the last front-rank enemy falls. Its opening
// attack resolves before the first sword swings can land on tick ten.
export const shockDelay = 8;
export function leaderGrade(pack: Pack) {
  const escorts = pack.flankers ?? pack.spirits;
  if (!escorts?.length) return;
  return pack.guard === "keeper" || escorts.length >= 4 ? "rare" : "magic";
}

export function shockwave(pack: Pack & { snare?: number }) {
  if (pack.rank !== 1 || pack.snare !== undefined || leaderGrade(pack) !== "rare") return false;
  // A lone moth cannot power the keeper's blast. Silencing both earns the roll.
  if (pack.guard === "keeper" && pack.spirits?.length === 2)
    return pack.spirits.every((s) => s.cast !== undefined);
  return !shattered(pack);
}

export function rewardNotice(pack: Pack) {
  if (pack.engine) {
    const result = pack.engine === "sower" ? "Carts defused" : "Drones silenced";
    return result + " · extra rare roll on the core";
  }
  if (pack.guard === "keeper") return "Moths silenced · extra rare roll on the keeper";
  if (pack.guard === "drake") return "Brood silenced · extra rare roll on the elder";
  if (pack.thorns) return "Thorns avoided · extra rare roll on the elder";
  if (pack.nova) return "Frost Nova stopped · extra rare roll on the elder";
  if (pack.leech) return "Leech denied · extra rare roll on the elder";
  if (pack.flankers) return "Haste broken · extra rare roll on the elder";
  return "Frost ward broken · extra rare roll on the elder";
}

export function validate(
  pack: Pack,
  tick: number,
  seats: number,
  site?:
    | "keeper"
    | "drake"
    | "mere"
    | "ridge"
    | "den"
    | "orchard"
    | "shelf"
    | "reaper"
    | "sower"
    | "dredger",
  hunters = 0,
) {
  const valid = (n: number, max: number) => Number.isSafeInteger(n) && n >= 0 && n <= max;
  const pair = pack.spirits ?? pack.flankers;
  if (pack.thorns !== undefined && (site !== "mere" || pack.thorns !== true || !pack.flankers))
    throw Error("Invalid Thorns pack");
  if (pack.nova !== undefined && (site !== "ridge" || pack.nova !== true || !pack.flankers))
    throw Error("Invalid Frost Nova pack");
  if (pack.leech !== undefined && (site !== "shelf" || pack.leech !== true || !pack.flankers))
    throw Error("Invalid Leech pack");
  if (pair !== undefined || pack.spirits !== undefined) {
    const moths = site === "keeper" && pack.guard === "keeper";
    const brood = site === "drake" && pack.guard === "drake";
    const herd = pack.flankers !== undefined;
    const den =
      (site === "den" || (site === "shelf" && pack.leech)) &&
      herd &&
      Array.isArray(pair) &&
      (pair.length === 4 || pair.length === 6);
    const squad =
      site === "reaper" &&
      pack.engine === "reaper" &&
      herd &&
      Array.isArray(pair) &&
      (pair.length === 4 || pair.length === 6);
    const flight =
      moths && !herd && Array.isArray(pair) && (pair.length === 4 || pair.length === 6);
    const machine =
      (site === "reaper" || site === "sower" || site === "dredger") && pack.engine === site;
    if (
      (herd
        ? (!machine &&
            (pack.engine ||
              (site !== "orchard" &&
                site !== "den" &&
                !pack.nova &&
                !pack.leech &&
                !pack.thorns))) ||
          pack.spirits !== undefined ||
          pack.guard
        : !brood && !moths && pack.guard !== "veil") ||
      !Array.isArray(pair) ||
      (!squad && !flight && !den && pair.length !== 2)
    )
      throw Error("Invalid frost pack");
    const strength = escortHealth(pack, hunters, pair.length);
    const rallied = strength > 24 && pair.every((s) => s?.max === strength);
    for (const s of pair) {
      if (
        !s ||
        (!rallied &&
          (flight
            ? s.max !== (pair.length === 4 ? 18 : 24)
            : squad || den
              ? s.max !== 24
              : herd
                ? ![6, 24].includes(s.max) || s.max !== pair[0]!.max
                : ![6, 8, 10].includes(s.max))) ||
        (!rallied &&
          ((pack.leech && !den) ||
            pack.nova ||
            pack.thorns ||
            (moths && !flight) ||
            (machine && !squad)) &&
          s.max !== 6) ||
        (s.fed !== undefined && (!pack.leech || s.cast === undefined || !valid(s.fed, s.cast))) ||
        !valid(s.health, s.max) ||
        (pack.rank && s.health) ||
        (pack.thorns &&
          (s.aim !== -1 || (s.cast !== undefined && (s.hit === undefined || s.cast > s.hit)))) ||
        (pack.nova && s.cast !== undefined && s.aim !== -1) ||
        (site === "sower" && (s.aim !== -1 || (s.cast !== undefined && s.cast !== s.fall))) ||
        !valid(s.windup, 60) ||
        !(s.aim === -1 || valid(s.aim, seats - 1)) ||
        (brood
          ? (!rallied && s.max !== 6) ||
            s.windup !== 0 ||
            (s.aim === -1) !== (s.cast === undefined) ||
            (s.cast !== undefined && (s.hit === undefined || s.cast > s.hit))
          : (s.aim === -1) !== (s.windup === 0)) ||
        (s.health === 0) !== (s.fall !== undefined) ||
        [s.fall, s.cast, s.hit].some((at) => at !== undefined && !valid(at, tick))
      )
        throw Error("Invalid frost spirit");
    }
  }
  for (const event of [...(pack.shots ?? []), ...(pack.contacts ?? [])])
    if (event.spirit !== undefined && (!pair || !valid(event.spirit, pair.length - 1)))
      throw Error("Invalid frost target");
}
