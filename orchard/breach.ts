import * as heroes from "./heroes.ts";
import * as loot from "./loot.ts";
import * as programs from "./programs.ts";
import * as progression from "./progression.ts";

export const opening = 1;
export const limit = 1200;
export const zones = ["edge", "keep", "titan"] as const;
type Citizen = programs.Actor &
  Parameters<typeof loot.resolveHit>[0] &
  Parameters<typeof heroes.equip>[0] &
  Parameters<typeof progression.damage>[0] & {
    index: number;
    zone?: string;
    guarding?: boolean;
    deaths?: number;
    life?: number;
    blockAt?: number;
    fallenAt?: number;
    woundedAt?: number;
  };
type Town = Omit<Parameters<typeof loot.drop>[0], "crew"> & { tick: number; crew: Citizen[] };
type Fighter = {
  zone: number;
  hp: number;
  max: number;
  strike: number;
  hit: number;
  fall: number;
  guard: number;
  wins: number;
  wager: boolean;
  blocking?: boolean;
};
type Foe = { health: number; max: number; windup: number; hit: number; fall: number };
type Band = {
  hp: number;
  max: number;
  phase: number;
  wave: number;
  charge: number;
  rootUntil: number;
  hit: number;
  fall: number;
  slam: number;
  attack: number;
  flankers: Foe[];
};
type Effect = {
  at: number;
  zone: number;
  index: number;
  slot: number;
  spell?: string;
  twin?: true;
  ember?: 1 | 2;
  arcs?: number;
  rarity?: string;
  serial?: number;
  crit?: boolean;
};
type Battle = {
  rime?: true;
  tier?: number;
  tick: number;
  end: number;
  party: Fighter[];
  bands: Band[];
  effects: Effect[];
};

