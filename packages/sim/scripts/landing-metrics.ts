// Runs landings of the slice's five sizes in the simulation, with the scripted
// tiers of plate.ts at 15 and at 150 awake on Deckhand, from 0:00 to lift-off,
// and writes what piece 5 of docs/slice.md, section 11, asks `metrics.json`
// for, tier by tier: what stood at legs-plant, the part of its shares laid on
// posts and in dens and their pay, the part of what was laid that was killed,
// the tick the last laid monster it could fight died, the experience it took
// from the map's own packs and from everything, what the kills it had a part
// in were worth unrounded, its Arms at lift-off, what it earned by 9:30 (the
// weight its citizens killed times each kill's pay, over the weight of its
// shares, nothing rounded), and the part of its citizens, counted every tick,
// with no laid monster on the plate in their range from 4:00 to 8:00 and from
// 8:00 to 9:30; for
// each landing the packs the dens let out and the turns they took late, by
// what held the den on the tick the turn fell due (the cap, or no free post
// in reach); the monsters on the plate each minute, and the fewest laid
// monsters counted every tick from 4:00 to the sighting; the far-ground
// rolls the strongest citizen got; and the monsters killed and what their
// kills dropped, by kind. It is what plate.ts estimates, measured. Beside it,
// for the transit raid before the landing, the salvage the raiders took from
// the hold and the citizens' downs from the raid to legs-plant. And for the
// siege (piece 31): its length, the swarms sent, the siege monsters each
// tier killed, the tick into the siege each post went dark, and the
// strongest tier's kills and drops from siege monsters of level 65 or more.
//
//   docker compose run --rm dev node packages/sim/scripts/landing-metrics.ts [seeds] [--only <keys>] [--out <path>]
//
// seeds is how many landings of each size and crowd, 3 by default, and the
// file goes to captures/metrics.json unless --out says otherwise. --only runs
// only the sizes it names, by plate.ts's keys: `--only 1m,2m` for the two
// cities' medium landings.
//
// plateByMinute samples one tick a minute, which is the tick dens' clocks fall
// due on, so beside it plateEveryTick gives the mean and the lowest of the
// plate counted on each of the 600 ticks that start at that sample.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { LEGS_PLANT, liftAt, MARCH, RAID, SIGHTING, siegeAt } from "../src/cycle.ts";
import { landingFor } from "../src/deck.ts";
import { DROP_KINDS, type DropKind, ROLL_REACH } from "../src/drops.ts";
import { RANKS, type Rank } from "../src/hit.ts";
import type { CitySize, SizeClass } from "../src/landing.ts";
import {
  dropChance,
  monstersOf,
  ORDER,
  onPost,
  PACK_KINDS,
  type PackKind,
  packsFrom,
  roomOf,
  shareOf,
  weightOf,
} from "../src/laying.ts";
import { killXp } from "../src/skills.ts";
import { CROWDS, crewCity, type Tier } from "../src/testing.ts";
import { type Actor, ADVENTURER, armsOf, levelOf, rankOf, step, type World } from "../src/world.ts";
import { byMinute } from "./every-tick.ts";

const args = process.argv.slice(2);
const outArg = args.indexOf("--out");
const out = outArg === -1 ? "captures/metrics.json" : (args[outArg + 1] as string);
const seeds = Number(
  args.find((a, i) => /^\d+$/.test(a) && args[i - 1] !== "--out" && args[i - 1] !== "--only") ?? 3,
);
const onlyArg = args.indexOf("--only");
const only = onlyArg === -1 ? undefined : (args[onlyArg + 1] ?? "").split(",");

const SIZES: readonly (readonly [CitySize, SizeClass])[] = (
  [
    [1, "small"],
    [1, "medium"],
    [1, "large"],
    [2, "small"],
    [2, "medium"],
  ] as const
).filter(([city, size]) => !only || only.includes(`${city}${size[0]}`));
/** Deckhand's `over`: the packs a citizen will fight are from its Arms less 9 to its Arms plus this. */
const OVER = 10;
/** 4:00 from 0:00, where the plate's every-tick lowest starts counting (decision 0045). */
const FOUR = 2_400;

interface Laid {
  readonly owner: number;
  readonly level: number;
  readonly rank: Rank;
  readonly kind: PackKind;
  readonly own: boolean;
  readonly pay: number;
  readonly per: number;
}

