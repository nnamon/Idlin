// What becomes of the flags chatters plant on tiles out on a landing: the
// city the server makes on a seed, with a crowd file's chatters typing as the
// server's chat does, from 0:00 to lift-off. Each tile flag up on a landing
// (from the legs-plant to the lift) is followed from when it went up until it
// came down or was moved: how near its citizen got, in steps in a straight
// grid line as `distance(flag)` reads them, and what took it down. A flag is
// reached when its citizen stood within 6 steps of it, where Deckhand's flag
// rules count it there. Those never reached are listed, longest up first.
//
// It also counts the full bags under a flag: decisions a citizen with all 4
// slots of its haul full made by one of the tile flag's rules ("by the flag",
// "to the flag", "at the flag"), in runs that end when the bag is banked or
// another rule takes over.
//
//   docker compose run --rm dev node packages/chat/scripts/flag-count.ts [crowd-15|crowd-150] [seed]

import { readdirSync, readFileSync } from "node:fs";
import { type Beat, liftAt } from "../../sim/src/cycle.ts";
import { deckMap } from "../../sim/src/deck.ts";
import { slotsOf } from "../../sim/src/haul.ts";
import { placeConstants } from "../../sim/src/map.ts";
import { FLAG_TILE } from "../../sim/src/orders.ts";
import { compileBots } from "../../sim/src/tactics.ts";
import { ADVENTURER, createCity, step } from "../../sim/src/world.ts";
import { Chat, parseCrowd } from "../src/index.ts";

const crowd = process.argv[2] ?? "crowd-15";
const seed = Number(process.argv[3] ?? 1);
const REACHED = 6;
const FULL = 4;
const FLAG_RULES = new Set(["by the flag", "to the flag", "at the flag"]);
const LANDED: readonly Beat[] = ["peace", "scouts", "sighting", "march", "siege", "break"];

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
const cycle = world.cycle;
if (!cycle) throw new Error("no cycle");
// The lift is known once the shield breaks, so it is read again each tick.
let lift = liftAt(cycle);
const clock = (t: number): string => {
  const s = Math.floor((t - cycle.start) / 10);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

interface Followed {
  readonly name: string;
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly up: number;
  readonly first: number;
  nearest: number;
  down: number;
  end: string;
  /** Ticks each rule was in charge while it stood and was not yet reached. */
  readonly rules: Map<string, number>;
}
const open = new Map<number, Followed>();
const done: Followed[] = [];
const close = (id: number, end: string): void => {
  const f = open.get(id);
  if (!f) return;
  open.delete(id);
  f.down = world.tick;
  f.end = end;
  done.push(f);
};
let beat: Beat = "transit";
/** Full-bag decisions under a tile flag's rules, and the runs of them. */
let fullDecisions = 0;
let fullRuns = 0;
const fullNow = new Set<number>();
const fullWho = new Map<string, number>();
// The lift is read again each tick: it is known only once the shield breaks.
for (; world.tick <= lift; lift = liftAt(cycle)) {
  for (const e of step(world, chat.take(world.tick))) {
    if (e.type === "beat") beat = e.beat;
    if (e.type !== "decide") continue;
    const a = world.actors.find((o) => o.id === e.actor);
    if (!a || a.kind !== ADVENTURER) continue;
    const rule = programs[a.program]?.rules[e.rule] ?? "";
    if (a.flag === FLAG_TILE && FLAG_RULES.has(rule) && slotsOf(a.haul) >= FULL) {
      fullDecisions++;
      if (!fullNow.has(a.id)) fullRuns++;
      fullNow.add(a.id);
      fullWho.set(a.name, (fullWho.get(a.name) ?? 0) + 1);
    } else fullNow.delete(a.id);
  }
  const landed = LANDED.includes(beat);
  for (const a of world.actors) {
    if (a.kind !== ADVENTURER) continue;
    const f = open.get(a.id);
    const key = a.flag === FLAG_TILE && landed ? `${a.flagX},${a.flagY},${a.flagAt}` : "";
    if (f && f.key !== key) close(a.id, key === "" ? (landed ? "taken down" : "lift") : "moved");
    if (key === "") continue;
    let g = open.get(a.id);
    const steps = Math.abs(a.x - a.flagX) + Math.abs(a.y - a.flagY);
    if (!g) {
      g = {
        name: a.name,
        key,
        x: a.flagX,
        y: a.flagY,
        up: a.flagAt,
        first: steps,
        nearest: steps,
        down: -1,
        end: "",
        rules: new Map(),
      };
      open.set(a.id, g);
    }
    g.nearest = Math.min(g.nearest, steps);
    if (g.nearest > REACHED) {
      const rule = programs[a.program]?.rules[a.rule] ?? "?";
      g.rules.set(rule, (g.rules.get(rule) ?? 0) + 1);
    }
  }
}
for (const id of [...open.keys()]) close(id, "lift");
// Why a flag was never reached, by the rules in charge while it stood:
// "home" when the rules that take a citizen home for the lift had most of
// it, "fight" when a fight's rules did, "short" when it stood fewer than
// SHORT ticks a step of where it started, too short a time to walk there,
// and "left" for the rest, where the citizen went about other work.
const SHORT = 6;
const HOME = new Set(["cut a way home", "home for the march", "turn back"]);
const FIGHT = new Set(["step out", "drink", "keep clear", "strike", "go at it"]);
const why = (f: Followed): string => {
  const all = [...f.rules.values()].reduce((n, k) => n + k, 0);
  const of = (set: Set<string>): number =>
    [...f.rules].reduce((n, [r, k]) => n + (set.has(r) ? k : 0), 0);
  if (2 * of(HOME) > all) return "home";
  if (2 * of(FIGHT) > all) return "fight";
  if (f.down - f.up < SHORT * f.first) return "short";
  return "left";
};
const missed = done
  .filter((f) => f.nearest > REACHED)
  .sort((p, q) => q.down - q.up - (p.down - p.up));
const WHY = ["left", "fight", "short", "home"];
console.log(`${crowd}, seed ${seed}: ${done.length} tile flags up on the landing`);
console.log(
  `  reached (within ${REACHED} steps): ${done.length - missed.length}, never reached: ${missed.length} (${WHY.map((w) => `${w} ${missed.filter((f) => why(f) === w).length}`).join(", ")})`,
);
for (const w of WHY)
  for (const f of missed.filter((g) => why(g) === w)) {
    const rules = [...f.rules]
      .sort((p, q) => q[1] - p[1])
      .slice(0, 4)
      .map(([r, n]) => `"${r}" ${n}`)
      .join(", ");
    console.log(
      `  ${w.padEnd(5)} ${f.name.padEnd(16)} (${f.x},${f.y}) up ${clock(f.up)} for ${f.down - f.up} ticks, ${f.end}; ${f.first} steps off at first, nearest ${f.nearest}; ${rules}`,
    );
  }
console.log(
  `full bag (${FULL} slots) under a tile flag's rules: ${fullDecisions} decisions in ${fullRuns} runs, by ${fullWho.size} citizens`,
);
for (const [name, n] of [...fullWho].sort((p, q) => q[1] - p[1]).slice(0, 10))
  console.log(`  ${name}: ${n}`);
