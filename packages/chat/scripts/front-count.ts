// What the citizens of a live city do from the sighting to the front reaching
// the bubble (docs/slice.md, section 1, the front and the march; #599): the
// city the server makes on a seed, with a crowd file's chatters typing as the
// server's chat does. Each tick of that span every citizen is counted in one
// of these:
//
//   aboard    on the deck
//   mending   carried aboard after a down
//   walking   with a step under way or a walk ahead of it
//   near      standing out with a monster or the black within 9 tiles
//   idle      standing out with no monster and no black within 9 tiles
//
// "Within 9 tiles" is a monster no more than 9 tiles off along either axis,
// and `horde_distance` under 9 for the black. The rules in charge are counted
// too, and the life any citizen lost on ground the black held.
//
//   docker compose run --rm dev node packages/chat/scripts/front-count.ts [crowd-15|crowd-150] [seed]

import { readdirSync, readFileSync } from "node:fs";
import { SIGHTING, siegeAt } from "../../sim/src/cycle.ts";
import { deckMap } from "../../sim/src/deck.ts";
import { blackAt, hordeDistance } from "../../sim/src/front.ts";
import { placeConstants } from "../../sim/src/map.ts";
import { onDeck } from "../../sim/src/posts.ts";
import { compileBots } from "../../sim/src/tactics.ts";
import { ADVENTURER, createCity, mending, step } from "../../sim/src/world.ts";
import { Chat, parseCrowd } from "../src/index.ts";

const crowd = process.argv[2] ?? "crowd-15";
const seed = Number(process.argv[3] ?? 1);
const NEAR = 9;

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

const STATES = ["aboard", "mending", "walking", "near", "idle"] as const;
type State = (typeof STATES)[number];
const states = Object.fromEntries(STATES.map((s) => [s, 0])) as Record<State, number>;
const rules = new Map<string, number>();
let citizenTicks = 0;
let outTicks = 0;
let blackLost = 0;
let onBlackTicks = 0;
const pct = (n: number, of: number): string =>
  `${of === 0 ? 0 : Math.round((1000 * n) / of) / 10}%`;

const from = cycle.start + SIGHTING;
const to = siegeAt(cycle);
while (world.tick < to) {
  const hp = new Map(world.actors.map((a) => [a.id, a.hp]));
  step(world, chat.take(world.tick));
  if (world.tick <= from) continue;
  for (const a of world.actors) {
    if (a.kind !== ADVENTURER) continue;
    citizenTicks++;
    if (blackAt(world, a.x, a.y)) {
      onBlackTicks++;
      blackLost += Math.max(0, (hp.get(a.id) ?? a.hp) - a.hp);
    }
    let state: State;
    if (mending(a)) state = "mending";
    else if (onDeck(world, a.x, a.y)) state = "aboard";
    else if (a.moveTicksLeft > 0 || a.path.length > 0) state = "walking";
    else {
      const monster = world.actors.some(
        (m) => m.kind !== ADVENTURER && Math.max(Math.abs(m.x - a.x), Math.abs(m.y - a.y)) <= NEAR,
      );
      state = monster || hordeDistance(world, a) < NEAR ? "near" : "idle";
    }
    if (state !== "aboard" && state !== "mending") outTicks++;
    states[state]++;
    const rule = mending(a) ? "(mending)" : (programs[a.program]?.rules[a.rule] ?? "?");
    rules.set(rule, (rules.get(rule) ?? 0) + 1);
  }
}

const citizens = world.actors.filter((a) => a.kind === ADVENTURER).length;
console.log(`${crowd}, seed ${seed}: ${citizens} citizens, ticks ${from} to ${to}`);
console.log(`  ${STATES.map((s) => `${s} ${pct(states[s], citizenTicks)}`).join(", ")}`);
console.log(
  `  idle out: ${pct(states.idle, citizenTicks)} of the citizens' time, ${pct(states.idle, outTicks)} of their time out`,
);
console.log(
  `  rules: ${[...rules]
    .sort((x, y) => y[1] - x[1])
    .slice(0, 10)
    .map(([r, n]) => `"${r}" ${pct(n, citizenTicks)}`)
    .join(", ")}`,
);
console.log(`  on the black: ${onBlackTicks} citizen-ticks, ${blackLost} life lost there`);
