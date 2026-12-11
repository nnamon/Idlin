// What the citizens of a live city do, beat by beat, through its first cycle:
// the city the server makes on a seed, with a crowd file's chatters typing as
// the server's chat does. Every tick each citizen is put in one of these:
//
//   mending   carried aboard after a down, on a bed
//   fight     it struck, or was struck, in the last 30 ticks
//   walking   with a step under way or a walk ahead of it
//   den       standing out on the landing within 12 tiles of a den of its range
//   post      standing aboard
//   stand     standing out on the landing with none of the above
//
// and the rule in charge is counted. At the end come each citizen's first
// blow or hit after the ramp went down (or after it joined, if later), its
// kills, its stances with the time of each change, and its flags.
//
//   docker compose run --rm dev node packages/chat/scripts/peace-count.ts [crowd-15|crowd-150] [seed]

import { readdirSync, readFileSync } from "node:fs";
import { BEATS, type Beat, liftAt } from "../../sim/src/cycle.ts";
import { deckMap } from "../../sim/src/deck.ts";
import { placeConstants } from "../../sim/src/map.ts";
import { flagPlace } from "../../sim/src/orders.ts";
import { denNear, packNear } from "../../sim/src/packs.ts";
import { onDeck } from "../../sim/src/posts.ts";
import { compileBots } from "../../sim/src/tactics.ts";
import { ADVENTURER, armsOf, createCity, mending, step } from "../../sim/src/world.ts";
import { Chat, parseCrowd } from "../src/index.ts";

const crowd = process.argv[2] ?? "crowd-15";
const seed = Number(process.argv[3] ?? 1);
/** PEACE_WATCH=<username>[,<username>...] prints each of those citizens' decisions. */
const watch = new Set((process.env.PEACE_WATCH ?? "").split(",").filter((n) => n !== ""));
const FIGHT = 30;
const DEN = 12;

const root = new URL("../../../content/", import.meta.url).pathname;
const files = (dir: string, ext: string): Record<string, string> =>
  Object.fromEntries(
    readdirSync(root + dir)
      .filter((f) => f.endsWith(ext))
      .map((f) => [f.slice(0, -ext.length), readFileSync(`${root}${dir}/${f}`, "utf8")]),
  );
const programs = compileBots(files("bots", ".tac"), placeConstants(deckMap(1)));
const world = createCity(seed, programs);
const text = files("chat", ".txt")[crowd];
if (text === undefined) throw new Error(`no crowd file content/chat/${crowd}.txt`);
const chat = new Chat({ crowd: parseCrowd(text), start: world.tick });

const STATES = ["mending", "fight", "walking", "den", "post", "stand"] as const;
type State = (typeof STATES)[number];
interface Tally {
  ticks: number;
  citizenTicks: number;
  states: Record<State, number>;
  rules: Map<string, number>;
}
const tallies = new Map<Beat, Tally>(
  BEATS.map((b) => [
    b,
    {
      ticks: 0,
      citizenTicks: 0,
      states: Object.fromEntries(STATES.map((s) => [s, 0])) as Record<State, number>,
      rules: new Map(),
    },
  ]),
);
/** The last tick each citizen struck or was struck. */
const lastFight = new Map<number, number>();
/** The first such tick after the ramp went down. */
const firstFight = new Map<number, number>();
const kills = new Map<number, number>();
/** Each citizen's rules in charge over the peace, scouts and sighting, and the flags it had then. */
const landingRules = new Map<number, Map<string, number>>();
const flags = new Map<number, string[]>();
/** Its Arms at the ramp and its stances over the landing, in turn. */
const atRamp = new Map<number, string>();
/** The first landing tick each citizen was in the city: the ramp's, or when it joined after. */
const joined = new Map<number, number>();
const LANDING: readonly Beat[] = ["peace", "scouts", "sighting"];
let beat: Beat = "transit";
let rampDown = -1;
const pct = (n: number, of: number): string =>
  `${of === 0 ? 0 : Math.round((1000 * n) / of) / 10}%`;
