// The four corners of the frame (docs/art.md, section 11): the clock in the
// upper left, the landing's head and its lines in the upper right, the log's
// one line in the lower left, and the counts in the lower right. `CornerFeed`
// reads them from the world server's messages, tick by tick; `LiveLanding`
// letters them.

import {
  ABOARD,
  type Actor,
  ADVENTURER,
  bankedCount,
  breakAt,
  type DropKind,
  type Fall,
  LEGS_PLANT,
  LIFT_TALLY,
  landed,
  landingLevels,
  liftAt,
  MARCH,
  type Message,
  nextStart,
  onLine,
  TICKS_PER_SECOND,
  terrainOf,
  type World,
} from "@idlin/sim";

const TICK = 1 / TICKS_PER_SECOND;
/** Each of the log's lines is up for this long, in seconds (docs/art.md, section 10, Loot, rule 5). */
export const LOG_HOLD = 2;
/** The most lines that wait their turn behind the log's line. */
export const LOG_WAITING = 4;

/** The log's one line: a username, then what happened. */
export interface LogLine {
  readonly who: string;
  readonly what: string;
}

/** What the corners say at a moment. */
export interface Corners {
  /** Seconds left on the clock, and what it counts to; with `to` null the clock is not lettered. */
  readonly left: number;
  readonly to: "landing" | "march" | "lift-off" | null;
  /** The landing's size and level range, then a line a fact under it. */
  readonly head: string;
  readonly lines: readonly string[];
  readonly log: LogLine | null;
  /** Out, aboard, kills, banked. */
  readonly counts: readonly [number, number, number, number];
}

/** The clock's number: minutes and seconds left, rounded up. */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds - 1e-6));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** The label after the clock's number: what the number counts to, not the beat on screen. */
export function clockLabel(to: NonNullable<Corners["to"]>): string {
  return to === "march" ? "to the march" : `to ${to}`;
}

const SIZE_LABEL = { small: "Small", medium: "Medium", large: "Large" } as const;

/** Loot kinds from least to best, for a chest's one line. */
const LOOT_ORDER: readonly DropKind[] = [
  "salvage",
  "reroll",
  "magic",
  "add",
  "acid",
  "rare",
  "unique",
];
const STACK_NAME = { salvage: "Salvage", reroll: "Reroll", add: "Add", acid: "Acid" } as const;
const TALLY_LABEL = {
  brought: "brought home",
  ore: "ore",
  revived: "revived",
  kills: "siege kills",
} as const;

interface Waiting {
  readonly line: LogLine;
  readonly unique: boolean;
  readonly raid: boolean;
}

/** Whether the sim counts a citizen aboard: on the deck, a hatch or the ramp, and not on a line or aiding. */
const aboard = (world: World, a: Actor): boolean =>
  !onLine(a.winch, world.tick) &&
  !a.aid &&
  ABOARD.has(terrainOf(world.atlas, a.x, a.y) as Parameters<typeof ABOARD.has>[0]);

/** The corners, kept from the world server's messages. */
export class CornerFeed {
  private world: World | null = null;
  private ramp: Message["ramp"];
  private tally: Message["tally"];
  private line: LogLine | null = null;
  private lineAt = Number.NEGATIVE_INFINITY;
  private raidLine = false;
  private lastOrdinaryLine: LogLine | null = null;
  private readonly waiting: Waiting[] = [];

  /** The last world taken. */
  get latest(): World | null {
    return this.world;
  }

  /** Takes a tick's message. */
  take(message: Message): void {
    const before = this.world;
    const world = message.world;
    const at = world.tick * TICK;
    this.ramp = message.ramp;
    this.tally = message.tally;
    const byId = new Map(world.actors.map((a) => [a.id, a]));
    const wasById = new Map((before?.actors ?? []).map((a) => [a.id, a]));
    // Across a gap in the ticks, or a tick that went backwards (a restore), nothing waits.
    const next = before !== null && world.tick === before.tick + 1;
    if (!next) this.waiting.length = 0;
    if (world.raid?.end !== 0 && before?.raid?.end === 0) {
      for (let i = this.waiting.length - 1; i >= 0; i--)
        if (this.waiting[i]?.raid) this.waiting.splice(i, 1);
      if (this.raidLine) {
        this.line = this.lastOrdinaryLine;
        this.raidLine = false;
      }
    }
    for (const id of message.boarded ?? []) {
      const actor = byId.get(id);
      if (actor) this.wait({ who: actor.name, what: "aboard" }, false);
    }
    // A citizen struck down, winched or up again since the last message waits for the log.
    if (next)
      for (const a of world.actors) {
        const prior = wasById.get(a.id);
        if (a.kind === ADVENTURER && prior && a.deaths > prior.deaths)
          this.wait({ who: a.name, what: "down" }, false);
        else if (a.down && a.winch && !prior?.winch)
          this.wait({ who: a.name, what: "winched" }, false);
        else if (prior?.down && !a.down && !prior.winch && !a.winch)
          this.wait({ who: a.name, what: "got up" }, false);
      }
    if (next) {
      // A chest gets one line for its best share. Other rares and uniques queue as they fall,
      // and a raid's falls while it is on.
      const best = new Map<number, Fall>();
      for (const f of message.falls) {
        if (f.chest === undefined) continue;
        const held = best.get(f.chest);
        if (!held || LOOT_ORDER.indexOf(f.kind) > LOOT_ORDER.indexOf(held.kind))
          best.set(f.chest, f);
      }
      for (const f of best.values()) {
        const owner = byId.get(f.owner);
        const what = f.name || STACK_NAME[f.kind as keyof typeof STACK_NAME];
        if (owner && what) this.wait({ who: owner.name, what }, f.kind === "unique");
      }
      for (const f of message.falls) {
        if (f.chest !== undefined) continue;
        const owner = byId.get(f.owner);
        const raid = f.kind !== "rare" && f.kind !== "unique";
        if (!owner || (world.raid?.end !== 0 && raid)) continue;
        const what = f.name || STACK_NAME[f.kind as keyof typeof STACK_NAME];
        if (what) this.wait({ who: owner.name, what }, f.kind === "unique", raid);
      }
    }
    const first = this.waiting[0];
    if (first && at - this.lineAt >= LOG_HOLD - 1e-6) {
      this.line = first.line;
      this.lineAt = at;
      this.raidLine = first.raid;
      if (!first.raid) this.lastOrdinaryLine = first.line;
      this.waiting.shift();
    }
    this.world = world;
  }