export function prepare(crew: Citizen[]) {
  for (const m of crew) m.school ??= m.identity % 2 ? "storm" : "frost";
}
export function order(m: Citizen, command: string) {
  if (command === "risk auto") {
    delete m.zone;
    delete m.guarding;
    return true;
  }
  if (command === "risk guard" || command === "risk press") {
    m.guarding = command === "risk guard";
    return true;
  }
  const zone = zones.find((z) => command === "risk " + z);
  if (!zone) return false;
  m.zone = zone;
  return true;
}
function zoneFor(m: Citizen) {
  return m.zone === undefined
    ? m.index % 5 === 1
      ? 0
      : m.index % 5 === 2
        ? 1
        : 2
    : zones.findIndex((z) => z === m.zone);
}
export function describe(m: Citizen, battle?: Battle, onTrail = false) {
  const h = battle?.party[m.index];
  let current = "";
  if (h) {
    const health = h.hp ? h.hp + "/" + h.max + " HP" : "fallen";
    const stake = h.wager ? (h.hp ? "gear at stake" : "worn gear lost") : "gear protected";
    const tier = h.zone === 2 && battle?.tier ? " +" + battle.tier : "";
    const target = h.zone === 2 && battle?.rime ? "Rime Queen (cold)" : zones[h.zone];
    current = "Now · " + target + tier + " · " + health + " · " + stake + ". ";
  } else if (onTrail && m.life !== undefined) {
    current = m.life ? "Trail · " + m.life + " HP. " : "Fallen until next landing. ";
  }
  const pieces = m.loot ?? [];
  const free = loot.capacity - loot.load(pieces);
  const room = free + loot.stashCapacity - loot.stashed(pieces);
  const space =
    room >= 3
      ? ""
      : room
        ? " Room for " + room + "/3 Titan drops."
        : " No room for Titan drops. Check !bag.";
  return (
    current +
    "Next breach · " +
    zones[zoneFor(m)] +
    (m.zone === undefined ? " (auto)" : "") +
    " · " +
    (m.guarding ? "guard" : "press") +
    "." +
    (!free && room ? " Trail bag full. Check !bag." : "") +
    space +
    " !risk edge skips leaders. !risk keep or !risk titan stakes worn gear. !risk guard, !risk press or !risk auto. !help defence. !ready N equips at departure."
  );
}
export function validateChoice(m: Citizen, now: number) {
  const valid = (v: number | undefined, max: number) =>
    v === undefined || (Number.isSafeInteger(v) && v >= 0 && v <= max);
  if (
    !valid(m.life, 200) ||
    !valid(m.fallenAt, now) ||
    !valid(m.woundedAt, now) ||
    !valid(m.blockAt, now + 14) ||
    (m.life === 0) !== (m.fallenAt !== undefined)
  )
    throw Error("Invalid hero injury");
  if (zoneFor(m) < 0 || (m.guarding !== undefined && typeof m.guarding !== "boolean"))
    throw Error("Invalid hero risk");
}
function minions(zone: number, count: number, wave: number) {
  const max =
    (zone === 2 ? 7 : zone === 1 ? 10 : 5) + Math.ceil(count * (zone === 2 ? 2 : 3)) + wave;
  return Array.from({ length: zone + 4 }, () => ({
    health: max,
    max,
    windup: 0,
    hit: -100,
    fall: -100,
  }));
}
function band(zone: number, count: number, wave: number, tier = 0): Band {
  const max =
    (zone === 2 ? 180 : zone === 1 ? 48 : 24) * Math.max(1, count) + (wave + tier) * count * 3;
  return {
    hp: max,
    max,
    phase: 1,
    wave,
    charge: zone === 2 ? 54 : 42,
    rootUntil: 0,
    hit: -100,
    fall: -100,
    slam: -100,
    attack: 0,
    flankers: minions(zone, count, wave + tier),
  };
}
export function brace(
  m: Citizen,
  hp: number,
  friends: number,
  phase: number,
  now: number,
  automatic = false,
  rare = false,
) {
  const choice = programs.decide(m, "defence", now, { hp, friends, phase, rare: Number(rare) });
  const guard = choice === "default" ? (m.guarding ?? automatic) : choice === "guard";
  programs.applied(m, "defence", guard ? "guard" : "press");
  return guard;
}
export function vitality(m: Citizen) {
  return 55 + Math.min(35, progression.damage(m) * 5) + loot.worn(m).length * 5;
}
export function pulse(entry: number, tick: number) {
  return 64 - ((tick - entry) % 64);
}
export function onTrail(
  m: Citizen,
  now: number,
  entry: number,
  friends: number,
  depth: number,
  element: "lightning" | "cold" | "fire",
  armed = false,
) {
  m.life ??= vitality(m);
  const remaining = pulse(entry, now);
  const rare = armed && now - entry <= 64;
  if (remaining === 14) {
    const aloneAtStart = depth === 0 && friends === 0;
    m.blockAt = brace(m, m.life, friends, 2, now, aloneAtStart || m.life <= 35, rare)
      ? now + 14
      : 0;
  }
  if (remaining === 64 && now > entry) {
    const roll = Math.imul(m.identity ^ now, 0x9e3779b9) >>> 28;
    const raw = loot.stagger(m, 13 + roll + Math.min(14, depth * 2) + (rare ? 16 : 0), element);
    m.life = Math.max(0, m.life - (m.blockAt === now ? Math.ceil(raw / 4) : raw));
    m.woundedAt = now;
    if (!m.life) {
      m.fallenAt = now;
      m.deaths = (m.deaths ?? 0) + 1;
      return "fallen";
    }
  }
  return m.blockAt && m.blockAt >= now ? "guard" : "press";
}
// The first two visits use the base encounter. Freeze the tier on entry
// so a checkpoint from an earlier voyage never gains damage mid-fight.
export function start(crew: Citizen[], journeys = 0): Battle {
  const tier = Math.max(0, Math.min(4, Math.floor(journeys / 6) - 1));
  prepare(crew);
  const party = crew.map((m) => {
    const max = vitality(m);
    return {
      zone: zoneFor(m),
      hp: max,
      max,
      strike: -100,
      hit: -100,
      fall: -100,
      guard: -100,
      wins: 0,
      wager: m.zone === "keep" || m.zone === "titan",
    };
  });
  return {
    ...(tier ? { tier } : {}),
    ...(journeys >= 24 && journeys % 12 === 0 ? { rime: true as const } : {}),
    tick: 0,
    end: 0,
    party,
    bands: zones.map((_, zone) =>
      band(zone, party.filter((h) => h.zone === zone).length, 0, zone === 2 ? tier : 0),
    ),
    effects: [],
  };
}
export function warning(zone: number, phase: number) {
  return zone === 2 ? 12 + phase * 2 : 10;
}
function victory(town: Town, b: Battle, zone: number, group: Citizen[]) {
  for (const m of group) {
    const h = b.party[m.index]!;
    h.wins++;
    h.hp = Math.min(h.max, h.hp + (zone === 0 ? 16 : 9));
    progression.award(m, "hunting", zone === 2 ? 300 : zone === 1 ? 90 : 36);
    if (zone === 0 && h.wins % 2) continue;
    for (let n = 0; n < (zone === 2 ? 3 : 1); n++) {
      if (loot.drop(town, m, zone > 0, zone === 2 ? "titan" : "hunt") === undefined) break;
      const piece = m.loot!.at(-1)!;
      if (piece.state === "carried") piece.state = "stored";
      b.effects.push({
        at: b.tick,
        index: m.index,
        zone,
        slot: -1,
        rarity: piece.item.rarity,
        serial: piece.id,
      });
    }
  }
}
function strike(town: Town, b: Battle, zone: number, enemy: Band, m: Citizen) {
  const h = b.party[m.index]!;
  if (b.tick - h.strike < 13 - loot.recoveryGain(m)) return;
  if ((h.blocking ?? m.guarding) && enemy.charge <= warning(zone, enemy.phase)) return;
  h.strike = b.tick;
  const slot = enemy.flankers.findIndex((f) => f.health > 0);
  const target = enemy.flankers[slot];
  const held = enemy.rootUntil;
  const cast = heroes.cast(m, town.tick, enemy, b.tick, slot);
  // A shattered freeze leaves the next twenty ticks immune to another nova.
  if (held > 0 && b.tick < held + 20) enemy.rootUntil = held;
  const roll = loot.resolveHit(m, town.tick, 4 + Math.min(10, progression.damage(m)));
  const damage = roll.damage + (cast?.bonus ?? 0);
  b.effects.push({ at: b.tick, zone, index: m.index, slot, crit: roll.crit, ...cast?.mark });
  if (target) {
    target.hit = b.tick;
    target.health = Math.max(0, target.health - damage);
    if (!target.health) target.fall = b.tick;
    return;
  }
  enemy.hit = b.tick;
  enemy.hp = Math.max(0, enemy.hp - damage);
  if (!enemy.hp) enemy.fall = b.tick;
  else if (zone === 2 && enemy.phase < 3 && enemy.hp * 3 <= enemy.max * (3 - enemy.phase)) {
    enemy.phase++;
    enemy.flankers = minions(zone, b.party.filter((s) => s.zone === zone).length, enemy.phase);
    enemy.charge = 36;
  }
}
function slam(b: Battle, zone: number, enemy: Band, group: Citizen[]) {
  enemy.slam = b.tick;
  const adds = enemy.flankers.filter((s) => s.health > 0).length;
  const power =
    zone === 2
      ? 9 + (enemy.phase + (b.tier ?? 0)) * 3 + adds
      : zone === 1
        ? 7 + adds + enemy.wave
        : 3;
  const ice = zone === 2 && b.rime;
  const second = enemy.attack % 2 === 1;
  const guards = group.filter((m) => {
    const h = b.party[m.index]!;
    return (h.blocking ?? m.guarding) && b.tick - h.strike >= warning(zone, enemy.phase);
  });
  // Count the defenders before anyone falls. Half the raid guarding gives full cover.
  const cover =
    zone === 2 && second ? Math.min(6, Math.ceil((12 * guards.length) / group.length)) : 0;
  for (const m of group) {
    const h = b.party[m.index]!;
    const blocked = guards.includes(m);
    // Each surviving escort adds another shard to the opening volley.
    const strength = power + (ice && !second ? adds * 2 : 0);
    const raw = loot.stagger(
      m,
      blocked ? strength : strength - cover,
      ice ? "cold" : second ? "lightning" : "fire",
    );
    delete h.blocking;
    if (blocked) h.guard = b.tick;
    h.hit = b.tick;
    h.hp = Math.max(0, h.hp - (blocked ? Math.ceil(raw / 3) : raw));
    if (!h.hp && loot.tearHoist(m)) h.hp = 1;
    if (!h.hp) {
      h.fall = b.tick;
      m.deaths = (m.deaths ?? 0) + 1;
    }
  }
  enemy.attack++;
  enemy.charge = ice
    ? second
      ? 54
      : 39 - 3 * enemy.phase
    : zone === 2
      ? 58 - 7 * enemy.phase
      : 44;
}
export function step(town: Town, b: Battle) {
  b.tick++;
  b.effects = b.effects.filter((e) => b.tick - e.at < (e.serial ? 36 : 10));
  if (b.end) return;
  let fighting = false;
  for (const [zone, enemy] of b.bands.entries()) {
    const group = town.crew.filter((m) => {
      const h = b.party[m.index]!;
      return h.zone === zone && h.hp > 0;
    });
    if (!group.length) continue;
    if (!enemy.hp) {
      if (zone === 2) continue;
      fighting = true;
      if (b.tick - enemy.fall === 22) b.bands[zone] = band(zone, group.length, enemy.wave + 1);
      continue;
    }
    fighting = true;
    if (b.tick < 30) continue;
    for (const m of group) {
      if (b.tick < 30 + (m.index % 12)) continue;
      const h = b.party[m.index]!;
      if (enemy.charge <= warning(zone, enemy.phase))
        h.blocking ??= brace(m, h.hp, group.length - 1, enemy.phase, town.tick);
      else delete h.blocking;
      strike(town, b, zone, enemy, m);
      if (!enemy.hp) {
        victory(town, b, zone, group);
        break;
      }
    }
    if (enemy.hp && b.tick >= enemy.rootUntil && !--enemy.charge) slam(b, zone, enemy, group);
  }
  const titan = b.bands[2]!;
  const bossParty = b.party.filter((h) => h.zone === 2);
  const settled = bossParty.length && (!titan.hp || bossParty.every((h) => !h.hp));
  if (!fighting || b.tick >= limit || settled) b.end = b.tick;
}

