// Name tags on the deck in transit, as the capture draws them (#638): with the 15-chatter crowd
// aboard, every citizen is named, and each name sits nearer its own owner's hat than anyone
// else's, so it never reads as a neighbour's.
import { readFileSync } from "node:fs";
import { Chat, parseCrowd } from "@idlin/chat";
import { blowsOf, createCity, knocksOf, readMessage, step, viewerMessage } from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { shippedPrograms } from "../../../sim/src/testing.ts";
import { Draw } from "./draw.ts";
import { hatTopOf, lookOf } from "./figure.ts";
import { tagSeen } from "./stage.ts";
import type { Surface } from "./surface.ts";
import { WorldScene } from "./world.ts";

/** A surface that draws nothing. */
const blank = (): Surface => ({
  kind: "canvas",
  vertices: 0,
  begin() {},
  anchor() {},
  poly() {},
  strip() {},
  brush() {},
  hatch() {},
  layer: (_name: string, _key: string, paint: () => void) => paint(),
  keep: (_name: string, _key: readonly number[], draw: () => void) => draw(),
  text() {},
  paper() {},
  end() {},
  finish() {},
});

const programs = shippedPrograms();
const crowd = readFileSync(
  new URL("../../../../content/chat/crowd-15.txt", import.meta.url),
  "utf8",
);

/**
 * The scene at `tick` as the capture opens it: the city run on from its start, the scene handed
 * the last 20 seconds and drawn three times a tick over the last second.
 */
function deckAt(tick: number) {
  const world = createCity(1, programs);
  const chat = new Chat({ crowd: parseCrowd(crowd), start: world.tick });
  const scene = new WorldScene();
  while (world.tick < tick) {
    const events = step(world, chat.take(world.tick));
    if (world.tick + 1 >= tick - 200)
      scene.take(
        readMessage(viewerMessage(world, blowsOf(events), knocksOf(events)), null, programs),
      );
    if (world.tick > tick - 10 && world.tick < tick)
      for (const k of [0, 1, 2]) scene.draw(new Draw(blank()), (world.tick + k / 3) / 10);
  }
  scene.draw(new Draw(blank()), tick / 10);
  return scene.probe(tick / 10);
}

describe("name tags on the deck", () => {
  // 0:30, 1:30 and 2:30 in transit: the look pass on #637 found names over a neighbour's hat
  // or missing in each of these frames.
  for (const tick of [300, 900, 1500])
    it(`names everyone aboard nearest their own hat at ${tick / 10} s`, () => {
      const probe = deckAt(tick);
      expect(probe.shot).toBe("transit");
      expect(probe.aboard.length).toBeGreaterThan(10);
      const hats = probe.aboard.map((a) => ({
        id: a.id,
        x: a.x,
        y: a.y - a.size * hatTopOf(lookOf(a.id)),
      }));
      for (const a of probe.aboard) {
        const tag = probe.tags.find((g) => g.key === a.id);
        expect(tag && tagSeen(tag), `citizen ${a.id} is named`).toBeGreaterThan(0);
        if (!tag) continue;
        // The middle of the tag's letters.
        const mx = tag.cx;
        const my = tag.base - tag.size * 0.33;
        const from = (h: { x: number; y: number }): number => Math.hypot(h.x - mx, h.y - my);
        const own = from(hats.find((h) => h.id === a.id) as { x: number; y: number });
        // Within a pixel of as near counts as a tie, as the layout counts it.
        for (const h of hats)
          if (h.id !== a.id)
            expect(from(h), `${tag.name}'s tag against citizen ${h.id}'s hat`).toBeGreaterThan(
              own - 1,
            );
      }
    }, 60_000);
});
