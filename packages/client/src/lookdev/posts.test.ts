// The crew aboard as the city drawing stands them (#595): a citizen at its
// post is drawn at its station in the look target, one walking walks from
// tile to tile as the sim steps it, and a working part only works while its
// citizen stands at it.
import { cityOf, postsOf } from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { lookOf } from "./figure.ts";
import type { AboardNow } from "./message.ts";
import { STATION, STATIONS, WORK_DRAWINGS } from "./topcity.ts";
import { crewOf, deckPlace, worksOf } from "./world.ts";

const { seats } = postsOf(1);
const seatOf = (name: string, k = 0): number =>
  seats.findIndex((s) => s.name === name && s.k === k);

/** One aboard, standing on (x, y) or stepping onto it from (fromX, fromY). */
function one(
  id: number,
  post: number,
  x: number,
  y: number,
  more: Partial<AboardNow> = {},
): AboardNow {
  return {
    id,
    look: lookOf(id),
    x,
    y,
    walking: false,
    resting: false,
    face: 1,
    post,
    spot: -1,
    tileX: x,
    tileY: y,
    fromX: x,
    fromY: y,
    done: 1,
    ...more,
  };
}

describe("the crew at their posts", () => {
  it("draws a citizen on its post's tile at the look target's station for it", () => {
    const bellows = seatOf("bellows");
    const wheel = seatOf("wheel");
    const s = seats[bellows] as { x: number; y: number };
    const w = seats[wheel] as { x: number; y: number };
    const [a, b] = crewOf([one(1, bellows, s.x, s.y), one(2, wheel, w.x, w.y)], 1, 0);
    expect(a?.station).toEqual(STATIONS[STATION.bellows]);
    expect(b?.station).toEqual(STATIONS[STATION.helm]);
  });

  it("draws a place off watch in its act: asleep in a bunk, at the rail leaning out", () => {
    const bunk = seats.findIndex((s) => s.name === "bunk");
    const rail = seats.findIndex((s) => s.name === "rail" && s.rank > 0);
    const [b, r] = crewOf(
      [
        one(1, bunk, seats[bunk]?.x ?? 0, seats[bunk]?.y ?? 0),
        one(2, rail, seats[rail]?.x ?? 0, seats[rail]?.y ?? 0),
      ],
      1,
      0,
    );
    expect(b?.station.act).toBe("sleep");
    expect(r?.station.act).toBe("rail");
  });

  it("walks a citizen from tile to tile, the last step ending at its station", () => {
    const forge = seatOf("forge");
    const s = seats[forge] as { x: number; y: number };
    const station = STATIONS[STATION.smith] as { x: number; y: number };
    const from = { fromX: s.x, fromY: s.y + 1, walking: true };
    const start = crewOf([one(1, forge, s.x, s.y, { ...from, done: 0 })], 1, 0)[0];
    const half = crewOf([one(1, forge, s.x, s.y, { ...from, done: 0.5 })], 1, 0)[0];
    const end = crewOf([one(1, forge, s.x, s.y, { ...from, done: 1 })], 1, 0)[0];
    const [fx, fy] = deckPlace(s.x, s.y + 1, cityOf(1), 0);
    expect([start?.station.x, start?.station.y]).toEqual([fx, fy]);
    expect([end?.station.x, end?.station.y]).toEqual([station.x, station.y]);
    expect(half?.station.x).toBeCloseTo((fx + station.x) / 2);
    // It is drawn walking, leaning into the step, not in the station's act.
    expect(half?.pose?.lean).toBeCloseTo(0.17);
  });

  it("stands a citizen off its post's tile on its own tile, not at the station", () => {
    const forge = seatOf("forge");
    const s = seats[forge] as { x: number; y: number };
    const [a] = crewOf([one(1, forge, s.x + 2, s.y + 2)], 1, 0);
    expect([a?.station.x, a?.station.y]).toEqual(deckPlace(s.x + 2, s.y + 2, cityOf(1), 0));
    expect(a?.station.act).toBe("idle");
  });

  it("draws a spot as waiting at the muster and at the rail on a landing", () => {
    const spot = seats.findIndex((s) => s.name === "deck" && s.rank > 0);
    const post = seatOf("chart");
    const s = seats[spot] as { x: number; y: number };
    const aboard = [one(1, post, s.x, s.y, { spot })];
    expect(crewOf(aboard, 1, 0, "muster")[0]?.station.act).toBe("idle");
    expect(crewOf(aboard, 1, 0, "landing")[0]?.station.act).toBe("rail");
  });
});

describe("the working parts", () => {
  const bellows = seatOf("bellows");
  const at = seats[bellows] as { x: number; y: number };

  it("hold their first drawing with nobody at them", () => {
    for (let tick = 0; tick < 60; tick++)
      expect(worksOf([], 1, tick)).toEqual({ bellows: 0, wheel: 0, crane: 0, engine: 0 });
  });

  it("change drawing on the ticks their citizen stands at them, and only those", () => {
    const seen = new Set<number>();
    for (let tick = 0; tick < 60; tick++)
      seen.add(worksOf([one(1, bellows, at.x, at.y)], 1, tick).bellows);
    expect(seen.size).toBe(WORK_DRAWINGS.bellows);
    // Walking to it, lying down by it, or on its tile holding another seat, nobody works it.
    const spare = seats.findIndex((s, i) => i !== bellows && s.x === at.x && s.y === at.y);
    for (let tick = 0; tick < 60; tick++) {
      const away = [
        one(1, bellows, at.x, at.y, { walking: true, done: 0.5, fromX: at.x + 1 }),
        one(2, bellows, at.x, at.y, { resting: true }),
        one(3, spare, at.x, at.y),
      ];
      for (const a of away) expect(worksOf([a], 1, tick).bellows).toBe(0);
    }
  });
});