  /**
   * Puts a line in the log's queue (docs/art.md, section 10, Loot, rule 5): a unique ahead of
   * every rare and `down` waiting, the rest at the back. With four waiting a rare or a `down` is
   * not named, and a unique takes the place of the newest that is not a unique.
   */
  private wait(line: LogLine, unique: boolean, raid = false): void {
    const q = this.waiting;
    if (q.length >= LOG_WAITING) {
      const newest = unique ? q.findLastIndex((w) => !w.unique) : -1;
      if (newest < 0) return;
      q.splice(newest, 1);
    }
    const ahead = unique ? q.findIndex((w) => !w.unique) : -1;
    const entry = { line, unique, raid };
    if (ahead < 0) q.push(entry);
    else q.splice(ahead, 0, entry);
  }

  /** The log's line as of the last message, or null if nothing has happened worth one. */
  get log(): LogLine | null {
    return this.line;
  }

  /** The lift's tally, taking turns in the log for LIFT_TALLY ticks from when it was made. */
  liftLog(t: number): LogLine | null {
    const tally = this.tally;
    if (!tally) return null;
    const elapsed = t / TICK - tally.at;
    if (elapsed < 0 || elapsed >= LIFT_TALLY) return null;
    const line = tally.lines[Math.floor((elapsed * tally.lines.length) / LIFT_TALLY)];
    const actor = this.world?.actors.find((a) => a.id === line?.actor);
    if (!actor || !line) return null;
    return {
      who: actor.name,
      what: "item" in line ? line.item : `${line.count} ${TALLY_LABEL[line.kind]}`,
    };
  }

  /** The counts in the lower right: citizens out, citizens aboard, kills this landing, loot banked. */
  counts(): [number, number, number, number] {
    const world = this.world;
    if (!world) return [0, 0, 0, 0];
    let out = 0;
    let on = 0;
    let banked = 0;
    for (const a of world.actors) {
      if (a.kind !== ADVENTURER) continue;
      if (aboard(world, a)) on++;
      else out++;
      banked += bankedCount(a);
    }
    // Kills are the sim's count since legs-plant, so a page opened mid-landing counts them all.
    return [out, on, world.plate?.kills ?? 0, banked];
  }

  /**
   * The corners at `t`, in seconds on the sim's clock, from the cycle's beats: in transit the
   * time to the next plant, and a raid's result once it is over; landed the time to the march,
   * then none until the break, then the time to lift-off. Null with no cycle.
   */
  corners(t: number): Corners | null {
    const world = this.world;
    const cycle = world?.cycle;
    if (!world || !cycle) return null;
    const counts = this.counts();
    const log = this.liftLog(t) ?? this.line;
    const [low, high] = landingLevels(cycle.landing);
    const head = `${SIZE_LABEL[cycle.landing.size]} ${low}–${high}`;
    if (!landed(cycle, world.tick)) {
      // After a break the cycle keeps its 0:00 until the next one.
      const next = world.tick >= liftAt(cycle) ? nextStart(cycle) : cycle.start;
      const left = (next + LEGS_PLANT) * TICK - t;
      const raid = world.raid;
      if (raid && raid.end !== 0) {
        const sum = (k: "hatchKills" | "shots" | "crates" | "captains"): number =>
          raid.credit.reduce((s, c) => s + c[k], 0);
        return {
          left,
          to: "landing",
          head,
          lines: [
            `${raid.lines.filter((line) => line.cut === 150).length} lines cut`,
            `${raid.stolen} salvage stolen`,
          ],
          log: {
            who: "Raid over",
            what: `${sum("hatchKills")} at the hatches · ${sum("shots") / 2} shot · ${sum("crates")} crates back · ${sum("captains")} captains`,
          },
          counts,
        };
      }
      return { left, to: "landing", head, lines: [], log, counts };
    }
    if (cycle.broke > 0 && world.tick >= breakAt(cycle)) {
      const broke = breakAt(cycle) * TICK;
      return {
        left: liftAt(cycle) * TICK - t,
        to: "lift-off",
        head,
        lines: [
          ...(t - broke < 1 ? ["Horn"] : []),
          ...(this.ramp?.blocker ? ["Ramp blocked"] : []),
        ],
        log,
        counts,
      };
    }
    const march = (cycle.start + MARCH) * TICK;
    // From the march to the break the corner would hold the shield, which the sim does not have yet.
    if (t >= march) return { left: 0, to: null, head, lines: [], log, counts };
    return { left: march - t, to: "march", head, lines: [], log, counts };
  }
}
