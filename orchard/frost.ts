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
};
type Pack = {
  guard?: string;
  rank: number;
  spirits?: Spirit[];
  shots?: { spirit?: number }[];
  contacts?: { spirit?: number }[];
};
type Hunter = { index: number; grip?: unknown; stun: number; stagger: number; knock: number };

export function brood(tier: number): Spirit[] {
  const max = 6 + Math.min(2, tier) * 2;
  return [0, 1].map(() => ({ health: max, max, aim: -1, windup: 0 }));
}

export function choose(pack: Pack, index: number) {
  const pair = pack.spirits;
  if (!pair) return;
  const first = index % 2;
  if (pair[first]!.health) return first;
  if (pair[1 - first]!.health) return 1 - first;
}

export function advance<T extends Hunter>(
  pack: Pack,
  hunters: T[],
  tick: number,
  cold: (hunter: T, ticks: number) => number,
) {
  if (!pack.spirits || pack.rank) return;
  for (const [i, spirit] of pack.spirits.entries()) {
    if (!spirit.health) continue;
    const target = hunters.find((h) => h.index === spirit.aim);
    if (!target) {
      spirit.aim = hunters[i % Math.max(1, hunters.length)]?.index ?? -1;
      spirit.windup = hunters.length ? 23 + i * 11 : 0;
      continue;
    }
    if (--spirit.windup > 0) continue;
    spirit.cast = tick;
    spirit.windup = 34;
    if (target.grip) continue;
    target.knock = tick;
    target.stagger = target.stun = Math.max(target.stun || 0, cold(target, 9));
  }
}

export function shattered(pack: Pack) {
  return !!pack.spirits?.every((s) => !s.health && s.cast === undefined);
}

export function validate(pack: Pack, tick: number, seats: number) {
  const valid = (n: number, max: number) => Number.isSafeInteger(n) && n >= 0 && n <= max;
  const pair = pack.spirits;
  if (pair !== undefined) {
    if (pack.guard !== "veil" || !Array.isArray(pair) || pair.length !== 2)
      throw Error("Invalid frost pack");
    for (const s of pair) {
      if (
        !s ||
        ![6, 8, 10].includes(s.max) ||
        !valid(s.health, s.max) ||
        (pack.rank && s.health) ||
        !valid(s.windup, 60) ||
        !(s.aim === -1 || valid(s.aim, seats - 1)) ||
        (s.aim === -1) !== (s.windup === 0) ||
        (s.health === 0) !== (s.fall !== undefined) ||
        [s.fall, s.cast, s.hit].some((at) => at !== undefined && !valid(at, tick))
      )
        throw Error("Invalid frost spirit");
    }
  }
  for (const event of [...(pack.shots ?? []), ...(pack.contacts ?? [])])
    if (event.spirit !== undefined && (!pair || !valid(event.spirit, 1)))
      throw Error("Invalid frost target");
}
