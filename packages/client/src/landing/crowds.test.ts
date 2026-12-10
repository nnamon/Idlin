import { frontOf, landingFor, NEVER, SIGHTING, takenAt } from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { lookOf, NEWCOMER } from "../citizen/look.ts";
import { blackTimes } from "./black.ts";
import { FODDER_WIDE, HEAD_ROOM, heapOf, type Placed, spreadDeck } from "./crowds.ts";
import { citizenKey } from "./frames.ts";
import { NUMBER_STEP, placeNumber } from "./numbers.ts";
import type { Box } from "./plates.ts";
import { DEPTH, SHEAR } from "./project.ts";

const overlaps = (a: Box, b: Box): boolean =>
  a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

describe("the deck's crowd", () => {
  const box = [10.2, 4.35, 22.8, 9.88] as const;
  const onScreen = (p: readonly [number, number], tile: number): [number, number] => [
    (p[0] - SHEAR * p[1]) * tile,
    DEPTH * p[1] * tile,
  ];

  it("spreads a knot on three tiles over the deck, every head clear of the others", () => {
    // As the sim stacks them at the ramp head: 43, 21 and 58 on three tiles.
    const figures: Placed[] = [];
    let id = 0;
    for (const [x, n] of [
      [15, 43],
      [16, 21],
      [17, 58],
    ] as const)
      for (let k = 0; k < n; k++) figures.push({ id: id++, x: x + 0.5, y: 4.5 });
    const tile = 32;
    const laid = spreadDeck(figures, box, tile);
    const pts = figures.map((f) => laid.get(f.id) as [number, number]);
    let close = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i] as [number, number];
      expect(p[0]).toBeGreaterThanOrEqual(box[0] - 1e-9);
      expect(p[0]).toBeLessThanOrEqual(box[2] + 1e-9);
      expect(p[1]).toBeGreaterThanOrEqual(box[1] - 1e-9);
      expect(p[1]).toBeLessThanOrEqual(box[3] + 1e-9);
      for (let j = i + 1; j < pts.length; j++) {
        const [au, av] = onScreen(p, tile);
        const [bu, bv] = onScreen(pts[j] as [number, number], tile);
        if (Math.hypot(au - bu, av - bv) < HEAD_ROOM * 0.75) close++;
      }
    }
    // A full deck is tight; almost no two heads closer than three quarters of the room.
    expect(close).toBeLessThan(pts.length * 0.05);
    // And it covers the deck, not the ramp head: figures stand in every quarter of it.
    const mx = (box[0] + box[2]) / 2;
    const my = (box[1] + box[3]) / 2;
    const quarters = new Set(pts.map((p) => `${p[0] < mx ? 0 : 1}${p[1] < my ? 0 : 1}`));
    expect(quarters.size).toBe(4);
  });

  it("keeps a figure where it was laid while it stays on its tile", () => {
    const figures: Placed[] = Array.from({ length: 30 }, (_, id) => ({
      id,
      x: 12.5 + (id % 5),
      y: 5.5 + Math.floor(id / 10),
    }));
    // Settles: tick on tick, each moves less, and after a few ticks it barely moves.
    let held = spreadDeck(figures, box, 24);
    let most = Number.POSITIVE_INFINITY;
    for (let tick = 0; tick < 6; tick++) {
      const next = spreadDeck(figures, box, 24, held);
      let moved = 0;
      for (const f of figures) {
        const a = held.get(f.id) as [number, number];
        const b = next.get(f.id) as [number, number];
        moved = Math.max(moved, Math.hypot(a[0] - b[0], a[1] - b[1]));
      }
      expect(moved).toBeLessThanOrEqual(most + 1e-9);
      most = moved;
      held = next;
    }
    expect(most).toBeLessThan(0.02);
  });
});

