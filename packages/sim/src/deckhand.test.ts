// Deckhand on a landing (#597): a flag on a tile is a place to work, a
// citizen with nothing left goes home rather than walking about, and a flag
// on a tile or at home comes down as the city sets down. The landing is the
// first one of city seed 1 with one chatter, whose citizen is Arms 1: its
// range is every laid monster up to level 11, and its dens have let every
// pack out by the time the ramp is down.
import { describe, expect, it } from "vitest";
import { walkable } from "./atlas.ts";
import { LEGS_PLANT, RAMP_DOWN } from "./cycle.ts";
import { deckMap } from "./deck.ts";
import { blackClock } from "./front.ts";
import { putAt } from "./grid.ts";
import { slotsOf } from "./haul.ts";
import { WORK_TRIES, workSites } from "./landing-work.ts";
import { type Point, placeConstants } from "./map.ts";
import {
  FLAG_CITIZEN,
  FLAG_NONE,
  FLAG_TILE,
  firstFlagRule,
  frontEta,
  liftEta,
  NO_WAY,
  NOT_SIGHTED,
  wayHome,
  wayTicks,
} from "./orders.ts";
import { blowCountsAt, inPocket, landingOf, NO_PACK, packNear, pocketsAt } from "./packs.ts";
import { compileBots } from "./tactics.ts";
import { botSources, shippedPrograms } from "./testing.ts";
import type { Program } from "./vm.ts";
import {
  type Actor,
  ADVENTURER,
  aboard,
  armsOf,
  createCity,
  step,
  strikesFrom,
  type World,
  type WorldEvent,
} from "./world.ts";

const PROBE = compileBots(
  {
    probe: [
      "param over = 10 from 0 to 30",
      "otherwise -> set d = flag_pack_distance(-9); set x = flag_pack_x(-9);",
      "  set y = flag_pack_y(-9); wait(5)",
    ].join("\n"),
    // The new sensors given arguments no rule expects: none may fault.
    hostile: [
      "when flag_pack_distance(2147483647) + flag_pack_x(-2147483647) + flag_pack_y(0) == 7 -> idle",
      'otherwise as "calm" -> wait(5)',
    ].join("\n"),
  },
  placeConstants(deckMap(1)),
);

const steps = (a: Point, b: Point): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** A city, seed 1 unless given, with one Deckhand chatter, a tick after the ramp came down. */
function landing(seed = 1): { world: World; me: Actor } {
  const world = createCity(seed, { ...shippedPrograms(), ...PROBE }, {});
  step(world, [{ type: "join", account: "1", name: "deckhand_1", role: "viewer" }]);
  const me = world.actors[0] as Actor;
  while (world.tick < RAMP_DOWN + 1) step(world);
  // Enough life that no fight here ends in a down, which would carry it aboard.
  me.hp = 100_000;
  return { world, me };
}

/** The laid monsters standing, by pack. */
function packsOf(world: World): Map<number, Actor[]> {
  const packs = new Map<number, Actor[]>();
  for (const a of world.actors)
    if (a.pack > 0 && a.hp > 0) packs.set(a.pack, [...(packs.get(a.pack) ?? []), a]);
  return packs;
}
const nearest = (members: readonly Actor[], p: Point): number =>
  Math.min(...members.map((m) => steps(m, p)));

/** Keeps only the citizens and the packs given on the landing. */
function keepOnly(world: World, packs: readonly number[]): void {
  world.actors = world.actors.filter((a) => a.kind === ADVENTURER || packs.includes(a.pack));
}

/** Stands the citizen at `at` with nothing under way and its memory clear, as a test may. */
function standAt(world: World, me: Actor, at: Point, program = me.program): void {
  putAt(world, me, at.x, at.y);
  Object.assign(me, { path: [], moveTicksLeft: 0, wait: 0, rule: -1, stalled: 0, program });
  me.memory = me.memory.map(() => 0);
}

/** Plants the citizen's flag on tile `at` now, as `!go` would. */
function plant(world: World, me: Actor, at: Point): void {
  Object.assign(me, { flag: FLAG_TILE, flagX: at.x, flagY: at.y, flagOn: 0, flagAt: world.tick });
}

/** Steps `n` ticks, or until a tick whose events `stop` accepts, and returns what happened. */
function run(
  world: World,
  n: number,
  stop: (events: readonly WorldEvent[]) => boolean = () => false,
): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let i = 0; i < n; i++) {
    const now = step(world);
    events.push(...now);
    if (stop(now)) break;
  }
  return events;
}

interface Made {
  readonly tick: number;
  readonly rule: string;
  readonly action: string;
}
/** The citizen's decisions among `events`, with the rule that made each. */
const decisions = (world: World, me: Actor, events: readonly WorldEvent[]): Made[] =>
  events.flatMap((e) =>
    e.type === "decide" && e.actor === me.id
      ? [{ tick: e.tick, rule: world.programs[me.program]?.rules[e.rule] ?? "", action: e.action }]
      : [],
  );