// The original expedition is sealed at the breach. All clocks below
// are offsets from that instant, except hero cooldowns on the town.
export function validate(b: Battle, count: number, fieldTick: number, now: number) {
  const valid = (v: number, min: number, max: number) =>
    Number.isSafeInteger(v) && v >= min && v <= max;
  const stamp = (v: number) => v === -100 || valid(v, 0, b.tick);
  if (
    fieldTick !== opening ||
    !b ||
    (b.rime !== undefined && (b.rime !== true || (b.tier ?? 0) < 3)) ||
    (b.tier !== undefined && !valid(b.tier, 1, 4)) ||
    !valid(b.tick, 0, Math.min(now, limit + 40)) ||
    !valid(b.end, 0, b.tick) ||
    (b.end ? b.tick - b.end > 36 : b.tick >= limit) ||
    !Array.isArray(b.party) ||
    !Array.isArray(b.bands) ||
    !Array.isArray(b.effects) ||
    b.party.length !== count ||
    b.bands.length !== 3 ||
    b.effects.length > count * 6
  )
    throw Error("Invalid breach");
  for (const h of b.party)
    if (
      !valid(h.zone, 0, 2) ||
      !valid(h.max, 1, 200) ||
      !valid(h.hp, 0, h.max) ||
      (h.blocking !== undefined && typeof h.blocking !== "boolean") ||
      typeof h.wager !== "boolean" ||
      (h.wager && h.zone === 0) ||
      !valid(h.wins, 0, limit) ||
      !stamp(h.strike) ||
      !stamp(h.hit) ||
      !stamp(h.guard) ||
      !stamp(h.fall) ||
      !h.hp !== h.fall >= 0
    )
      throw Error("Invalid breach fighter");
  for (const [zone, e] of b.bands.entries()) {
    if (
      !valid(e.max, 1, 100000) ||
      !valid(e.hp, 0, e.max) ||
      !valid(e.wave, 0, limit) ||
      !valid(e.phase, 1, zone === 2 ? 3 : 1) ||
      !valid(e.charge, 1, 54) ||
      !valid(e.attack, 0, limit) ||
      !valid(e.rootUntil, 0, b.tick + 10) ||
      !stamp(e.hit) ||
      !stamp(e.fall) ||
      !stamp(e.slam) ||
      !e.hp !== e.fall >= 0 ||
      !Array.isArray(e.flankers) ||
      e.flankers.length !== zone + 4
    )
      throw Error("Invalid breach stronghold");
    for (const f of e.flankers)
      if (
        !valid(f.max, 1, 2000) ||
        !valid(f.health, 0, f.max) ||
        f.windup !== 0 ||
        !stamp(f.hit) ||
        !stamp(f.fall) ||
        !f.health !== f.fall >= 0
      )
        throw Error("Invalid breach escort");
  }
  for (const a of b.effects)
    if (
      !valid(a.at, Math.max(0, b.tick - (a.serial ? 35 : 9)), b.tick) ||
      !valid(a.index, 0, count - 1) ||
      b.party[a.index]!.zone !== a.zone ||
      !valid(a.slot, -1, a.zone + 3) ||
      (a.spell !== undefined && a.spell !== "storm" && a.spell !== "frost" && a.spell !== "sun") ||
      (a.twin !== undefined && (a.spell !== "sun" || a.twin !== true)) ||
      (a.ember !== undefined && (!a.spell || (a.ember !== 1 && a.ember !== 2))) ||
      (a.arcs !== undefined && (a.spell !== "storm" || !valid(a.arcs, 1, 63))) ||
      (a.crit !== undefined && typeof a.crit !== "boolean") ||
      (a.serial === undefined
        ? a.rarity !== undefined
        : !valid(a.serial, 1, Number.MAX_SAFE_INTEGER) ||
          !["magic", "rare", "unique"].includes(a.rarity ?? ""))
    )
      throw Error("Invalid breach effect");
}
