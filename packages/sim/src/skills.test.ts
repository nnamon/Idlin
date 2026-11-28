import { describe, expect, it } from "vitest";
import { blow, FULL, RANKS } from "./hit.ts";
import { isWalkable, placeConstants } from "./map.ts";
import {
  gainXp,
  killXp,
  levelFor,
  MAX_LEVEL,
  MAX_XP,
  noXp,
  SKILLS,
  splitByDamage,
  XP_TABLE,
} from "./skills.ts";
import { compileBots } from "./tactics.ts";
import { firstLight } from "./testing.ts";
import {
  type Actor,
  ADVENTURER,
  createWorld,
  type Input,
  step,
  strike,
  type World,
  type WorldEvent,
} from "./world.ts";

const MAP = firstLight();
const melee = SKILLS.indexOf("melee");
const hitpoints = SKILLS.indexOf("hitpoints");

describe("the experience curve", () => {
  it("is pinned", () => {
    expect(XP_TABLE).toHaveLength(MAX_LEVEL + 1);
    expect([1, 2, 3, 10, 50, 92, 98, 99].map((level) => XP_TABLE[level])).toEqual([
      0, 83, 174, 1_154, 101_333, 6_517_254, 11_805_607, 13_034_431,
    ]);
    for (let level = 2; level <= MAX_LEVEL; level++)
      expect(XP_TABLE[level] as number).toBeGreaterThan(XP_TABLE[level - 1] as number);
  });

  it("gives each level from its exact threshold", () => {
    expect(levelFor(0)).toBe(1);
    expect(levelFor(82)).toBe(1);
    expect(levelFor(83)).toBe(2);
    expect(levelFor(1_153)).toBe(9);
    expect(levelFor(1_154)).toBe(10);
    expect(levelFor(13_034_430)).toBe(98);
    expect(levelFor(13_034_431)).toBe(99);
    expect(levelFor(MAX_XP)).toBe(99);
  });

  it("reports a level gained only when the threshold is crossed, and stops at the cap", () => {
    const xp = noXp();
    expect(gainXp(xp, "fishing", 82)).toBe(0);
    expect(gainXp(xp, "fishing", 1)).toBe(2);
    expect(gainXp(xp, "fishing", 0)).toBe(0);
    expect(gainXp(xp, "fishing", -500)).toBe(0);
    expect(xp[SKILLS.indexOf("fishing")]).toBe(83);
    // One huge gain jumps straight to the level it reaches.
    expect(gainXp(xp, "cooking", 2_000_000_000)).toBe(99);
    expect(xp[SKILLS.indexOf("cooking")]).toBe(MAX_XP);
    expect(gainXp(xp, "cooking", 1_000)).toBe(0);
    expect(xp[SKILLS.indexOf("cooking")]).toBe(MAX_XP);
  });
});

describe("a kill's experience", () => {
  it("is weight * (40 + M) / 40, rounded down, as plan.md's section 2.3 works it at level 23", () => {
    const at = (rank: keyof typeof RANKS, level: number): number =>
      killXp(RANKS[rank].weight, level);
    expect([at("fodder", 1), at("fodder", 39), at("fodder", 40), at("fodder", 79)]).toEqual([
      1, 1, 2, 2,
    ]);
    expect([at("fodder", 80), at("fodder", 99)]).toEqual([3, 3]);
    // A swarm at 23 is 14 (10 fodder at 1 and a leader at 4), a pack 30 (3
    // at 4 and a brute at 18), the brute pack 54, and a den's elite 63.
    expect(10 * at("fodder", 23) + at("pack", 23)).toBe(14);
    expect(3 * at("pack", 23) + at("brute", 23)).toBe(30);
    expect(3 * at("brute", 23)).toBe(54);
    expect(at("elite", 23)).toBe(63);
  });

  it("is split by damage in whole parts that always add up to it", () => {
    expect(splitByDamage(10, [[1, 100]])).toEqual([10]);
    expect(
      splitByDamage(18, [
        [4, 1],
        [9, 2],
      ]),
    ).toEqual([6, 12]);
    // A fodder kill of 1 between two goes to whoever did more of it.
    expect(
      splitByDamage(1, [
        [1, 3],
        [2, 4],
      ]),
    ).toEqual([0, 1]);
    // 7 by 1, 1 and 1: 2 each and 1 left, which goes to the lowest id.
    expect(
      splitByDamage(7, [
        [5, 1],
        [6, 1],
        [7, 1],
      ]),
    ).toEqual([3, 2, 2]);
    expect(splitByDamage(0, [[1, 5]])).toEqual([0]);
    // Equal remainders: the one left goes to more damage before the lower id.
    expect(
      splitByDamage(2, [
        [1, 1],
        [2, 3],
      ]),
    ).toEqual([0, 2]);
    expect(splitByDamage(5, [])).toEqual([]);
    // A big monster's damage and a big kill stay exact.
    expect(
      splitByDamage(700, [
        [1, 3_999_999],
        [2, 1],
      ]),
    ).toEqual([700, 0]);
    for (let total = 0; total <= 40; total++)
      for (const dealt of [
        [
          [1, 7],
          [2, 11],
          [3, 13],
        ],
        [
          [1, 1],
          [2, 1],
          [3, 1],
          [4, 1],
          [5, 1],
          [6, 1],
        ],
        [
          [2, 500],
          [9, 1],
        ],
      ] as [number, number][][]) {
        const parts = splitByDamage(total, dealt);
        expect(parts.reduce((s, n) => s + n, 0)).toBe(total);
        // Nobody is more than one off its exact share.
        const all = dealt.reduce((s, [, d]) => s + d, 0);
        parts.forEach((n, i) => {
          const exact = (total * (dealt[i] as [number, number])[1]) / all;
          expect(Math.abs(n - exact)).toBeLessThan(1);
        });
      }
  });
});