/** The tick of the citizen's first blow landed on one of `members`, or -1. */
const hitOn = (events: readonly WorldEvent[], me: Actor, members: readonly Actor[]): number =>
  events.find(
    (e) => e.type === "hit" && e.actor === me.id && members.some((m) => m.id === e.target),
  )?.tick ?? -1;

/** Laid monsters an Arms 1 citizen's `flag_pack_*(-9)` and `pack_distance(-9)` take, at the default over of 10. */
const IN_RANGE = 11;

/**
 * The den whose mouth is walkable with a pack of the citizen's range whose
 * nearest monster is exactly `d` steps from it.
 */
function denWithPackAt(world: World, d: number): { mouth: Point; pack: number } {
  const plate = world.plate as NonNullable<World["plate"]>;
  for (const den of plate.dens) {
    if (!walkable(world.atlas, den.x, den.y) || aboard(world.atlas, den.x, den.y)) continue;
    for (const [id, members] of packsOf(world))
      if (nearest(members, den) === d && members.every((m) => m.level <= IN_RANGE))
        return { mouth: { x: den.x, y: den.y }, pack: id };
  }
  throw new Error(`no den with a pack ${d} steps from its mouth`);
}

/** The pack of the citizen's range nearest `p` of those whose nearest monster is more than 20 steps from it. */
function farPack(world: World, p: Point): number {
  const far = [...packsOf(world)]
    .filter(([, ms]) => ms.every((m) => m.level <= IN_RANGE))
    .map(([id, ms]) => [id, nearest(ms, p)] as const)
    .filter(([, d]) => d > 20)
    .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  expect(far.length).toBeGreaterThan(0);
  return far[0]?.[0] as number;
}

/** Tiles from `p` to the nearest of `members` with a diagonal step counting one, as a pack's wake counts them. */
const wakeOf = (members: readonly Actor[], p: Point): number =>
  Math.min(...members.map((m) => Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y))));

/**
 * A walkable tile off the deck, in the pocket of two packs of four or fewer
 * of its range each 10 to 12 steps from it, nearest monster to nearest
 * monster, and 20 or more apart. A pack wakes to a citizen within 9 tiles of
 * it, a diagonal step counting one, so both are kept 10 or more off the tile
 * that way too: neither comes to the flag, and the one not gone for first
 * stays where it is. Monsters more than 5 over the citizen, and swarms of
 * eleven, keep a lone citizen at Arms 1 in a fight for minutes.
 */
function tileBetween(world: World, me: Actor): { at: Point; a: number; b: number } | undefined {
  const plate = world.plate as NonNullable<World["plate"]>;
  const pocketOf = new Map(plate.packs.map((p) => [p.id, p.pocket]));
  const packs = [...packsOf(world)].filter(
    ([, ms]) => ms.length <= 4 && ms.every((m) => m.level <= armsOf(me) + 5),
  );
  const { atlas } = world;
  for (let y = atlas.top; y < atlas.top + atlas.height; y++)
    for (let x = atlas.left; x < atlas.left + atlas.width; x++) {
      if (!walkable(atlas, x, y) || aboard(atlas, x, y)) continue;
      const at = { x, y };
      const near = packs.filter(([id, ms]) => {
        const d = nearest(ms, at);
        return (
          d >= 10 &&
          d <= 12 &&
          wakeOf(ms, at) >= 10 &&
          inPocket(world, pocketOf.get(id) ?? -1, x, y)
        );
      });
      for (const [i, [a, am]] of near.entries())
        for (const [b, bm] of near.slice(i + 1))
          if (Math.min(...am.map((m) => wakeOf(bm, m))) >= 20) return { at, a, b };
    }
  return undefined;
}

const FLAG_RETURNS = new Set(["to the flag", "at the flag"]);

