// The long home-ahead sweep for city 2 medium, at 15 and at 150 awake. The
// sweep is a file a size so that the six run side by side; front.test.ts has
// the gate's one landing, and testing.ts the sweep itself.
import { describe } from "vitest";
import { homeAheadSweep, longHomeAheadSets } from "./testing.ts";

describe.runIf(process.env.IDLIN_LONG === "1")("home ahead of the front", () => {
  homeAheadSweep(longHomeAheadSets(2, "medium"));
});
