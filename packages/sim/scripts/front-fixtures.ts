// Refresh the pressed-citizen fixtures before the horde comes into sight.
// docker compose run --rm dev node packages/sim/scripts/front-fixtures.ts
import { writeFileSync } from "node:fs";
import { SIGHTING } from "../src/cycle.ts";
import { frontCrowd } from "../src/testing.ts";
import { ADVENTURER, snapshot, step } from "../src/world.ts";

for (const [seed, size] of [
  [53, "large"],
  [81, "small"],
] as const) {
  const world = frontCrowd(seed, 2, size, 150);
  while (world.tick < SIGHTING - 1) step(world);
  // The away chatters have a test timestamp before tick 0. Reset it for
  // restore's validation. The test marks the same chatters away on load.
  for (const a of world.actors) if (a.kind === ADVENTURER && a.heard < 0) a.heard = 0;
  writeFileSync(
    new URL(`../src/fixtures/front-${seed}.snapshot`, import.meta.url),
    `${snapshot(world)}\n`,
  );
}