describe("Deckhand at a flag on a tile (#597)", () => {
  it("flagged to a den, goes for a pack of its range 10 tiles from the flag and fights it", () => {
    const { world, me } = landing();
    const { mouth, pack } = denWithPackAt(world, 10);
    keepOnly(world, [pack]);
    const members = packsOf(world).get(pack) as Actor[];
    standAt(world, me, mouth);
    plant(world, me, mouth);
    const events = run(world, 300, (now) => hitOn(now, me, members) > 0);
    const made = decisions(world, me, events);
    expect(made[0]?.rule).toBe("by the flag");
    expect(made.some((d) => FLAG_RETURNS.has(d.rule))).toBe(false);
    expect(hitOn(events, me, members)).toBeGreaterThan(0);
  });

  it("with a pack on either side of the flag, kills both without going back to the flag between them", () => {
    // The first city seed whose first landing has such a tile.
    let found: ({ world: World; me: Actor } & ReturnType<typeof tileBetween>) | undefined;
    for (let seed = 1; seed <= 20 && !found; seed++) {
      const made = landing(seed);
      const between = tileBetween(made.world, made.me);
      if (between) found = { ...made, ...between };
    }
    expect(found).toBeDefined();
    const { world, me, at, a, b } = found as NonNullable<typeof found>;
    keepOnly(world, [a, b]);
    const both = packsOf(world);
    standAt(world, me, at);
    plant(world, me, at);
    const events = run(world, 3000, () => !world.actors.some((x) => x.pack > 0 && x.hp > 0));
    expect(world.actors.some((x) => x.pack === a || x.pack === b)).toBe(false);
    // The pack it struck first, and the tick its last monster fell.
    const firstHit = events.find((e) => e.type === "hit" && e.actor === me.id) as Extract<
      WorldEvent,
      { type: "hit" }
    >;
    const first = [...both].find(([, ms]) => ms.some((m) => m.id === firstHit.target));
    expect(first).toBeDefined();
    const [firstId, firstMembers] = first as [number, Actor[]];
    const secondMembers = both.get(firstId === a ? b : a) as Actor[];
    const cleared = Math.max(
      ...events.flatMap((e) =>
        e.type === "down" && firstMembers.some((m) => m.id === e.actor) ? [e.tick] : [],
      ),
    );
    const next = events.find(
      (e) =>
        e.type === "hit" &&
        e.actor === me.id &&
        e.tick > cleared &&
        secondMembers.some((m) => m.id === e.target),
    )?.tick as number;
    expect(next).toBeGreaterThan(cleared);
    const between = decisions(world, me, events).filter((d) => d.tick > cleared && d.tick < next);
    expect(between.length).toBeGreaterThan(0);
    expect(between.filter((d) => FLAG_RETURNS.has(d.rule))).toEqual([]);
    expect(between.some((d) => d.rule === "by the flag")).toBe(true);
  });

  it("with nothing of its range by the flag, leaves after 100 ticks for a pack elsewhere, and comes back when one comes up there", () => {
    const { world, me } = landing();
    // Every work site done, so a pack is all it can leave for: work within
    // 12 steps of this den's mouth would take it first.
    const on = landingOf(world);
    if (!on || !world.plate) throw new Error("missing landing");
    const sites = workSites(on.landing);
    me.worked = sites.flatMap((s, i) => (s.kind === "chest" ? [] : [[i, WORK_TRIES]]));
    world.plate.opened = sites.filter((s) => s.kind === "chest").map((s) => s.chest);
    const { mouth, pack } = denWithPackAt(world, 10);
    const members = packsOf(world).get(pack) as Actor[];
    keepOnly(world, [farPack(world, mouth)]);
    standAt(world, me, mouth);
    plant(world, me, mouth);
    const leaves = (now: readonly WorldEvent[]): boolean =>
      decisions(world, me, now).some((d) => !FLAG_RETURNS.has(d.rule));
    const made = decisions(world, me, run(world, 300, leaves));
    const start = made[0]?.tick as number;
    const left = made.find((d) => !FLAG_RETURNS.has(d.rule));
    // It stands at the flag already, so the count starts at once.
    expect(made[0]?.rule).toBe("at the flag");
    expect(left?.rule).toBe("to a pack");
    // Stood at the flag 100 ticks from the first decision, and a wait more at most.
    expect((left?.tick as number) - start).toBeGreaterThanOrEqual(100);
    expect((left?.tick as number) - start).toBeLessThanOrEqual(120);
    // While it is away, a pack comes up by the flag.
    world.actors.push(...members);
    const back = run(world, 1500, (now) => hitOn(now, me, members) > 0);
    const after = decisions(world, me, back);
    const by = after.findIndex((d) => d.rule === "by the flag");
    expect(by).toBeGreaterThanOrEqual(0);
    expect(hitOn(back, me, members)).toBeGreaterThan(after[by]?.tick as number);
  });

  it("with nothing of its range left on the landing, keeps to its flag", () => {
    const { world, me } = landing();
    const { mouth } = denWithPackAt(world, 10);
    keepOnly(world, []);
    standAt(world, me, mouth);
    plant(world, me, mouth);
    const made = decisions(world, me, run(world, 300));
    expect(made.map((d) => d.rule).filter((r) => !FLAG_RETURNS.has(r))).toEqual([]);
    expect(steps(me, mouth)).toBeLessThanOrEqual(6);
  });

  it("a careful citizen takes no pack by its flag, and keeps to the flag", () => {
    const { world, me } = landing();
    const { mouth, pack } = denWithPackAt(world, 10);
    keepOnly(world, [pack, farPack(world, mouth)]);
    standAt(world, me, mouth);
    plant(world, me, mouth);
    const stance = world.programs.deckhand?.params.findIndex((p) => p.name === "stance") as number;
    me.params[stance] = world.programs.deckhand?.params[stance]?.values.indexOf(
      "careful",
    ) as number;
    const made = decisions(world, me, run(world, 300));
    // Kept clear of the pack if it comes, and otherwise at the flag.
    const allowed = new Set([...FLAG_RETURNS, "keep clear", "step out"]);
    expect(made.map((d) => d.rule).filter((r) => !allowed.has(r))).toEqual([]);
    expect(made.some((d) => d.rule === "at the flag")).toBe(true);
  });

  it("in transit, keeps to a flag on the deck: the guns", () => {
    const world = createCity(1, shippedPrograms(), {});
    step(world, [{ type: "join", account: "1", name: "gunner_1", role: "viewer" }]);
    const me = world.actors[0] as Actor;
    while (world.tick < 300) step(world);
    step(world, [{ type: "go", account: "1", words: "guns" }]);
    const guns = { x: me.flagX, y: me.flagY };
    const made = decisions(world, me, run(world, 600));
    expect(made.map((d) => d.rule).filter((r) => !FLAG_RETURNS.has(r))).toEqual([]);
    expect(made.filter((d) => d.rule === "at the flag").length).toBeGreaterThan(10);
    expect(steps(me, guns)).toBeLessThanOrEqual(6);
  });
});

