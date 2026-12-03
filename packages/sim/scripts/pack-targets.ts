// Counts how laid packs take and drop their targets on seeded landings of the
// first city, from the ramp coming down to the march, and why each drop
// happened (issue #508). A drop is a pack letting go of the citizen it was
// going for; a switch is a drop where it takes another on the same tick, so
// it never stands down; a quick re-take is a pack that stood down taking a
// citizen again within a second. From the ramp to lift-off it also counts
// citizens down and stripped, monsters killed while their pack watched a
// citizen out of its pocket, and citizens standing 10 s or more on one tile
// on "a pack here" or "to a pack".
//
//   docker compose run --rm dev node packages/sim/scripts/pack-targets.ts [seeds] [size] [first]
//
// seeds is how many landings at each crowd (15 and 150), 3 by default, from
// seed `first` (1 by default); size is the landing's size class, large by
// default.

import type { SizeClass } from "../src/landing.ts";
import { packTargets } from "../src/testing.ts";

const args = process.argv.slice(2);
const numbers = args.filter((a) => /^\d+$/.test(a)).map(Number);
const seeds = numbers[0] ?? 3;
const first = numbers[1] ?? 1;
const size = (args.find((a) => !/^\d+$/.test(a)) ?? "large") as SizeClass;

for (const awake of [15, 150] as const)
  for (let seed = first; seed < first + seeds; seed++) {
    const r = packTargets(seed, size, awake, true);
    const why = Object.entries(r.why)
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => `${k} ${n}`)
      .join(", ");
    console.log(
      `${size} ${awake} seed ${seed}: takes ${r.takes}, drops ${r.drops} ` +
        `(switches ${r.switches}; stood down after under 2 s ${r.short}, under 1 s ${r.underOne}); ` +
        `re-takes after standing down ${r.retakes}, within 1 s ${r.quick}\n` +
        `  why: ${why}; nearest monster within ${r.inSight} tiles at ${r.dropsInSight} stand-downs\n` +
        `  citizens down ${r.downs}, stripped at lift-off ${r.stripped}, idle kills ${r.idleKills}, ` +
        `stalls ${r.stalls} (${r.stallTicks} ticks, longest ${r.longestStall})`,
    );
  }