describe("a fodder heap", () => {
  it("overlaps each body with its nearest by a third to a half of a body", () => {
    const tile = 24;
    const bodies: Placed[] = Array.from({ length: 12 }, (_, id) => ({
      id,
      x: 30 + (id % 4),
      y: 20 + Math.floor(id / 4),
    }));
    const laid = heapOf(bodies, tile);
    const pts = bodies.map((b) => {
      const p = laid.get(b.id) as [number, number];
      return [(p[0] - SHEAR * p[1]) * tile, DEPTH * p[1] * tile] as const;
    });
    for (let i = 0; i < pts.length; i++) {
      let near = Number.POSITIVE_INFINITY;
      for (let j = 0; j < pts.length; j++) {
        if (i === j) continue;
        const a = pts[i] as readonly [number, number];
        const b = pts[j] as readonly [number, number];
        near = Math.min(near, Math.hypot(a[0] - b[0], a[1] - b[1]));
      }
      // Middles half to two thirds of a body apart: overlapping by a half to a third.
      expect(near).toBeGreaterThan(FODDER_WIDE * 0.35);
      expect(near).toBeLessThan(FODDER_WIDE * 0.7);
    }
    // No two at even offsets in a grid: the heap is not the pack's rows.
    const rows = new Set(pts.map((p) => Math.round(p[1])));
    expect(rows.size).toBeGreaterThan(6);
  });
});

describe("blows' numbers", () => {
  it("never lays a number over another or a head, and leaves it out when there's no room", () => {
    const taken: Box[] = [];
    const heads: Box[] = [[492, 458, 508, 474]];
    let placed = 0;
    for (let k = 0; k < 40; k++) {
      const spot = placeNumber(500, 500, 44, [1, 0], 24, 22, taken, heads, 1920, 1080);
      if (!spot) continue;
      placed++;
      const b: Box = [500 + spot[0], 500 + spot[1], 524 + spot[0], 522 + spot[1]];
      for (const t of taken) expect(overlaps(b, t)).toBe(false);
      for (const h of heads) expect(overlaps(b, h)).toBe(false);
      // Never further than three steps along the blow and a row up.
      expect(Math.abs(spot[0] + 12)).toBeLessThanOrEqual(3 * NUMBER_STEP + 1);
      taken.push(b);
    }
    expect(placed).toBeGreaterThan(1);
    expect(placed).toBeLessThan(40);
  });

  it("steps aside along the blow first", () => {
    const first = placeNumber(500, 500, 44, [1, 0], 24, 22, [], [], 1920, 1080) as [number, number];
    const b: Box = [500 + first[0], 500 + first[1], 524 + first[0], 522 + first[1]];
    const second = placeNumber(500, 500, 44, [1, 0], 24, 22, [b], [], 1920, 1080) as [
      number,
      number,
    ];
    expect(second[0]).toBeGreaterThan(first[0]);
  });
});

describe("the citizens' frame cache", () => {
  it("tells loads apart only on the drawings that carry one", () => {
    const look = { look: lookOf("jen"), gear: NEWCOMER };
    expect(citizenKey(look, "stand", "S", 40, 1)).toBe(citizenKey(look, "stand", "S", 40, 3));
    expect(citizenKey(look, "carry-stand", "S", 40, 1)).not.toBe(
      citizenKey(look, "carry-stand", "S", 40, 3),
    );
  });
});

describe("the black's creep", () => {
  it("reaches ground the front never takes out on the landing, after the ground round it", () => {
    const landing = landingFor(1, { seed: 1, size: "large", biome: "crags", level: 5 });
    const front = frontOf(landing);
    const at = blackTimes(landing, front);
    let crept = 0;
    let open = 0;
    for (let i = 0; i < at.length; i++) {
      const t = at[i] as number;
      const sim = takenAt(front, i, 0);
      // Where the front takes a tile, the black is there on that tick.
      if (Number.isFinite(sim)) expect(t).toBe(sim);
      else if (front.taken[i] === NEVER && front.out[i] === 1) {
        // Out on the landing where nothing walks: crept into, after the sighting.
        if (Number.isFinite(t)) {
          crept++;
          expect(t).toBeGreaterThan(SIGHTING);
        }
      } else {
        // The strip and the yard round the city stay open.
        expect(Number.isFinite(t)).toBe(false);
        open++;
      }
    }
    expect(crept).toBeGreaterThan(0);
    expect(open).toBeGreaterThan(0);
  });
});
