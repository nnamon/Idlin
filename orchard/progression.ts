import { levelFor, MAX_LEVEL, MAX_XP, XP_TABLE } from "../packages/sim/src/skills.ts";

// IDs are save keys. Adding a trade leaves older ledgers untouched.
const trades = {
  hunting: "Hunting",
  engineering: "Engineering",
  hauling: "Hauling",
};
type Trade = keyof typeof trades;
type Citizen = {
  skill: number;
  xp?: Partial<Record<Trade, number>>;
};

export function validate(member: Citizen) {
  if (!Number.isSafeInteger(member.skill) || member.skill < 0) throw Error("Invalid skill");
  if (member.xp === undefined) return;
  if (
    !member.xp ||
    typeof member.xp !== "object" ||
    Array.isArray(member.xp) ||
    Object.entries(member.xp).some(
      ([key, value]) =>
        !Object.hasOwn(trades, key) || !Number.isInteger(value) || value < 0 || value > MAX_XP,
    )
  )
    throw Error("Invalid experience");
}

export function award(member: Citizen, trade: Trade, amount: number) {
  if (!Object.hasOwn(trades, trade) || !Number.isSafeInteger(amount) || amount <= 0)
    throw Error("Invalid experience award");
  member.xp ??= {};
  member.xp[trade] = Math.min(MAX_XP, (member.xp[trade] ?? 0) + amount);
}

export function mastery(member: Citizen, trade: Trade) {
  return Math.floor(levelFor(member.xp?.[trade] ?? 0) / 10);
}
export function damage(member: Citizen) {
  return Math.min(3, Math.floor(member.skill / 4)) + mastery(member, "hunting");
}

export function ledger(member: Citizen) {
  return (Object.keys(trades) as Trade[]).map((trade) => {
    const xp = member.xp?.[trade] ?? 0;
    const level = levelFor(xp);
    const next = level === MAX_LEVEL ? xp + " XP" : xp + " / " + XP_TABLE[level + 1] + " XP";
    const bonus = mastery(member, trade);
    const effect =
      trade === "hunting"
        ? "+" + (bonus || 1) + " hunt damage"
        : trade === "engineering"
          ? "+" + (bonus || 1) + " s on the lift"
          : ((bonus || 1) / 10).toFixed(1) + " s faster unloading";
    return [trades[trade] + " " + level, next, bonus ? effect : "Level 10 · " + effect];
  });
}
