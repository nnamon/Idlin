type School = "storm" | "frost" | "sun";
type Hero = {
  school?: School;
  stormCasts?: number;
  frostCasts?: number;
  sunCasts?: number;
  loot?: readonly { state: string; item: { rarity: string } }[];
  castAt?: number;
};
type Enemy = {
  rootUntil?: number;
  spirits?: Escort[];
  flankers?: Escort[];
};
type Escort = { health: number; windup: number; hit?: number; fall?: number };
type Hit = { spell: School; arcs?: number; twin?: true; ember?: 1 | 2 };

const cooldown = 32;
const thresholds = [0, 8, 25, 60, 120];
function rank(casts: number) {
  return thresholds.filter((t) => casts >= t).length;
}
export function equip(hero: Hero, order: string) {
  if (order !== "hero storm" && order !== "hero frost" && order !== "hero sun") return false;
  hero.school = order === "hero sun" ? "sun" : order === "hero storm" ? "storm" : "frost";
  return true;
}
function ember(hero: Hero) {
  let rare = false;
  for (const piece of hero.loot ?? []) {
    if (piece.state !== "worn") continue;
    if (piece.item.rarity === "unique") return 2;
    if (piece.item.rarity === "rare") rare = true;
  }
  return rare ? 1 : 0;
}
export function describe(hero: Hero) {
  const pick =
    "!hero storm for Chain Lightning, !hero frost for Frost Nova or !hero sun for Cleave";
  if (!hero.school) return pick;
  const storm = hero.school === "storm";
  const sun = hero.school === "sun";
  const count = (sun ? hero.sunCasts : storm ? hero.stormCasts : hero.frostCasts) ?? 0;
  const level = rank(count);
  const next = thresholds[level];
  const proc = ember(hero);
  const effect = sun
    ? level >= 3
      ? "Sweeps two escorts on each side."
      : "Hits neighbours. Twin Cleave at rank 3."
    : storm
      ? "Chains through up to " + (1 + level) + " other escorts."
      : "Freezes vulnerable packs for " + (4 + level) + " ticks.";
  const school = sun
    ? level >= 3
      ? "Sunbreaker · Twin Cleave"
      : "Sunbreaker · Cleave"
    : storm
      ? "Stormcaller · Chain Lightning"
      : "Frostbinder · Frost Nova";
  return (
    school +
    " " +
    level +
    " · " +
    (next ? next - count + " casts to rank " + (level + 1) : "Mastered") +
    ". Casts on hit with a 3.2s cooldown. " +
    effect +
    (proc === 2 ? " Unique embers burn the pack. " : proc ? " Rare embers hit the target. " : " ") +
    pick
  );
}

export function validate(hero: Hero, tick: number) {
  const { school, stormCasts, frostCasts, sunCasts, castAt } = hero;
  if (school !== undefined && school !== "storm" && school !== "frost" && school !== "sun")
    throw Error("Invalid hero school");
  if (
    castAt === undefined &&
    stormCasts === undefined &&
    frostCasts === undefined &&
    sunCasts === undefined
  )
    return;
  const total = (stormCasts ?? 0) + (frostCasts ?? 0) + (sunCasts ?? 0);
  if (
    !school ||
    castAt === undefined ||
    !Number.isSafeInteger(castAt) ||
    castAt < 1 ||
    castAt > tick ||
    [stormCasts, frostCasts, sunCasts].some(
      (v) => v !== undefined && (!Number.isSafeInteger(v) || v < 1),
    ) ||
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
  const key = spell === "sun" ? "sunCasts" : spell === "storm" ? "stormCasts" : "frostCasts";
  const count = hero[key] ?? 0;
  const level = rank(count);
  hero[key] = count + 1;
  hero.castAt = now;
  const group = enemy.spirits ?? enemy.flankers ?? [];
  let arcs = 0;
  let damage = 0;
  const mark: Hit = { spell };
  const proc = ember(hero);
  if (proc) mark.ember = proc;
  if (spell === "sun" && level >= 3) mark.twin = true;
  function wound(other: Escort, power: number) {
    const hit = Math.min(other.health, power);
    other.health -= hit;
    damage += hit;
    other.hit = tick;
    if (!other.health) other.fall = tick;
  }
  if (spell === "storm") {
    let remaining = 1 + level;
    for (const [i, other] of group.entries()) {
      if (i === slot || !other.health) continue;
      wound(other, 2 + level);
      arcs |= 1 << i;
      if (!--remaining) break;
    }
  } else if (spell === "frost") {
    const freeze = 4 + level;
    // Simultaneous novas share a freeze window.
    if ((enemy.rootUntil ?? 0) <= tick) {
      enemy.rootUntil = tick + freeze + 1;
      for (const other of group)
        if (other.health && other.windup) other.windup = Math.min(60, other.windup + freeze);
    }
  }
  // Cleave catches neighbours of the struck escort. Unique embers reach the whole pack.
  for (const [i, other] of group.entries()) {
    if (i === slot || !other.health) continue;
    const adjacent = slot !== undefined && slot >= 0 && Math.abs(i - slot) <= (mark.twin ? 2 : 1);
    const sweep = spell === "sun" && adjacent ? level + (mark.twin ? 3 : 1) : 0;
    const burn = mark.ember === 2 ? 2 : 0;
    if (sweep + burn) wound(other, sweep + burn);
  }
  if (arcs) mark.arcs = arcs;
  const primary =
    spell === "sun" ? 3 + level + (mark.twin ? 3 : 0) : spell === "storm" ? 2 + level : 1;
  return { mark, damage, bonus: primary + 2 * (mark.ember ?? 0) };
}