describe("Deckhand with nothing left on a landing (#597)", () => {
  it("walks home and stands its post there, and no decision is a wander", () => {
    const { world, me } = landing();
    keepOnly(world, []);
    const on = landingOf(world);
    if (!on || !world.plate) throw new Error("missing landing");
    const sites = workSites(on.landing);
    me.worked = sites.flatMap((s, i) => (s.kind === "chest" ? [] : [[i, WORK_TRIES]]));
    world.plate.opened = sites.filter((s) => s.kind === "chest").map((s) => s.chest);
    // A walkable tile out on the landing, 20 rows up from the deck or the first one along from there.
    const out = { x: me.x, y: me.y - 20 };
    const open = (p: Point): boolean =>
      walkable(world.atlas, p.x, p.y) && !aboard(world.atlas, p.x, p.y);
    let ground = out;
    for (let d = 0; d < 30 && !open(ground); d++) ground = { x: out.x + d, y: out.y };
    standAt(world, me, ground);
    expect(aboard(world.atlas, me.x, me.y)).toBe(false);
    const made = decisions(world, me, run(world, 600));
    expect(made.map((d) => d.action)).not.toContain("wander");
    expect(made[0]?.rule).toBe("nothing left");
    expect(made[made.length - 1]?.rule).toBe("stand a post");
    expect(aboard(world.atlas, me.x, me.y)).toBe(true);
  });

  it("Deckhand has no wander in it", () => {
    expect(botSources().deckhand).not.toMatch(/\bwander\b/);
  });
});

describe("flag_pack_distance, flag_pack_x and flag_pack_y", () => {
  it("read the monster of its range nearest the flag, and 9999 and its own tile with no flag", () => {
    const { world, me } = landing();
    const { mouth, pack } = denWithPackAt(world, 10);
    const members = packsOf(world).get(pack) as Actor[];
    keepOnly(world, [pack]);
    const away = { x: me.x, y: me.y };
    standAt(world, me, away, "probe");
    run(world, 6);
    expect(me.memory.slice(0, 3)).toEqual([NO_PACK, me.x, me.y]);
    plant(world, me, mouth);
    me.wait = 0;
    run(world, 1);
    const want = [...members].sort(
      (p, q) => steps(p, mouth) - steps(q, mouth) || p.id - q.id,
    )[0] as Actor;
    expect(me.memory.slice(0, 3)).toEqual([10, want.x, want.y]);
  });

  it("count as reading the flag, and never fault, whatever they are given", () => {
    const { world, me } = landing();
    expect(firstFlagRule(PROBE.probe as Program)).toBe(0);
    standAt(world, me, me, "hostile");
    plant(world, me, me);
    const events = run(world, 20);
    expect(events.filter((e) => e.type === "fault" && e.actor === me.id)).toEqual([]);
    expect(decisions(world, me, events).every((d) => d.rule === "calm")).toBe(true);
  });
});

/** The rules that send a citizen after packs and dens away from its flag. */
const PACK_RULES = new Set(["a pack here", "to a pack", "at the den", "to a den", "nothing left"]);

/** A full bag: 40 salvage of its own, four stacks of 10. */
const fill = (me: Actor): void => {
  me.haul = [0, 1, 2, 3].map(() => ({ kind: "salvage", owner: me.id, item: null, count: 10 }));
};