interface TierResult {
  arms: number;
  citizens: number;
  /** Means for one citizen of the tier, in monsters. */
  standing: number;
  inDens: number;
  /** Over all of the tier's shares, by rank weight. */
  laid: number;
  pay: number;
  paid: number;
  /** Of the monsters laid from the tier's shares: the part killed by anyone, and by the tier's own citizens. */
  killed: number;
  killedByTier: number;
  /** The tick, from the cycle's 0:00, the last laid monster of the tier's range died; and how many stood at lift-off. */
  lastFightable: number;
  fightableLeft: number;
  /** Experience a citizen of the tier took from the map's own packs, on average. */
  xpFromOwn: number;
  /**
   * Experience a citizen of the tier took in Melee over the landing, from
   * anything, on average; plan.md's "A landing gives" is the number to set
   * it beside. And its Arms at lift-off, on average.
   */
  xp: number;
  /**
   * What the kills it had a part in were worth to a citizen of the tier, on
   * average, unrounded: each kill's experience times its pay, times the
   * citizen's part of the damage, a quarter of that where the quarter
   * applies. `xp` over this is what rounding left of it.
   */
  xpWorth: number;
  armsAtLift: number;
  /** The weight its citizens killed by 9:30, times each kill's pay, over the weight of its shares. */
  earned: number;
  /** The part of its citizens, counted every tick, with no laid monster in their range: 4:00 to 8:00, and 8:00 to 9:30. */
  nothingEarly: number;
  nothingLate: number;
}

interface RunResult {
  city: CitySize;
  size: SizeClass;
  tiles: string;
  awake: number;
  seed: number;
  room: number;
  far: number;
  stoodAtPlant: number;
  dens: number;
  inDensAtPlant: number;
  /**
   * Packs let out, and turns taken late: still owed at the end of the tick
   * they fell due, because the plate was at its room and 50, or no post in
   * the pack's reach was free. A turn that falls due while the den lets out
   * one it owed from before counts under the reason of the den's last turn
   * that fell due with nothing let out.
   */
  denTurns: { out: number; lateCap: number; latePost: number };
  /** Monsters on the plate at legs-plant and each 600 ticks after, to lift-off. */
  plateByMinute: number[];
  /** The fewest laid monsters on the plate, counted every tick from 4:00 to the sighting, and the tick. */
  leastFromFour: number;
  leastAt: number;
  tiers: TierResult[];
  strongest: { arms: number; eliteRolls: number; farKills: number; farDrops: number };
  /** For each minute of plateByMinute, the plate counted on every one of its ticks. */
  plateEveryTick: { mean: number; least: number }[];
  /** Monsters killed from legs-plant to lift-off, and what their kills dropped, by kind. */
  kills: number;
  drops: Record<DropKind, number>;
  /** The transit raid: salvage taken from the hold, and citizens' downs from the raid to legs-plant. */
  raid: { stolen: number; downs: number };
  /**
   * The siege: its length from the front at the bubble to the break, the
   * swarms sent, the siege monsters killed by each tier's citizens, the tick
   * into the siege each post went dark (0 for one still lit at the break),
   * and the strongest tier's siege kills and drops from monsters of level 65
   * or more.
   */
  siege: {
    length: number;
    sent: number;
    killedByTier: Record<number, number>;
    dark: number[];
    strongest65: { kills: number; drops: number };
  };
}

