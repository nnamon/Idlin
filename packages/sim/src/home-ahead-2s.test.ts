// The long home-ahead sweep for city 2 small, at 15 and at 150 awake. The
// sweep is a file a size so that the six run side by side; front.test.ts has
// the gate's one landing, and testing.ts the sweep itself.
import { describe } from "vitest";
import { homeAheadSweep, longHomeAheadSets } from "./testing.ts";

describe.runIf(process.env.IDLIN_LONG === "1")("home ahead of the front", () => {
  // One landing misses one citizen; the other sizes miss none (#669 traced
  // and fixed the last eight before melee went to one tile, #760). At 150,
  // seed 81, Huckleberry_H is at the rim in a fight with three packs, 16
  // fodder and two brutes, when the front is sighted. It cuts its way out
  // but takes 220 ticks to do it, and the black catches it on the way home.
  homeAheadSweep(longHomeAheadSets(2, "small"), { landings: 1, citizens: 1 });
});