describe("Deckhand on its way to a far flag, and with a full bag by it (#646)", () => {
  it("walks on to a far flag after something ends its walk there more than 100 ticks on", () => {
    const { world, me } = landing();
    // The pack nearest the citizen, and a flag 50 or more steps off with none of that pack within 25.
    const near = [...packsOf(world)].sort(
      (p, q) => nearest(p[1], me) - nearest(q[1], me) || p[0] - q[0],
    )[0] as [number, Actor[]];
    keepOnly(world, [near[0]]);
    const { atlas } = world;
    let flag: Point | undefined;
    for (let y = atlas.top; y < atlas.top + atlas.height && !flag; y++)
      for (let x = atlas.left; x < atlas.left + atlas.width && !flag; x++) {
        const at = { x, y };
        if (!walkable(atlas, x, y) || aboard(atlas, x, y) || steps(me, at) < 50) continue;
        if (nearest(near[1], at) < 25 || wayTicks(world, me, at) >= NO_WAY) continue;
        flag = at;
      }
    expect(flag).toBeDefined();
    const at = flag as Point;
    standAt(world, me, me);
    plant(world, me, at);
    const first = decisions(world, me, run(world, 150));
    expect(first[0]?.rule).toBe("to the flag");
    expect(steps(me, at)).toBeGreaterThan(6);
    // Something ends the walk, as a blow or a drop would.
    me.path = [];
    const made = decisions(
      world,
      me,
      run(world, 3000, () => steps(me, at) <= 6),
    );
    expect(made[0]?.rule).toBe("to the flag");
    expect(made.filter((d) => PACK_RULES.has(d.rule))).toEqual([]);
    expect(steps(me, at)).toBeLessThanOrEqual(6);
  });

  it("banks a full bag ahead of the pack by its flag", () => {
    const { world, me } = landing();
    const { mouth, pack } = denWithPackAt(world, 10);
    keepOnly(world, [pack]);
    standAt(world, me, mouth);
    plant(world, me, mouth);
    fill(me);
    const events = run(world, 3000, () => slotsOf(me.haul) === 0);
    expect(slotsOf(me.haul)).toBe(0);
    const banked = events.find((e) => e.type === "bank" && e.actor === me.id)?.tick as number;
    const made = decisions(world, me, events).filter((d) => d.tick < banked);
    expect(made[0]?.rule).toBe("bank");
    expect(made.some((d) => d.rule === "by the flag")).toBe(false);
  });

  it("banks a full bag at its flag, and comes back to the flag after", () => {
    const { world, me } = landing();
    const { mouth } = denWithPackAt(world, 10);
    keepOnly(world, [farPack(world, mouth)]);
    standAt(world, me, mouth);
    plant(world, me, mouth);
    // There, with nothing by the flag: the count has started.
    const there = decisions(world, me, run(world, 30));
    expect(there[0]?.rule).toBe("at the flag");
    fill(me);
    const trip = run(world, 3000, () => slotsOf(me.haul) === 0);
    expect(slotsOf(me.haul)).toBe(0);
    expect(decisions(world, me, trip)[0]?.rule).toBe("bank");
    const banked = trip.find((e) => e.type === "bank" && e.actor === me.id)?.tick as number;
    // However long the trip took, it goes back to the flag, and the flag's 100 ticks start again there.
    const back = decisions(world, me, [
      ...trip,
      ...run(world, 3000, () => steps(me, mouth) <= 6),
    ]).filter((d) => d.tick >= banked);
    expect(back[0]?.rule).toBe("to the flag");
    expect(back.filter((d) => PACK_RULES.has(d.rule))).toEqual([]);
    expect(steps(me, mouth)).toBeLessThanOrEqual(6);
  });
});

/** The packs of the citizen's range, from its Arms less 9 to its Arms plus its `over` of 10. */
const ofRange = (world: World, me: Actor): [number, Actor[]][] =>
  [...packsOf(world)].filter(([, ms]) =>
    ms.every((m) => m.level >= armsOf(me) - 9 && m.level <= armsOf(me) + 10),
  );

/** Where the citizen stands beside one of a pack's monsters on its line, striking it from there. */
function onTheLine(world: World, me: Actor): { pack: number; at: Point } {
  for (const [pack, members] of ofRange(world, me))
    for (const m of members)
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const at = { x: m.x + dx, y: m.y + dy };
        const { atlas } = world;
        if (!walkable(atlas, at.x, at.y) || aboard(atlas, at.x, at.y)) continue;
        if (world.actors.some((o) => o.x === at.x && o.y === at.y)) continue;
        if (members.some((o) => o !== m && wakeOf([o], at) <= 1)) continue;
        if (!strikesFrom(world, me, at, m)) continue;
        if (!blowCountsAt(world, pocketsAt(world, at.x, at.y), m)) continue;
        return { pack, at };
      }
  throw new Error("no tile on a monster's line");
}