const clock = (t: number): string => {
  const s = Math.floor(t / 10);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const cycle = world.cycle;
if (!cycle) throw new Error("no cycle");
// The lift is known once the shield breaks, so it is read again each tick.
let lift = liftAt(cycle);
// The lift is read again each tick: it is known only once the shield breaks.
for (; world.tick <= lift; lift = liftAt(cycle)) {
  const events = step(world, chat.take(world.tick));
  const fought = (id: number): void => {
    lastFight.set(id, world.tick);
    if (rampDown >= 0 && !firstFight.has(id)) firstFight.set(id, world.tick);
  };
  for (const e of events) {
    if (e.type === "beat") {
      beat = e.beat;
      if (beat === "peace") rampDown = e.tick;
    } else if (e.type === "attack") fought(e.actor);
    else if (e.type === "hit") {
      fought(e.actor);
      fought(e.target);
    } else if (e.type === "down") kills.set(e.by, (kills.get(e.by) ?? 0) + 1);
    else if (e.type === "decide" && watch.size > 0) {
      const a = world.actors.find((o) => o.id === e.actor);
      if (!a || !watch.has(a.name)) continue;
      const pack = packNear(world, a, -9);
      const flag = flagPlace(world, a);
      console.log(
        `${a.name} ${clock(e.tick - cycle.start)} ${e.tick} "${programs[a.program]?.rules[e.rule]}" ${e.action} at (${a.x},${a.y})${a.path.length > 0 ? ` to (${a.path[a.path.length - 1]?.x},${a.path[a.path.length - 1]?.y})` : ""} flag ${flag ? `(${flag.x},${flag.y})` : "-"} pack ${pack ? `(${pack.x},${pack.y}) L${pack.level}` : "-"} memory ${a.memory.slice(0, 5).join(",")} params ${a.params.join(",")}`,
      );
    }
  }
  const tally = tallies.get(beat) as Tally;
  tally.ticks++;
  for (const a of world.actors) {
    if (a.kind !== ADVENTURER) continue;
    tally.citizenTicks++;
    let state: State;
    const aboard = onDeck(world, a.x, a.y);
    if (mending(a)) state = "mending";
    else if (world.tick - (lastFight.get(a.id) ?? -1000) < FIGHT || a.windup > 0 || a.recover > 0)
      state = "fight";
    else if (a.moveTicksLeft > 0 || a.path.length > 0) state = "walking";
    else if (aboard) state = "post";
    else {
      const den = denNear(world, a, -9);
      state = den && Math.abs(den.x - a.x) + Math.abs(den.y - a.y) <= DEN ? "den" : "stand";
    }
    tally.states[state]++;
    const rule = mending(a) ? "(mending)" : (programs[a.program]?.rules[a.rule] ?? "?");
    tally.rules.set(rule, (tally.rules.get(rule) ?? 0) + 1);
    if (!LANDING.includes(beat)) continue;
    const mine = landingRules.get(a.id) ?? new Map<string, number>();
    landingRules.set(a.id, mine);
    mine.set(rule, (mine.get(rule) ?? 0) + 1);
    const place = flagPlace(world, a);
    const flag = !place
      ? "none"
      : a.flag === 2
        ? `citizen ${world.actors.find((o) => o.id === a.flagOn)?.name ?? "?"}`
        : `${["none", "tile", "citizen", "home"][a.flag]}@${place.x},${place.y}`;
    const held = flags.get(a.id) ?? [];
    flags.set(a.id, held);
    const was = held[held.length - 1];
    const planted = a.flag === 0 ? "" : ` (planted ${clock(a.flagAt - cycle.start)})`;
    if (was === undefined || !was.startsWith(flag)) held.push(`${flag}${planted}`);
    const program = programs[a.program];
    const stance = program?.params.findIndex((p) => p.name === "stance") ?? -1;
    const value = stance < 0 ? "" : (program?.params[stance]?.values[a.params[stance] ?? 0] ?? "");
    if (!joined.has(a.id)) joined.set(a.id, world.tick);
    const seen = atRamp.get(a.id) ?? `Arms ${armsOf(a)}, ${value}`;
    const last = seen.replace(/ \(\d+:\d+\)$/, "");
    atRamp.set(
      a.id,
      last.endsWith(value) ? seen : `${seen} then ${value} (${clock(world.tick - cycle.start)})`,
    );
  }
}
const citizens = world.actors.filter((a) => a.kind === ADVENTURER);
console.log(`${crowd}, seed ${seed}: ${citizens.length} citizens, lift-off at tick ${lift}`);
for (const [b, t] of tallies) {
  if (t.ticks === 0) continue;
  const states = STATES.map((s) => `${s} ${pct(t.states[s], t.citizenTicks)}`).join(", ");
  const rules = [...t.rules]
    .sort((x, y) => y[1] - x[1])
    .slice(0, 8)
    .map(([r, n]) => `"${r}" ${pct(n, t.citizenTicks)}`)
    .join(", ");
  console.log(`\n${b}: ${t.ticks} ticks\n  ${states}\n  rules: ${rules}`);
}
const look = [...tallies.values()].reduce((n, t) => n + (t.rules.get("look about") ?? 0), 0);
console.log(`\n"look about" in charge for ${look} citizen-ticks in the cycle`);
console.log(`\nfirst blow or hit after the ramp (at ${clock(rampDown - (cycle.start ?? 0))}):`);
const late = citizens
  .map((a) => ({ a, first: firstFight.get(a.id) }))
  .sort((x, y) => (x.first ?? 1e9) - (y.first ?? 1e9));
const landing = (id: number): string => {
  const rules = [...(landingRules.get(id) ?? [])];
  const all = rules.reduce((n, [, k]) => n + k, 0);
  return rules
    .sort((x, y) => y[1] - x[1])
    .slice(0, 3)
    .map(([r, n]) => `"${r}" ${pct(n, all)}`)
    .join(", ");
};
// Every citizen with 20 or fewer, and with more only those first in a fight a
// minute or more after the ramp, or after they joined if that was later. The
// time is from the ramp, and from the join for one that joined after it.
const from = (id: number): number => Math.max(rampDown, joined.get(id) ?? rampDown);
const row = ({ a, first }: (typeof late)[number]): string => {
  const join = from(a.id) > rampDown ? `, joined ${clock(from(a.id) - cycle.start)}` : "";
  const when = first === undefined ? "never" : `+${Math.round((first - from(a.id)) / 10)}s`;
  return `  ${a.name.padEnd(16)} ${when}${join}  kills ${kills.get(a.id) ?? 0}  ${atRamp.get(a.id) ?? ""}\n      flags: ${(flags.get(a.id) ?? []).join(", ")}\n      ${landing(a.id)}`;
};
const later = late.filter(({ a, first }) => first === undefined || first - from(a.id) > 600);
console.log(`  ${citizens.length - later.length} within a minute; later or never: ${later.length}`);
console.log((citizens.length <= 20 ? late : later).map(row).join("\n"));