function run(city: CitySize, size: SizeClass, awake: 15 | 150, seed: number): RunResult {
  const crowd = CROWDS[city];
  const tiers: readonly Tier[] = crowd[awake];
  const world = crewCity({ seed, city, size, level: crowd.level, tiers });
  let raidDowns = 0;
  while (world.tick < LEGS_PLANT - 1) {
    for (const e of step(world))
      if (e.type === "down" && e.kind === ADVENTURER && world.tick >= RAID) raidDowns++;
  }
  const raid = { stolen: world.raid?.stolen ?? 0, downs: raidDowns };
  const citizens = world.actors.filter((a) => a.kind === ADVENTURER);
  const tierOf = new Map<number, number>(citizens.map((c) => [c.id, armsOf(c)]));
  // Each citizen's share as it goes into the landing.
  const whole = new Map<number, number>();
  for (const c of citizens) {
    const packs = Math.floor((c.carry + shareOf(armsOf(c))) / 100);
    whole.set(
      c.id,
      packsFrom(c.place, packs).reduce((s, [k]) => s + weightOf(k), 0),
    );
  }
  const events = step(world);
  const cycle = world.cycle as NonNullable<World["cycle"]>;
  const plate = world.plate as NonNullable<World["plate"]>;
  const landing = landingFor(city, cycle.landing);
  const far = landing.far;
  const laidEvent = events.find((e) => e.type === "laid");

  // What was laid for each tier, and every laid monster as it appears.
  const known = new Map<number, Laid>();
  // Every monster seen, with what its kill is worth before the split, for `xpWorth`.
  const bodies = new Map<number, { body: Actor; worth: number; elite: boolean }>();
  const learn = (): void => {
    for (const a of world.actors) {
      if (a.kind !== ADVENTURER && !bodies.has(a.id)) {
        const pack = a.pack > 0 ? plate.packs.find((p) => p.id === a.pack) : undefined;
        const base = killXp(RANKS[rankOf(world, a)].weight, levelOf(world, a));
        bodies.set(a.id, {
          body: a,
          worth: pack ? (base * pack.pay) / pack.per : base,
          elite: pack !== undefined && PACK_KINDS[pack.kind] === "elite",
        });
      }
      // The siege's swarms are counted under `siege`, not as laid packs.
      if (a.pack === 0 || a.siege || known.has(a.id)) continue;
      const pack = plate.packs.find((p) => p.id === a.pack);
      if (!pack) continue;
      const kind = PACK_KINDS[pack.kind] as PackKind;
      known.set(a.id, {
        owner: pack.owner,
        level: a.level,
        rank: a.kind as Rank,
        kind,
        own: pack.owner === 0 && onPost({ kind }) && pack.den === -1,
        pay: pack.pay,
        per: pack.per,
      });
    }
  };
  learn();
  const byTier = new Map<
    number,
    {
      standing: number;
      inDens: number;
      laidW: number;
      wholeW: number;
      payN: number;
      payM: number;
      monsters: number;
      killed: number;
      killedByTier: number;
      last: number;
      xpOwn: number;
      xp: number;
      xpWorth: number;
      earnedW: number;
      nothingEarly: number;
      nothingLate: number;
    }
  >();
  for (const [arms] of tiers)
    byTier.set(arms, {
      standing: 0,
      inDens: 0,
      laidW: 0,
      wholeW: 0,
      payN: 0,
      payM: 0,
      monsters: 0,
      killed: 0,
      killedByTier: 0,
      last: 0,
      xpOwn: 0,
      xp: 0,
      xpWorth: 0,
      earnedW: 0,
      nothingEarly: 0,
      nothingLate: 0,
    });
  for (const c of citizens)
    (byTier.get(tierOf.get(c.id) as number) as { wholeW: number }).wholeW += whole.get(c.id) ?? 0;
  // Laid weight by citizen, for what its share pays out.
  const laidOf = new Map<number, number>();
  const count = (
    owner: number,
    kindIndex: number,
    pay: number,
    per: number,
    inDen: boolean,
  ): void => {
    const t = byTier.get(tierOf.get(owner) as number);
    if (!t) return;
    const kind = PACK_KINDS[kindIndex] as PackKind;
    if (inDen) t.inDens += monstersOf(kind);
    else t.standing += monstersOf(kind);
    t.laidW += weightOf(kind);
    t.monsters += monstersOf(kind);
    t.payN += (monstersOf(kind) * pay) / per;
    t.payM += monstersOf(kind);
    laidOf.set(owner, (laidOf.get(owner) ?? 0) + weightOf(kind));
  };
  for (const p of plate.packs) if (p.owner > 0) count(p.owner, p.kind, p.pay, p.per, false);
  let inDensAtPlant = 0;
  for (const d of plate.dens)
    for (const q of d.queue) {
      inDensAtPlant += monstersOf(PACK_KINDS[q.kind] as PackKind);
      count(q.owner, q.kind, q.pay, q.per, true);
    }
  // What a share's laid monsters pay out if all are killed: its whole weight, or 5 times what was laid.
  const paidOf = (arms: number): number =>
    citizens
      .filter((c) => tierOf.get(c.id) === arms)
      .reduce((s, c) => s + Math.min(whole.get(c.id) ?? 0, 5 * (laidOf.get(c.id) ?? 0)), 0);

  const strongestArms = Math.max(...tiers.map(([arms]) => arms));
  const strongest = { arms: strongestArms, eliteRolls: 0, farKills: 0, farDrops: 0 };
  const denTurns = { out: 0, lateCap: 0, latePost: 0 };
  /** What last held each den: "cap" or "post". */
  const heldBy = plate.dens.map((): "cap" | "post" => "post");
  const plateByMinute: number[] = [];
  let leastFromFour = Number.POSITIVE_INFINITY;
  let leastAt = 0;
  const onPlate = (): number => world.actors.filter((a) => a.kind !== ADVENTURER).length;
  plateByMinute.push(onPlate());
  const everyTick: number[] = [];
  const drops = Object.fromEntries(DROP_KINDS.map((k) => [k, 0])) as Record<DropKind, number>;
  const siegeKills: Record<number, number> = Object.fromEntries(tiers.map(([arms]) => [arms, 0]));
  const strongest65 = { kills: 0, drops: 0 };
  let dark: number[] = [];
  // The lift is not known until the shield breaks.
  while (cycle.broke === 0 || world.tick < liftAt(cycle) - 1) {
    everyTick.push(onPlate());
    if (
      (world.tick - cycle.start - LEGS_PLANT) % 600 === 0 &&
      world.tick > cycle.start + LEGS_PLANT
    )
      plateByMinute.push(onPlate());
    // Arms as the tick starts, for the quarter in `xpWorth`.
    const armsNow = new Map(citizens.map((c) => [c.id, armsOf(c)]));
    const events = step(world);
    const from = world.tick - cycle.start;
    if (from >= FOUR && from <= SIGHTING) {
      const laid = world.actors.reduce((n, a) => n + (a.pack > 0 ? 1 : 0), 0);
      if (laid < leastFromFour) [leastFromFour, leastAt] = [laid, from];
    }
    if (from >= FOUR && from < MARCH) {
      // Laid monsters on the plate by level, summed up to each level, so a
      // citizen's range is two lookups.
      const upTo = new Array<number>(102).fill(0);
      for (const a of world.actors)
        if (a.pack > 0 && a.hp > 0) upTo[a.level + 1] = (upTo[a.level + 1] as number) + 1;
      for (let l = 1; l < upTo.length; l++) upTo[l] = (upTo[l] as number) + (upTo[l - 1] as number);
      const at = (l: number): number => upTo[Math.max(0, Math.min(upTo.length - 1, l))] as number;
      for (const c of citizens) {
        const arms = armsOf(c);
        if (at(arms + OVER + 1) - at(arms - 9) > 0) continue;
        const t = byTier.get(tierOf.get(c.id) as number);
        if (!t) continue;
        if (from < SIGHTING) t.nothingEarly++;
        else t.nothingLate++;
      }
    }
    if (world.shield) dark = world.shield.dark.map((d) => (d > 0 ? d - siegeAt(cycle) : 0));
    for (const e of events) {
      if (e.type === "drop") drops[e.kind]++;
      if (e.type === "drop") {
        const from = bodies.get(e.monster)?.body;
        if (from?.siege && from.level >= 65 && tierOf.get(e.actor) === strongestArms)
          strongest65.drops++;
      }
      if (e.type === "down" && bodies.get(e.actor)?.body.siege) {
        const killer = tierOf.get(e.by);
        if (killer !== undefined) siegeKills[killer] = (siegeKills[killer] ?? 0) + 1;
        if (killer === strongestArms && e.level >= 65) strongest65.kills++;
      }
      if (e.type === "den") {
        if (e.out) denTurns.out++;
        else heldBy[e.den] = e.why === "cap" ? "cap" : "post";
        if (e.due && e.owed > 0) {
          if (heldBy[e.den] === "cap") denTurns.lateCap++;
          else denTurns.latePost++;
        }
      }
      if (e.type === "experience") {
        const arms = tierOf.get(e.actor);
        const t = arms === undefined ? undefined : byTier.get(arms);
        if (t) {
          t.xp += e.xp;
          if (known.get(e.monster)?.own) t.xpOwn += e.hundredths / 100;
        }
      }
      const seen = e.type === "down" ? bodies.get(e.actor) : undefined;
      if (seen) {
        const { body, worth, elite } = seen;
        // Split among the citizens still in the world, as `killShares` does.
        const sharers = body.dealt.filter(([id]) => armsNow.has(id));
        const all = sharers.reduce((s, [, d]) => s + d, 0);
        for (const [id, d] of sharers) {
          const t = byTier.get(tierOf.get(id) as number);
          if (!t) continue;
          const under = body.pack > 0 && !elite && body.level + 10 <= (armsNow.get(id) as number);
          t.xpWorth += ((worth * d) / all) * (under ? 0.25 : 1);
        }
      }
      if (e.type === "down" && e.pack > 0) {
        const laid = known.get(e.actor);
        if (!laid) continue;
        const killer = tierOf.get(e.by);
        const byTierOf = killer === undefined ? undefined : byTier.get(killer);
        if (byTierOf && e.tick - cycle.start <= MARCH)
          byTierOf.earnedW += (RANKS[laid.rank].weight * laid.pay) / laid.per;
        if (laid.owner > 0) {
          const t = byTier.get(tierOf.get(laid.owner) as number);
          if (t) {
            t.killed++;
            if (killer === tierOf.get(laid.owner)) t.killedByTier++;
          }
        }
        for (const [arms] of tiers) {
          const t = byTier.get(arms) as { last: number };
          if (laid.level >= arms - 9 && laid.level <= arms + OVER) t.last = e.tick - cycle.start;
        }
        if (laid.level === far) {
          if (laid.kind === "elite") {
            // One roll to each strongest citizen within reach when it dies.
            for (const c of citizens)
              if (
                tierOf.get(c.id) === strongestArms &&
                Math.max(Math.abs(c.x - e.x), Math.abs(c.y - e.y)) <= ROLL_REACH
              )
                strongest.eliteRolls++;
          } else if (killer === strongestArms) {
            strongest.farKills++;
            strongest.farDrops +=
              dropChance(laid.rank as Exclude<Rank, "elite">, laid.pay, laid.per) / 10_000;
          }
        }
      }
    }
    learn();
  }
  const fightableLeft = (arms: number): number =>
    world.actors.filter((a) => a.pack > 0 && a.level >= arms - 9 && a.level <= arms + OVER).length;
  const results: TierResult[] = tiers.map(([arms, n]) => {
    const t = byTier.get(arms) as NonNullable<ReturnType<typeof byTier.get>>;
    const pay = t.payM === 0 ? 0 : t.payN / t.payM;
    const own = citizens.filter((c) => tierOf.get(c.id) === arms);
    return {
      arms,
      citizens: n,
      standing: t.standing / n,
      inDens: t.inDens / n,
      laid: t.wholeW === 0 ? 0 : t.laidW / t.wholeW,
      pay,
      paid: t.wholeW === 0 ? 0 : paidOf(arms) / t.wholeW,
      killed: t.monsters === 0 ? 0 : t.killed / t.monsters,
      killedByTier: t.monsters === 0 ? 0 : t.killedByTier / t.monsters,
      lastFightable: t.last,
      fightableLeft: fightableLeft(arms),
      xpFromOwn: t.xpOwn / n,
      xp: t.xp / n,
      xpWorth: t.xpWorth / n,
      armsAtLift: own.reduce((s, c) => s + armsOf(c), 0) / n,
      earned: t.wholeW === 0 ? 0 : t.earnedW / t.wholeW,
      nothingEarly: t.nothingEarly / (n * (SIGHTING - FOUR)),
      nothingLate: t.nothingLate / (n * (MARCH - SIGHTING)),
    };
  });
  return {
    city,
    size,
    tiles: `${landing.width} by ${landing.height}`,
    awake,
    seed,
    room: roomOf(landing),
    far,
    stoodAtPlant: laidEvent?.type === "laid" ? laidEvent.monsters : 0,
    dens: landing.dens.length,
    inDensAtPlant,
    denTurns,
    plateByMinute,
    leastFromFour,
    leastAt,
    tiers: results,
    strongest,
    plateEveryTick: byMinute(everyTick, 600),
    kills: plate.kills,
    drops,
    raid,
    siege: {
      length: cycle.broke - siegeAt(cycle),
      sent: world.shield?.sent ?? 0,
      killedByTier: siegeKills,
      dark,
      strongest65,
    },
  };
}