/** Memory slots are numbered in the order Deckhand's rules first set them: `dodged` first. */
const DODGED = 0;

/**
 * Stands the citizen on a monster's line and holds it there until that
 * pack's blow is coming at it, then lets it decide once, having stepped out
 * of `dodged` blows since its last. Returns that decision's rule.
 */
function decideUnderBlow(dodged: number): string {
  const { world, me } = landing();
  const { pack, at } = onTheLine(world, me);
  keepOnly(world, [pack]);
  standAt(world, me, at);
  // Held by a long wait under a rule, which is not mending, so the pack goes for it.
  Object.assign(me, { wait: 10_000, rule: 0 });
  run(world, 200, () => world.marks.some((m) => m.x === me.x && m.y === me.y));
  expect(world.marks.some((m) => m.x === me.x && m.y === me.y)).toBe(true);
  me.memory[DODGED] = dodged;
  me.wait = 0;
  return decisions(world, me, run(world, 1))[0]?.rule ?? "";
}

describe("Deckhand under a pack's blows (#631)", () => {
  it("steps out of a blow, but stands and strikes at the third in a row with none of its own", () => {
    expect(decideUnderBlow(0)).toBe("step out");
    expect(decideUnderBlow(1)).toBe("step out");
    expect(decideUnderBlow(2)).toBe("strike");
  });
});

describe("Deckhand's walk to a far pack (#631)", () => {
  it("leaves alone a pack whose straight line its margin has time for but whose walk it has not", () => {
    // Of the packs of its range more than 12 steps off, the one whose walk
    // goes furthest past its straight line, from where the citizen stands,
    // at the sighting, of those the black leaves standing for the walk there
    // and back.
    const base = landing();
    const from = { x: base.me.x, y: base.me.y };
    standAt(base.world, base.me, from);
    base.me.wait = 100_000;
    while (liftEta(base.world) >= NOT_SIGHTED) step(base.world);
    const black = blackClock(base.world) as (x: number, y: number) => number;
    const picked = ofRange(base.world, base.me)
      .map(([id, ms]) => {
        const m = [...ms].sort(
          (p, q) => steps(p, from) - steps(q, from) || p.id - q.id,
        )[0] as Actor;
        const walk = wayTicks(base.world, base.me, m);
        const ahead = black(m.x, m.y) > base.world.tick + 2 * walk;
        return { id, d: steps(m, from), extra: walk / 4 - steps(m, from), ahead };
      })
      .filter((p) => p.ahead && p.d > 12 && p.extra < NO_WAY / 4)
      .sort((p, q) => q.extra - p.extra || p.id - q.id)[0];
    expect(picked?.extra).toBeGreaterThanOrEqual(5);
    const pack = picked?.id as number;
    // A decision after the sighting, with `margin` set so the straight line fits and the walk does not.
    const decide = (margin: (eta: number, home: number, line: number) => number): string => {
      const { world, me } = landing();
      keepOnly(world, [pack]);
      standAt(world, me, from);
      me.wait = 100_000;
      while (liftEta(world) >= NOT_SIGHTED) step(world);
      expect([me.x, me.y]).toEqual([from.x, from.y]);
      const m = packNear(world, me, -9) as Actor;
      const eta = frontEta(world) - 1;
      const index = world.programs.deckhand?.params.findIndex((p) => p.name === "margin") as number;
      me.params[index] = margin(eta, wayHome(world, me), 8 * steps(me, m));
      Object.assign(me, { wait: 0, rule: -1, path: [] });
      return decisions(world, me, run(world, 1))[0]?.rule ?? "";
    };
    expect(decide(() => 0)).toBe("to a pack");
    expect(decide((eta, home, line) => Math.floor((eta - home - line - 1) / 10))).not.toBe(
      "to a pack",
    );
  });
});