describe("experience from fighting", () => {
  const PROGRAMS = compileBots(
    {
      // Follows what its blade knocks back.
      fighter:
        'when threat_distance <= 1 as "strike" -> attack(threat_x, threat_y)\notherwise -> step_to(threat_x, threat_y)',
      biter: 'otherwise as "bite" -> attack(threat_x, threat_y)',
      stander: 'otherwise as "stand" -> wait(100)',
      reader:
        "otherwise -> set m = xp(melee); set l = level(melee); set h = level(hitpoints); set x = level(99); set y = xp(0 - 1); idle",
    },
    placeConstants(MAP),
  );
  const at = (name: string, program: string, x: number, y: number, kind?: string): Input => ({
    type: "spawn",
    name,
    program,
    x,
    y,
    ...(kind ? { kind } : {}),
  });
  const run = (world: World, ticks: number): WorldEvent[] => {
    const log: WorldEvent[] = [];
    for (let i = 0; i < ticks; i++) log.push(...step(world));
    return log;
  };

  /**
   * A world with citizens Ash, Birch and Cole (ids 1 to 3) standing still
   * beside a pack monster of level 99 (id 4) with `hp` hitpoints, which never
   * strikes back. Its kill gives `3 * (40 + 99) / 40`, 10.
   */
  const mark = (hp: number) => {
    const world = createWorld(MAP, 1, PROGRAMS, {
      mark: { hp, damage: 0, windup: 5, recovery: 0, reach: 1, rank: "pack", level: 99 },
    });
    // Where they stand does not matter to `strike`: three open tiles round the mark's.
    const round = [-1, 0, 1]
      .flatMap((dy) => [-1, 0, 1].map((dx) => [21 + dx, 11 + dy] as const))
      .filter(([x, y]) => (x !== 21 || y !== 11) && isWalkable(MAP, x, y));
    const [a, b, c] = round as [[number, number], [number, number], [number, number]];
    step(world, [
      at("Ash", "stander", ...a),
      at("Birch", "stander", ...b),
      at("Cole", "stander", ...c),
      at("Mark", "stander", 21, 11, "mark"),
    ]);
    expect(world.actors.map((a) => [a.id, a.name])).toEqual([
      [1, "Ash"],
      [2, "Birch"],
      [3, "Cole"],
      [4, "Mark"],
    ]);
    const [ash, birch, cole, target] = world.actors as [Actor, Actor, Actor, Actor];
    const events: WorldEvent[] = [];
    // A blow of exactly `amount`: all physical, no crit, on a monster with no armour.
    const blowOf = (by: Actor, amount: number): void => {
      strike(world, by, target, { blow: amount, family: FULL }, false, events, new Map());
    };
    // The kill is paid out as the tick's blows land and the monster is taken out.
    const kill = (): WorldEvent[] => {
      expect(target.hp).toBeLessThanOrEqual(0);
      return step(world);
    };
    return { world, ash, birch, cole, target, events, blowOf, kill };
  };
  const gained = (events: readonly WorldEvent[]): Record<number, number> =>
    Object.fromEntries(
      events.flatMap((e) => (e.type === "experience" ? [[e.actor, e.xp] as const] : [])),
    );

  it("gives nothing for a hit and a kill's worth at the kill, split by damage", () => {
    const { ash, birch, target, events, blowOf, kill } = mark(100);
    blowOf(ash, 30);
    blowOf(birch, 50);
    blowOf(birch, 20);
    expect(target.dealt).toEqual([
      [ash.id, 30],
      [birch.id, 70],
    ]);
    // The hits gave nobody anything.
    expect(events.some((e) => e.type === "experience")).toBe(false);
    expect([...ash.xp, ...birch.xp].every((n) => n === 0)).toBe(true);
    // 10 by 30 and 70 of 100: 3 and 7, in Melee and again in Hitpoints.
    const log = kill();
    expect(gained(log)).toEqual({ [ash.id]: 3, [birch.id]: 7 });
    expect(ash.xp.slice(0, 2)).toEqual([3, 3]);
    expect(birch.xp.slice(0, 2)).toEqual([7, 7]);
    expect(log.some((e) => e.type === "down" && e.actor === target.id)).toBe(true);
  });

  it("gives the one who lands the last blow its share and no more", () => {
    const { ash, birch, target, blowOf, kill } = mark(100);
    for (let i = 0; i < 4; i++) blowOf(ash, 20);
    blowOf(birch, 20);
    // Birch's blow is the one that finishes it, for 20 of the 100: 2 of 10.
    expect(target.hp).toBe(0);
    expect(gained(kill())).toEqual({ [ash.id]: 8, [birch.id]: 2 });
  });

  it("counts only the hitpoints a finishing blow takes", () => {
    const { ash, birch, target, blowOf, kill } = mark(100);
    blowOf(ash, 60);
    blowOf(birch, 1_000);
    expect(target.dealt).toEqual([
      [ash.id, 60],
      [birch.id, 40],
    ]);
    expect(gained(kill())).toEqual({ [ash.id]: 6, [birch.id]: 4 });
  });

  it("gives what rounding leaves to the largest remainders, then to more damage, then to the lower id", () => {
    // 10 by 50, 26 and 24 of 100 is 5, 2.6 and 2.4: 5, 2 and 2 leave 1, which
    // goes to Birch's .6. Most damage would have given it to Ash.
    const first = mark(100);
    first.blowOf(first.ash, 50);
    first.blowOf(first.birch, 26);
    first.blowOf(first.cole, 24);
    expect(gained(first.kill())).toEqual({ 1: 5, 2: 3, 3: 2 });
    // 10 by 45, 45 and 10 is 4.5, 4.5 and 1: the 1 left goes to the lower id of the two .5s.
    const tied = mark(100);
    tied.blowOf(tied.birch, 45);
    tied.blowOf(tied.ash, 45);
    tied.blowOf(tied.cole, 10);
    expect(gained(tied.kill())).toEqual({ 1: 5, 2: 4, 3: 1 });
    // 10 by 3 equal parts: 3 each and 1 left, to the lowest id.
    const even = mark(99);
    for (const c of [even.cole, even.birch, even.ash]) even.blowOf(c, 33);
    expect(gained(even.kill())).toEqual({ 1: 4, 2: 3, 3: 3 });
  });

  it("gives no Hitpoints for being hit, and goes on after a fall", () => {
    const world = createWorld(MAP, 1, PROGRAMS, {
      wasp: { hp: 1_000, damage: 3, windup: 5, recovery: 0, reach: 1 },
    });
    step(world, [at("Ash", "stander", 20, 11), at("Wasp", "biter", 21, 11, "wasp")]);
    const log = run(world, 150);
    const ash = world.actors.find((a) => a.kind === ADVENTURER);
    // 50 hitpoints at 3 a blow: the seventeenth downs it.
    expect(log.filter((e) => e.type === "hit" && e.target === ash?.id).length).toBe(17);
    expect(log.some((e) => e.type === "down" && e.actor === ash?.id)).toBe(true);
    expect(ash?.xp.every((n) => n === 0)).toBe(true);
    expect(log.some((e) => e.type === "experience" || e.type === "level")).toBe(false);
  });

  it("goes up a level at the kill that crosses the threshold, in both skills", () => {
    const { ash, blowOf, kill } = mark(10);
    ash.xp[melee] = 80;
    ash.xp[hitpoints] = 75;
    blowOf(ash, 10);
    const levels = kill().filter((e) => e.type === "level");
    // 90 and 85 cross 83: level 2 in both.
    expect(levels).toEqual([
      expect.objectContaining({ actor: ash.id, skill: "melee", level: 2 }),
      expect.objectContaining({ actor: ash.id, skill: "hitpoints", level: 2 }),
    ]);
    expect(blow(2)).toBe(8);
  });

  it("is read by level and xp, which give 0 for anything that is not a skill", () => {
    const world = createWorld(MAP, 1, PROGRAMS);
    step(world, [at("Ash", "reader", 20, 11)]);
    const ash = world.actors[0];
    if (!ash) throw new Error("no actor");
    ash.xp[melee] = 1_154;
    ash.xp[hitpoints] = 82;
    run(world, 10);
    expect(ash.memory.slice(0, 5)).toEqual([1_154, 10, 1, 0, 0]);
  });
});
