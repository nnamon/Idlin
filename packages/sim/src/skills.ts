// Skills: experience per skill, and the level it makes, from 1 to 99. Only
// adventurers have skills. Experience only comes from doing the thing; see
// `gainXp` for who calls it. Melee and Hitpoints come from kills, split by
// damage (`killXp`, `splitByDamage`).

/**
 * Every skill, in the order an actor's `xp` list holds them. Programs name a
 * skill by its position, so the order is permanent: append only.
 */
export const SKILLS = ["melee", "hitpoints", "woodcutting", "fishing", "cooking"] as const;
export type Skill = (typeof SKILLS)[number];

export const MAX_LEVEL = 99;
/** Experience stops counting here, so it always fits in 32 bits. */
export const MAX_XP = 200_000_000;
/** 2^(r/7) for r = 0 to 6, in millionths, so the curve needs no floating point. */
const SEVENTH_ROOTS = [1_000_000, 1_104_090, 1_219_014, 1_345_900, 1_485_994, 1_640_671, 1_811_447];

/** `n / d` rounded down, for whole n >= 0 and d > 0, without a floating-point division. */
const div = (n: number, d: number): number => (n - (n % d)) / d;

/**
 * What a kill of a monster of rank weight `weight` at level `level` gives:
 * `weight * (40 + M) / 40`, rounded down (docs/plan.md, section 2.3). Fodder
 * gives 1 below level 40, 2 from 40 and 3 from 80.
 */
export const killXp = (weight: number, level: number): number => div(weight * (40 + level), 40);

/**
 * Splits `total` experience among those who damaged a monster, in proportion
 * to the damage each did. `dealt` is `[id, damage]` pairs with every damage
 * at least 1. Each gets `total * damage / all damage`, rounded down; what that
 * leaves, which is less than one each, goes one at a time to the largest
 * remainders `total * damage mod all damage`, then to whoever did more
 * damage, then to the lower id. The parts always add up to `total`. Returns
 * the parts in the order of `dealt`.
 */
export function splitByDamage(
  total: number,
  dealt: readonly (readonly [number, number])[],
): number[] {
  const all = dealt.reduce((sum, [, damage]) => sum + damage, 0);
  if (all <= 0 || total <= 0) return dealt.map(() => 0);
  const parts = dealt.map(([, damage]) => div(total * damage, all));
  let left = total - parts.reduce((sum, n) => sum + n, 0);
  const order = dealt.map(([id, damage], i) => ({ i, id, damage, rest: (total * damage) % all }));
  order.sort((p, q) => q.rest - p.rest || q.damage - p.damage || p.id - q.id);
  for (const { i } of order) {
    if (left === 0) break;
    parts[i] = (parts[i] as number) + 1;
    left--;
  }
  return parts;
}

/**
 * XP_TABLE[level] is the experience that level starts at; XP_TABLE[1] is 0.
 * Each level needs about a tenth more than the one before: going from level
 * l to l + 1 adds l + 300 * 2^(l/7) points, and the experience is a quarter
 * of the points, rounded down. Level 2 is at 83, level 99 at about 13 million.
 */
export const XP_TABLE: readonly number[] = (() => {
  const table = [0, 0];
  let points = 0;
  for (let level = 1; level < MAX_LEVEL; level++) {
    const r = level % 7;
    const doublings = 2 ** div(level, 7);
    points += level + div(300 * doublings * (SEVENTH_ROOTS[r] as number), 1_000_000);
    table.push(div(points, 4));
  }
  return Object.freeze(table);
})();

/** The level `xp` experience makes: 1 to MAX_LEVEL. */
export function levelFor(xp: number): number {
  let level = 1;
  while (level < MAX_LEVEL && (XP_TABLE[level + 1] as number) <= xp) level++;
  return level;
}

/** A fresh list of experience, all 0, one entry per skill. */
export const noXp = (): number[] => new Array<number>(SKILLS.length).fill(0);

/**
 * Adds `amount` experience in `skill` to the list `xp`, up to MAX_XP, and
 * returns the new level if it went up, or 0 if it did not.
 */
export function gainXp(xp: number[], skill: Skill, amount: number): number {
  const index = SKILLS.indexOf(skill);
  const before = xp[index] as number;
  if (amount <= 0) return 0;
  const after = Math.min(MAX_XP, before + amount);
  xp[index] = after;
  const level = levelFor(after);
  return level > levelFor(before) ? level : 0;
}
