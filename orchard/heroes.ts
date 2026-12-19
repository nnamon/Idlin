type School = "storm" | "frost";
type Hero = {
  school?: School;
  stormCasts?: number;
  frostCasts?: number;
  castAt?: number;
};
type Enemy = {
  rootUntil?: number;
  spirits?: Escort[];
  flankers?: Escort[];
};
type Escort = { health: number; windup: number; hit?: number; fall?: number };
type Hit = { spell?: School; arcs?: number };

const cooldown = 32;
const thresholds = [0, 8, 25, 60, 120];
function rank(casts: number) {
  return thresholds.filter((t) => casts >= t).length;
}
export function equip(hero: Hero, order: string) {
  if (order !== "hero storm" && order !== "hero frost") return false;
  hero.school = order === "hero storm" ? "storm" : "frost";
  return true;
}
export function describe(hero: Hero) {
  const pick = "!hero storm for Chain Lightning or !hero frost for Frost Nova";
  if (!hero.school) return pick;
  const storm = hero.school === "storm";
  const count = (storm ? hero.stormCasts : hero.frostCasts) ?? 0;
  const level = rank(count);
  const next = thresholds[level];
  const school = storm ? "Stormcaller · Chain Lightning" : "Frostbinder · Frost Nova";
  return (
    school +
    " " +
    level +
    " · " +
    (next ? next - count + " casts to rank " + (level + 1) : "Mastered") +
    ". Casts on hit every 3.2s. " +
    pick
  );
}

export function validate(hero: Hero, tick: number) {
  const { school, stormCasts, frostCasts, castAt } = hero;
  if (school !== undefined && school !== "storm" && school !== "frost")
    throw Error("Invalid hero school");
  if (castAt === undefined && stormCasts === undefined && frostCasts === undefined) return;
  const total = (stormCasts ?? 0) + (frostCasts ?? 0);
  if (
    !school ||
    castAt === undefined ||
    !Number.isSafeInteger(castAt) ||
    castAt < 1 ||
    castAt > tick ||
    [stormCasts, frostCasts].some((v) => v !== undefined && (!Number.isSafeInteger(v) || v < 1)) ||
    !total ||
    total > 1 + Math.floor((castAt - 1) / cooldown)
  )
    throw Error("Invalid hero practice");
}

// Use the owner's continuous clock for cooldowns. Basin effects use local ticks.
export function cast(
  hero: Hero | undefined,
  now: number,
  enemy: Enemy,
  tick: number,
  slot: number | undefined,
) {
  if (!hero?.school || now - (hero.castAt ?? -cooldown) < cooldown) return;
  const spell = hero.school;
  const key = spell === "storm" ? "stormCasts" : "frostCasts";
  const count = hero[key] ?? 0;
  const level = rank(count);
  hero[key] = count + 1;
  hero.castAt = now;
  const group = enemy.spirits ?? enemy.flankers ?? [];
  let arcs = 0;
  let damage = 0;
  if (spell === "storm") {
    let remaining = 1 + level;
    for (const [i, other] of group.entries()) {
      if (i === slot || !other.health) continue;
      const hit = Math.min(other.health, 2 + level);
      other.health -= hit;
      damage += hit;
      other.hit = tick;
      if (!other.health) other.fall = tick;
      arcs |= 1 << i;
      if (!--remaining) break;
    }
  } else {
    const freeze = 4 + level;
    // Simultaneous novas share a freeze window.
    if ((enemy.rootUntil ?? 0) <= tick) {
      enemy.rootUntil = tick + freeze + 1;
      for (const other of group)
        if (other.health && other.windup) other.windup = Math.min(60, other.windup + freeze);
    }
  }
  const mark: Hit = { spell };
  if (arcs) mark.arcs = arcs;
  return { mark, damage, bonus: spell === "storm" ? 2 + level : 1 };
}
