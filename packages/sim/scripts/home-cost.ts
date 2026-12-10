// What the way home costs over the home-ahead sweep's landings: for each
// landing, the citizens it misses (as testing.ts's `homeAhead` counts them),
// the citizens' downs from legs-plant to the siege and from the sighting,
// the monsters killed, the loot banked at the siege, how many ticks before
// the 30-second check the last present citizen got inside, the run's time,
// and what the ticks from the sighting to the siege cost: the tiles the
// citizens' own searches took (`workOf`, field.ts), the most in one tick, and
// the time a tick took on average.
//
//   docker compose run --rm dev node packages/sim/scripts/home-cost.ts <city> <size> <crowd> [seed...]
//
// With no seeds it takes the long sweep's for that size (testing.ts,
// `longHomeAheadSets`). It prints a line per landing and the totals.

import { LEGS_PLANT, SIGHTING, siegeAt } from "../src/cycle.ts";
import { workOf } from "../src/field.ts";
import { BLACK_GRACE, blackClock } from "../src/front.ts";
import { bankedCount } from "../src/haul.ts";
import type { CitySize, SizeClass } from "../src/landing.ts";
import { landingOf, type Plate } from "../src/packs.ts";
import { frontCrowd, longHomeAheadSets } from "../src/testing.ts";
import { type Actor, ADVENTURER, aboard, mending, step, type World } from "../src/world.ts";

const [cityArg, sizeArg, crowdArg, ...seedArgs] = process.argv.slice(2);
const city = Number(cityArg) as CitySize;
const size = sizeArg as SizeClass;
const crowd = Number(crowdArg) as 15 | 150;
const seeds =
  seedArgs.length > 0
    ? seedArgs.map(Number)
    : (
        longHomeAheadSets(city, size).find((s) => s[2] === crowd) as [
          unknown,
          unknown,
          unknown,
          number[],
        ]
      )[3];

function inside(world: World, a: Actor): boolean {
  if (aboard(world.atlas, a.x, a.y)) return true;
  const { landing, ox, oy } = landingOf(world) as NonNullable<ReturnType<typeof landingOf>>;
  const lx = a.x + ox;
  const ly = a.y + oy;
  if (lx < 0 || ly < 0 || lx >= landing.width || ly >= landing.height) return false;
  return landing.districtAt[ly * landing.width + lx] === 0;
}

const total = {
  missed: 0,
  landings: 0,
  downs: 0,
  homeDowns: 0,
  kills: 0,
  banked: 0,
  ms: 0,
  search: 0,
  homeMs: 0,
  homeTicks: 0,
};
let worstSlack = Number.MAX_SAFE_INTEGER;
let worstPeak = 0;
for (const seed of seeds) {
  const t0 = performance.now();
  const world = frontCrowd(seed, city, size, crowd);
  const cycle = world.cycle as NonNullable<World["cycle"]>;
  const citizens = world.actors.filter((a) => a.kind === ADVENTURER);
  const away = new Set(
    citizens.filter((a) => cycle.start + SIGHTING - a.heard >= 12_000).map((a) => a.id),
  );
  const end = siegeAt(cycle);
  const check = end - 300;
  const missed = new Set<string>();
  const lastOut = new Map<number, number>();
  const wasUp = new Map<number, boolean>(citizens.map((a) => [a.id, a.hp > 0]));
  let downs = 0;
  let homeDowns = 0;
  const work = workOf(world);
  let search = 0;
  let searchPeak = 0;
  let homeMs = 0;
  let homeTicks = 0;
  while (world.tick < end) {
    const homeward = world.tick >= cycle.start + SIGHTING;
    const before = work.searchTiles;
    const t1 = performance.now();
    step(world);
    if (homeward) {
      homeMs += performance.now() - t1;
      homeTicks++;
      search += work.searchTiles - before;
      searchPeak = Math.max(searchPeak, work.searchTiles - before);
    }
    const clock = blackClock(world);
    for (const a of citizens) {
      const up = a.hp > 0;
      if (wasUp.get(a.id) && !up && world.tick >= cycle.start + LEGS_PLANT) {
        downs++;
        if (world.tick >= cycle.start + SIGHTING) homeDowns++;
      }
      wasUp.set(a.id, up);
      if (clock && world.tick - clock(a.x, a.y) >= BLACK_GRACE && !mending(a)) missed.add(a.name);
      if (!away.has(a.id) && world.tick <= check && !inside(world, a))
        lastOut.set(a.id, world.tick);
    }
    if (world.tick === check)
      for (const a of citizens) if (!away.has(a.id) && !inside(world, a)) missed.add(a.name);
  }
  for (const a of citizens)
    if (away.has(a.id) && !aboard(world.atlas, a.x, a.y)) missed.add(a.name);
  const latest = Math.max(cycle.start + SIGHTING, ...lastOut.values());
  const slack = check - latest;
  const kills = (world.plate as Plate).kills;
  const banked = citizens.reduce((n, a) => n + bankedCount(a), 0);
  const ms = Math.round(performance.now() - t0);
  const tickMs = (homeMs / homeTicks).toFixed(2);
  console.log(
    `city ${city} ${size} ${crowd} seed ${seed}: missed ${missed.size} downs ${downs} home-downs ${homeDowns} kills ${kills} banked ${banked} slack ${slack} ms ${ms} search ${search} peak ${searchPeak} tick-ms ${tickMs}${missed.size > 0 ? ` (${[...missed].join(", ")})` : ""}`,
  );
  total.missed += missed.size;
  total.landings += missed.size > 0 ? 1 : 0;
  total.downs += downs;
  total.homeDowns += homeDowns;
  total.kills += kills;
  total.banked += banked;
  total.ms += ms;
  total.search += search;
  total.homeMs += homeMs;
  total.homeTicks += homeTicks;
  worstSlack = Math.min(worstSlack, slack);
  worstPeak = Math.max(worstPeak, searchPeak);
}
const { homeMs, homeTicks, ...shown } = total;
console.log(
  `total city ${city} ${size} ${crowd}, ${seeds.length} landings: ${JSON.stringify({ ...shown, worstSlack, worstPeak, tickMs: Number((homeMs / homeTicks).toFixed(2)) })}`,
);