describe("Deckhand's walk to far work (#738)", () => {
  it("leaves a far pile or seam alone when its margin has no time to walk there and back", () => {
    // No packs, and every work site done but one pile or seam more than 12
    // steps from the deck, so the citizen standing aboard has only that to
    // go out for.
    const decide = (margin: (eta: number, home: number) => number): string => {
      const { world, me } = landing();
      keepOnly(world, []);
      const on = landingOf(world);
      if (!on || !world.plate) throw new Error("missing landing");
      const sites = workSites(on.landing);
      const far = sites
        .map((s, i) => ({ s, i }))
        // Within its range: Arms plus `over`, 10.
        .filter(({ s }) => s.kind !== "chest" && s.level <= armsOf(me) + 10 && steps(s, me) > 14)
        .sort((a, b) => steps(a.s, me) - steps(b.s, me) || a.i - b.i)[0];
      if (!far) throw new Error("no far pile or seam");
      me.worked = sites.flatMap((s, i) =>
        s.kind === "chest" || i === far.i ? [] : [[i, WORK_TRIES]],
      );
      world.plate.opened = sites.filter((s) => s.kind === "chest").map((s) => s.chest);
      // On the deck by the hold, with no walk under way.
      const hold = world.atlas.places.find((p) => p.name === "hold") as Point;
      standAt(world, me, hold);
      const from = { x: me.x, y: me.y };
      me.wait = 100_000;
      while (liftEta(world) >= NOT_SIGHTED) step(world);
      expect([me.x, me.y]).toEqual([from.x, from.y]);
      expect(aboard(world.atlas, me.x, me.y)).toBe(true);
      const index = world.programs.deckhand?.params.findIndex((p) => p.name === "margin") as number;
      me.params[index] = margin(frontEta(world) - 1, wayHome(world, me));
      Object.assign(me, { wait: 0, rule: -1, path: [], stalled: 0 });
      return decisions(world, me, run(world, 1))[0]?.rule ?? "";
    };
    expect(decide(() => 0)).toBe("to what is left");
    // Not yet time to go home, but no time for the walk out and back.
    expect(decide((eta, home) => Math.floor((eta - home - 1) / 10))).toBe("stand a post");
  });
});

describe("Deckhand's walk to a pack the black takes first (#760)", () => {
  it("after the sighting, leaves alone a pack whose ground the black holds before it could walk there and back", () => {
    // Aboard, just after the sighting, at margin 0, so only the black can stop a walk out.
    const sighted = (): { world: World; me: Actor } => {
      // Every work site done, so a pack is all it can leave for: work within
      // 12 steps of the deck would take it first.
      const { world, me } = landing();
      const on = landingOf(world);
      if (!on || !world.plate) throw new Error("missing landing");
      const sites = workSites(on.landing);
      me.worked = sites.flatMap((s, i) => (s.kind === "chest" ? [] : [[i, WORK_TRIES]]));
      world.plate.opened = sites.filter((s) => s.kind === "chest").map((s) => s.chest);
      me.wait = 100_000;
      while (liftEta(world) >= NOT_SIGHTED) step(world);
      const index = world.programs.deckhand?.params.findIndex((p) => p.name === "margin") as number;
      me.params[index] = 0;
      Object.assign(me, { wait: 0, rule: -1, path: [], stalled: 0 });
      return { world, me };
    };
    const base = sighted();
    const black = blackClock(base.world) as (x: number, y: number) => number;
    const all = base.world.actors;
    // Each pack of its range whose walk there and back the margin has time for.
    const packs = ofRange(base.world, base.me).flatMap(([id]) => {
      base.world.actors = all.filter((a) => a.kind === ADVENTURER || a.pack === id);
      const m = packNear(base.world, base.me, -9);
      base.world.actors = all;
      if (!m) return [];
      const walk = wayTicks(base.world, base.me, m);
      if (walk >= NO_WAY || frontEta(base.world) - 1 <= wayHome(base.world, base.me) + 2 * walk)
        return [];
      return [{ id, cut: black(m.x, m.y) <= base.world.tick + 2 * walk }];
    });
    const cut = packs.find((p) => p.cut);
    const open = packs.find((p) => !p.cut);
    if (!cut || !open) throw new Error("no pair of packs, one the black takes first");
    const decide = (pack: number): string => {
      const { world, me } = sighted();
      keepOnly(world, [pack]);
      return decisions(world, me, run(world, 1))[0]?.rule ?? "";
    };
    expect(["a pack here", "to a pack"]).toContain(decide(open.id));
    expect(["a pack here", "to a pack"]).not.toContain(decide(cut.id));
  });
});

