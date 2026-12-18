import { levelFor, MAX_LEVEL, MAX_XP, XP_TABLE } from "../packages/sim/src/skills.ts";

// IDs are save keys. Adding a trade leaves older ledgers untouched.
const trades = {
  hunting: "Hunting",
  engineering: "Engineering",
  hauling: "Hauling",
};
type Trade = keyof typeof trades;
type Citizen = {
  skill?: number;
  xp?: Partial<Record<Trade, number>>;
};

export function validate(member: Citizen) {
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

export const strokeXP = 60;
export const silverLevel = 30;
export const lensLevel = 35;
export const restartLevel = 40;
export const restartCharge = 4;
export const surgeLevel = 25;
export const surgeThreshold = 8;
export function shieldStroke(
  worker: Citizen | undefined,
  siege: { charge: number; reserve?: number; lens?: boolean; capacity?: number },
) {
  if (!worker) return 1;
  const level = engineeringLevel(worker);
  if (level >= restartLevel && siege.charge === 0 && siege.reserve === 0)
    return Math.min(restartCharge, siege.capacity ?? restartCharge);
  if (siege.lens && level >= lensLevel && siege.charge + 2 <= (siege.capacity ?? 0)) return 2;
  return !siege.reserve && siege.charge < surgeThreshold && level >= surgeLevel ? 2 : 1;
}

export function settleBasin(
  member: Citizen,
  scout: { saved: number; pendingHunting: number },
  wheel: boolean,
) {
  // Cap the count before multiplying so even old, large ledgers stay in safe integer range.
  if (scout.saved) award(member, "hauling", Math.min(MAX_XP, scout.saved) * (wheel ? 80 : 3));
  if (scout.pendingHunting) award(member, "hunting", scout.pendingHunting);
}

export function mastery(member: Citizen, trade: Trade) {
  return Math.floor(levelFor(member.xp?.[trade] ?? 0) / 10);
}
export const millLevel = 35;
export function flourYield(owner: Citizen | undefined, grain: number) {
  return grain + (owner && haulingLevel(owner) >= millLevel ? 8 : 4);
}

export const packLevel = 25;
export const recallLevel = 30;
export const transferLevel = 40;
export function fastReturn(
  owner: Citizen | undefined,
  runner: {
    recall?: boolean;
    bundle: number;
    state: string;
    site?: object;
    nextSite?: { stock: number } | null;
  },
) {
  if (!owner || runner.state !== "back" || runner.bundle <= 0) return;
  const level = haulingLevel(owner);
  if (runner.recall && level >= recallLevel) return "Fast recall";
  if (
    level >= transferLevel &&
    runner.nextSite &&
    runner.nextSite !== runner.site &&
    runner.nextSite.stock > 0
  )
    return "Fast delivery";
}
export const dashLevel = 2;
export const dashBonus = 25;
export const dashExample = "dash if ticks<=150";

export function haulingLevel(member: Citizen) {
  return levelFor(member.xp?.hauling ?? 0);
}

export const braceLevel = 2;
export const braceTicks = 30;

export function engineeringLevel(member: Citizen) {
  return levelFor(member.xp?.engineering ?? 0);
}

export function liftDuration(operator: Citizen, solo: boolean, glass: number) {
  return (
    (solo ? 700 : 470) +
    10 * mastery(operator, "engineering") +
    Math.min(90, Math.floor(glass / 3) * 20)
  );
}

export const snareLevel = 20;
export const snareTicks = 30;
export const aimLevel = 30;
export const aimDamage = 4;
export function aimedShot(
  archer: Citizen,
  style: string | undefined,
  pack: { snare?: number; entry?: number },
  tick: number,
) {
  return style === "Bow" &&
    pack.snare != null &&
    pack.entry != null &&
    tick > pack.entry &&
    tick <= pack.entry + snareTicks &&
    huntingLevel(archer) >= aimLevel
    ? aimDamage
    : 0;
}
export const parryLevel = 40;
export const counterLevel = 35;
export const counterDamage = 6;
export const counterTicks = 10;
export function counterShot(
  hunter: Citizen,
  style: string | undefined,
  pack: { charge: number; rootUntil?: number },
  tick: number,
) {
  return style === "Musket" &&
    pack.charge > 0 &&
    pack.charge <= counterTicks &&
    tick >= (pack.rootUntil ?? 0) &&
    huntingLevel(hunter) >= counterLevel
    ? counterDamage
    : 0;
}
export const guardXP = 4500;
export const riskXP = 1200;
const ranks = [10, 20, 30, 40, 50, 60, 70, 80, 90, 93, 96, 99];

export function huntingLevel(member: Citizen) {
  return levelFor(member.xp?.hunting ?? 0);
}

export function damage(member: Citizen) {
  const level = huntingLevel(member);
  return ranks.filter((rank) => rank <= level).length;
}

// Older saves paid trade XP alongside general skill. Only bridge the gap
// to the damage already earned. A pending delivery can complete a group of four.
export function migrate(member: Citizen, pending = 0) {
  if (!Object.hasOwn(member, "skill")) return;
  if (!Number.isSafeInteger(pending) || pending < 0 || !Number.isSafeInteger(pending * riskXP))
    throw Error("Invalid pending skill");
  const skill = member.skill;
  if (skill === undefined || !Number.isSafeInteger(skill) || skill < 0)
    throw Error("Invalid skill");
  const prior = mastery(member, "hunting");
  function floor(points: number) {
    const bonus = prior + Math.min(3, Math.floor(points / 4));
    return bonus ? (XP_TABLE[ranks[bonus - 1] as number] as number) : 0;
  }
  const target = Math.max(floor(skill), floor(skill + pending) - pending * riskXP);
  const xp = member.xp?.hunting ?? 0;
  if (target > xp) award(member, "hunting", target - xp);
  delete member.skill;
}

const abilities = {
  hunting: ["Snare", snareLevel, snareTicks / 10 + " s delay", "!else hunt snare"],
  engineering: ["Brace", braceLevel, "+" + braceTicks / 10 + " s on lift", "!else lift brace"],
  hauling: ["Dash", dashLevel, "+" + dashBonus + "% with loot", "!rule haul " + dashExample],
} as const;

export function ledger(member: Citizen) {
  return (Object.keys(trades) as Trade[]).map((trade) => {
    const xp = member.xp?.[trade] ?? 0;
    const level = levelFor(xp);
    const next = level === MAX_LEVEL ? xp + " XP" : xp + " / " + XP_TABLE[level + 1] + " XP";
    const bonus = trade === "hunting" ? damage(member) : mastery(member, trade);
    let effect =
      trade === "hunting"
        ? "+" + (bonus || 1) + " hunt damage"
        : trade === "engineering"
          ? "+" + (bonus || 1) + " s on the lift"
          : "Unload −" + ((bonus || 1) / 10).toFixed(1) + " s";
    if (trade === "engineering" && level >= 10)
      effect +=
        " · Shield ×2 below " + surgeThreshold + (level < surgeLevel ? " at " + surgeLevel : "");
    if (trade === "engineering" && level >= lensLevel)
      effect = "+" + bonus + " s lift · Shield ×2 <" + surgeThreshold + " or lens";
    else if (trade === "engineering" && level >= silverLevel)
      effect = "+" + bonus + " s lift · Shield ×2 <" + surgeThreshold + " · !help temper";
    if (trade === "hauling" && level >= 10)
      effect += level >= packLevel ? " · !help pack" : " · Pack at " + packLevel;
    if (trade === "hauling" && level >= packLevel)
      effect += level >= recallLevel ? " · !recall full pace" : " · Recall at " + recallLevel;
    if (trade === "hauling" && level >= millLevel)
      effect =
        "Unload −" +
        (bonus / 10).toFixed(1) +
        " s · !recall full · !mill → " +
        flourYield(member, 8) +
        " flour";
    if (trade === "hunting" && level >= counterLevel)
      effect =
        "+" +
        bonus +
        " · Snare Bow +" +
        aimDamage +
        " · Charge ≤" +
        counterTicks / 10 +
        "s Musket +" +
        counterDamage;
    else if (trade === "hunting" && level >= snareLevel)
      effect += " · Bow +" + aimDamage + " in Snare" + (level < aimLevel ? " at " + aimLevel : "");
    const [name, threshold, benefit, command] = abilities[trade];
    let ability =
      name + (level >= threshold ? " ready" : " at " + threshold) + " · 1 glass · " + benefit;

    if (trade === "hauling" && level >= transferLevel)
      ability = "Dash +" + dashBonus + "%/1 glass · New site → full pace";
    if (trade === "engineering" && level >= restartLevel)
      ability = "Brace +" + braceTicks / 10 + "s/1 glass · Shield + wheel empty → " + restartCharge;
    if (trade === "hunting" && level >= parryLevel)
      ability = "Snare " + snareTicks / 10 + "s/1 glass · Blade parries reaper hit 3";
    return [
      trades[trade] + " " + level,
      next,
      !bonus ? "Level 10 · " + effect : effect,
      ability,
      command,
    ];
  });
}

const milestones: Record<Trade, [number, string][]> = {
  hunting: [
    [snareLevel, "Snare"],
    [aimLevel, "Bow during Snare"],
    [counterLevel, "Musket counter"],
    [parryLevel, "Blade parry"],
  ],
  engineering: [
    [braceLevel, "Brace"],
    [surgeLevel, "Low shield ×2"],
    [silverLevel, "Silver temper"],
    [lensLevel, "Lens ×2"],
    [restartLevel, "Shield restart"],
  ],
  hauling: [
    [dashLevel, "Dash"],
    [packLevel, "Auto-stash"],
    [recallLevel, "Fast recall"],
    [millLevel, "Extra flour"],
    [transferLevel, "Fast delivery"],
  ],
};

export function skillReply(member: Citizen, message: string) {
  const keys = Object.keys(trades) as Trade[];
  const rows = ledger(member);
  if (message === "!skills")
    return {
      accepted: true,
      help:
        rows.map((row) => row[0] + " (" + row[1] + ")").join(" · ") +
        ". For unlocks, name a trade.",
      example: "!skills hunting",
    };
  const trade = keys.find((k) => message === "!skills " + k);
  if (!trade)
    return {
      accepted: false,
      hint: "Try !skills hunting, !skills engineering or !skills hauling.",
    };
  const xp = member.xp?.[trade] ?? 0;
  const level = levelFor(xp);
  const next = milestones[trade].find(([at]) => at > level);
  const bonus =
    trade === "hunting" ? ranks.find((n) => n > level) : Math.floor(level / 10) * 10 + 10;
  const at = Math.min(next?.[0] ?? Infinity, bonus ?? Infinity);
  const benefit =
    next?.[0] === at
      ? next[1]
      : { hunting: "Hunt damage", engineering: "Lift time", hauling: "Faster unload" }[trade];
  const goal =
    at <= MAX_LEVEL
      ? "Next: " + benefit + " at " + at + " in " + (XP_TABLE[at]! - xp) + " XP."
      : level === MAX_LEVEL
        ? "Max level."
        : "All trade bonuses unlocked.";
  const [title, progress, effect, ability, example] = rows[keys.indexOf(trade)]!;
  return {
    accepted: true,
    help: [
      title,
      progress,
      level >= 10 ? effect : null,
      level >= abilities[trade][1] ? ability : null,
      goal,
    ]
      .filter(Boolean)
      .join(" · "),
    example:
      level >= abilities[trade][1]
        ? example
        : "!help " + { hunting: "hunt", engineering: "lift", hauling: "haul" }[trade],
  };
}