const runs: RunResult[] = [];
for (const [city, size] of SIZES)
  for (const awake of [15, 150] as const)
    for (let seed = 1; seed <= seeds; seed++) {
      const result = run(city, size, awake, seed);
      runs.push(result);
      const dropped = DROP_KINDS.map((k) => `${result.drops[k]} ${k}`).join(", ");
      console.error(
        `${result.tiles} at ${awake}, seed ${seed}: raid took ${result.raid.stolen} salvage, ${result.raid.downs} downs; ${result.stoodAtPlant} of ${result.room} stood; ${result.kills} killed, dropping ${dropped}; the siege lasted ${result.siege.length} ticks, ${result.siege.sent} swarms sent`,
      );
    }

// The means over the seeds, size by size.
const mean = (xs: readonly number[]): number =>
  xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length);
const round = (x: number, digits = 3): number => Number(x.toFixed(digits));
const summary = SIZES.flatMap(([city, size]) =>
  ([15, 150] as const).map((awake) => {
    const these = runs.filter((r) => r.city === city && r.size === size && r.awake === awake);
    const first = these[0] as RunResult;
    return {
      city,
      size,
      tiles: first.tiles,
      awake,
      landings: these.length,
      room: first.room,
      stoodAtPlant: round(mean(these.map((r) => r.stoodAtPlant)), 1),
      inDensAtPlant: round(mean(these.map((r) => r.inDensAtPlant)), 1),
      denTurns: {
        out: round(mean(these.map((r) => r.denTurns.out)), 1),
        lateCap: round(mean(these.map((r) => r.denTurns.lateCap)), 1),
        latePost: round(mean(these.map((r) => r.denTurns.latePost)), 1),
      },
      plateByMinute: first.plateByMinute.map((_, i) =>
        round(mean(these.map((r) => r.plateByMinute[i] ?? 0))),
      ),
      // The lowest of the landings' every-tick lowest from 4:00 to the sighting, and their mean.
      leastFromFour: Math.min(...these.map((r) => r.leastFromFour)),
      meanLeastFromFour: round(mean(these.map((r) => r.leastFromFour)), 1),
      tiers: first.tiers.map((tier, i) => {
        const of = (f: (t: TierResult) => number): number =>
          round(mean(these.map((r) => f(r.tiers[i] as TierResult))));
        return {
          arms: tier.arms,
          citizens: tier.citizens,
          standing: of((t) => t.standing),
          inDens: of((t) => t.inDens),
          laid: of((t) => t.laid),
          pay: of((t) => t.pay),
          paid: of((t) => t.paid),
          killed: of((t) => t.killed),
          killedByTier: of((t) => t.killedByTier),
          lastFightable: of((t) => t.lastFightable),
          fightableLeft: of((t) => t.fightableLeft),
          xpFromOwn: of((t) => t.xpFromOwn),
          xp: of((t) => t.xp),
          xpWorth: of((t) => t.xpWorth),
          armsAtLift: of((t) => t.armsAtLift),
          earned: of((t) => t.earned),
          nothingEarly: of((t) => t.nothingEarly),
          nothingLate: of((t) => t.nothingLate),
        };
      }),
      strongest: {
        arms: first.strongest.arms,
        eliteRolls: round(mean(these.map((r) => r.strongest.eliteRolls)), 2),
        farKills: round(mean(these.map((r) => r.strongest.farKills)), 1),
        farDrops: round(mean(these.map((r) => r.strongest.farDrops)), 2),
      },
      plateEveryTick: first.plateEveryTick.map((_, i) => ({
        mean: round(mean(these.map((r) => r.plateEveryTick[i]?.mean ?? 0))),
        // The seeds' mean of each landing's lowest, not the lowest over seeds.
        least: round(mean(these.map((r) => r.plateEveryTick[i]?.least ?? 0))),
      })),
      kills: round(mean(these.map((r) => r.kills)), 1),
      drops: Object.fromEntries(
        DROP_KINDS.map((k) => [k, round(mean(these.map((r) => r.drops[k])), 2)]),
      ),
      raid: {
        stolen: round(mean(these.map((r) => r.raid.stolen)), 1),
        downs: round(mean(these.map((r) => r.raid.downs)), 1),
      },
      siege: {
        length: round(mean(these.map((r) => r.siege.length)), 1),
        sent: round(mean(these.map((r) => r.siege.sent)), 1),
        killedByTier: Object.fromEntries(
          first.tiers.map((t) => [
            t.arms,
            round(mean(these.map((r) => r.siege.killedByTier[t.arms] ?? 0)), 1),
          ]),
        ),
        // Posts dark at the break, of those the shield had.
        dark: round(mean(these.map((r) => r.siege.dark.filter((d) => d > 0).length)), 1),
        posts: first.siege.dark.length,
        strongest65: {
          kills: round(mean(these.map((r) => r.siege.strongest65.kills)), 1),
          drops: round(mean(these.map((r) => r.siege.strongest65.drops)), 2),
        },
      },
    };
  }),
);

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify({ order: ORDER.length, summary, runs }, null, 2)}\n`);
console.error(`wrote ${out}`);