describe("Deckhand's walk to a drop (#820)", () => {
  it("after the sighting, leaves a drop of its own alone when its margin has no time to walk there and back", () => {
    // Aboard just after the sighting, with no monsters left, and a drop of
    // its own on ground 8 to 15 steps off that the black takes long after.
    const sighted = (): { world: World; me: Actor } => {
      const { world, me } = landing();
      keepOnly(world, []);
      me.wait = 100_000;
      while (liftEta(world) >= NOT_SIGHTED) step(world);
      Object.assign(me, { wait: 0, rule: -1, path: [], stalled: 0 });
      return { world, me };
    };
    const base = sighted();
    const black = blackClock(base.world) as (x: number, y: number) => number;
    let at: Point | undefined;
    for (let dy = -15; dy <= 15 && !at; dy++)
      for (let dx = -15; dx <= 15 && !at; dx++) {
        const p = { x: base.me.x + dx, y: base.me.y + dy };
        const d = steps(base.me, p);
        if (d < 8 || d > 15 || !walkable(base.world.atlas, p.x, p.y)) continue;
        if (aboard(base.world.atlas, p.x, p.y)) continue;
        const walk = wayTicks(base.world, base.me, p);
        if (walk >= NO_WAY || black(p.x, p.y) <= base.world.tick + 4 * walk) continue;
        at = p;
      }
    if (!at) throw new Error("no ground near the deck for a drop");
    const drop = at;
    const decide = (margin: (eta: number, home: number) => number): string => {
      const { world, me } = sighted();
      world.drops.push({
        id: world.nextDrop++,
        x: drop.x,
        y: drop.y,
        tick: world.tick,
        owner: me.id,
        kind: "salvage",
        item: null,
      });
      const index = world.programs.deckhand?.params.findIndex((p) => p.name === "margin") as number;
      me.params[index] = margin(frontEta(world) - 1, wayHome(world, me));
      return decisions(world, me, run(world, 1))[0]?.rule ?? "";
    };
    expect(decide(() => 0)).toBe("a drop of its own");
    // Not yet time to go home, but no time for the walk there and back.
    expect(decide((eta, home) => Math.floor((eta - home - 1) / 10))).not.toBe("a drop of its own");
  });
});

describe("Deckhand's walk to a near pack (#669)", () => {
  it("leaves a pack within 12 steps alone when its margin has no time to walk there and back", () => {
    // A tile 10 to 12 steps from the nearest monster of one pack of its
    // range: within "a pack here", out of any weapon's reach.
    const base = landing();
    let found: { pack: number; at: Point } | undefined;
    // The pack nearest the deck first, so that the way home is short.
    const packs = ofRange(base.world, base.me).sort(
      ([a, am], [b, bm]) => nearest(am, base.me) - nearest(bm, base.me) || a - b,
    );
    for (const [pack, members] of packs) {
      for (const m of members)
        for (let dy = -12; dy <= 12 && !found; dy++)
          for (let dx = -12; dx <= 12 && !found; dx++) {
            const at = { x: m.x + dx, y: m.y + dy };
            const d = nearest(members, at);
            if (d < 10 || d > 12 || !walkable(base.world.atlas, at.x, at.y)) continue;
            if (aboard(base.world.atlas, at.x, at.y)) continue;
            if (wayTicks(base.world, base.me, at) >= NO_WAY) continue;
            found = { pack, at };
          }
      if (found) break;
    }
    if (!found) throw new Error("no tile near a pack");
    const { pack, at } = found;
    const decide = (margin: (eta: number, home: number) => number): string => {
      const { world, me } = landing();
      keepOnly(world, [pack]);
      me.wait = 100_000;
      while (liftEta(world) >= NOT_SIGHTED) step(world);
      standAt(world, me, at);
      expect(packNear(world, me, -9)).toBeDefined();
      const index = world.programs.deckhand?.params.findIndex((p) => p.name === "margin") as number;
      me.params[index] = margin(frontEta(world) - 1, wayHome(world, me));
      return decisions(world, me, run(world, 1))[0]?.rule ?? "";
    };
    expect(decide(() => 0)).toBe("a pack here");
    // Not yet time to go home, but no time for the walk there and back.
    expect(decide((eta, home) => Math.floor((eta - home - 1) / 10))).not.toBe("a pack here");
  });
});

describe("flags as the city sets down (docs/chat.md, section 3.2)", () => {
  it("a flag on a tile or at home comes down at legs-plant, and one on a citizen stays", () => {
    const world = createCity(1, shippedPrograms(), {});
    step(world, [
      { type: "join", account: "1", name: "gunner_1", role: "viewer" },
      { type: "join", account: "2", name: "homer_2", role: "viewer" },
      { type: "join", account: "3", name: "escort_3", role: "viewer" },
    ]);
    step(world, [
      { type: "go", account: "1", words: "guns" },
      { type: "go", account: "2", words: "home" },
      { type: "go", account: "3", words: "gunner_1" },
    ]);
    const [gunner, homer, escort] = world.actors as [Actor, Actor, Actor];
    expect([gunner.flag, homer.flag, escort.flag].every((f) => f !== FLAG_NONE)).toBe(true);
    while (world.tick < LEGS_PLANT - 1) step(world);
    expect(gunner.flag).toBe(FLAG_TILE);
    step(world);
    expect(world.tick).toBe(LEGS_PLANT);
    expect([gunner.flag, homer.flag, gunner.flagAt, homer.heed]).toEqual([
      FLAG_NONE,
      FLAG_NONE,
      0,
      0,
    ]);
    expect(escort.flag).toBe(FLAG_CITIZEN);
  });
});
