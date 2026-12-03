// A swarm at rest as one heap (the art brief on #491): every body overlaps a
// neighbour by a third or more, no three feet on a line, five or more backs
// along the top, and the same ids always give the same heap.
import { describe, expect, it } from "vitest";
import type { Mite } from "./beasts.ts";
import {
  BODY_BOX,
  faceHeap,
  type HeapPlace,
  type HeapRow,
  heapPlaces,
  nearestLine,
  OFF_LINE,
  offLine,
  overlap,
} from "./heap.ts";
import { heapUp } from "./landing.ts";

/** A tile in body lengths, as the 15-chatter landing has them: 31 px tiles, 31.5 px bodies. */
const TILE = 31 / 31.5;

/**
 * The rows of a swarm of ten as the sim rests every one on the 15-chatter landing: five on the
 * three tiles behind the hound (two of them doubled), two beside it, three in front.
 */
const live = (first: number): HeapRow[] => [
  { ids: [0, 1, 2, 3, 4].map((k) => first + k), x: 0.2 * TILE },
  { ids: [5, 6].map((k) => first + k), x: 0 },
  { ids: [7, 8, 9].map((k) => first + k), x: 0 },
];

/** Rows of these sizes, each about its own middle. */
const shaped = (first: number, counts: readonly number[]): HeapRow[] => {
  let k = first;
  return counts.map((n) => ({ ids: Array.from({ length: n }, () => k++), x: 0 }));
};

/** Row shapes a swarm of another size or a lookdev scene's swarm may come in. */
const SHAPES = [[2], [2, 1], [3, 2], [3, 1, 3], [4, 2, 3], [4, 3, 4], [5, 3, 5], [3, 3, 3, 3]];

/** Every run of ids the 15-chatter landing's swarms start at, and many more. */
const FIRSTS = Array.from({ length: 400 }, (_, k) => 41 + k * 11);

const leastOverlap = (places: readonly HeapPlace[]): number =>
  Math.min(
    ...places.map((p, i) =>
      Math.max(...places.filter((_, j) => j !== i).map((q) => overlap(p, q))),
    ),
  );

describe("a swarm's heap at rest", () => {
  it("overlaps every body with another by a third or more", () => {
    for (const first of FIRSTS) {
      expect(leastOverlap(heapPlaces(live(first))), `from ${first}`).toBeGreaterThanOrEqual(1 / 3);
      for (const shape of SHAPES)
        expect(leastOverlap(heapPlaces(shaped(first, shape))), `${shape}`).toBeGreaterThanOrEqual(
          1 / 3,
        );
    }
  });

  it("has no run of three neighbours with their feet on one line", () => {
    // 1.3 px or more off a line at the landing's 32 px body; other shapes, which no swarm on that
    // landing has, half a pixel or more.
    for (const first of FIRSTS) {
      expect(nearestLine(heapPlaces(live(first))), `from ${first}`).toBeGreaterThanOrEqual(0.04);
      for (const shape of SHAPES)
        expect(nearestLine(heapPlaces(shaped(first, shape))), `${shape}`).toBeGreaterThanOrEqual(
          0.015,
        );
    }
  });

  it("counts a ruled row as on a line", () => {
    const row = [0, 0.46, 0.92].map((x) => ({ x, y: 0, tier: 0 }));
    expect(nearestLine(row)).toBe(0);
    expect(offLine([...row.slice(0, 2), { x: 0.92, y: 0.2, tier: 0 }], 0, 1, 2)).toBeGreaterThan(
      OFF_LINE,
    );
  });

  it("is about three body lengths across and a third to a half as deep, with five backs along its top", () => {
    for (const first of FIRSTS) {
      const places = heapPlaces(live(first));
      const xs = places.map((p) => p.x);
      const ys = places.map((p) => p.y);
      const wide = Math.max(...xs) - Math.min(...xs) + BODY_BOX[0];
      const deep = Math.max(...ys) - Math.min(...ys) + BODY_BOX[1];
      expect(wide).toBeGreaterThan(2.5);
      expect(wide).toBeLessThan(3.3);
      expect(deep / wide).toBeGreaterThan(0.3);
      expect(deep / wide).toBeLessThan(0.6);
      expect(places.filter((p) => p.tier === 0).length).toBeGreaterThanOrEqual(5);
    }
  });

  it("never sets two overlapping neighbours of one build facing the same way", () => {
    let clashes = 0;
    let pairs = 0;
    for (const first of FIRSTS) {
      const places = heapPlaces(live(first));
      const ids = places.map((_, k) => first + k);
      const builds = ids.map((id) => id % 3);
      const faces = faceHeap(places, builds, ids);
      for (let i = 0; i < places.length; i++)
        for (let j = i + 1; j < places.length; j++) {
          if (overlap(places[i] as HeapPlace, places[j] as HeapPlace) < 1 / 3) continue;
          pairs++;
          if (builds[i] === builds[j] && faces[i] === faces[j]) clashes++;
        }
    }
    expect(pairs).toBeGreaterThan(0);
    expect(clashes).toBe(0);
  });

  it("lays out the same ids the same way, and other ids another way", () => {
    const swarm = (first: number): HeapPlace[] => heapPlaces(live(first));
    expect(swarm(56)).toEqual(swarm(56));
    // The arrangement differs, not only its place.
    const a = swarm(56).map((p) => p.y - (swarm(56)[0] as HeapPlace).y);
    const b = swarm(67).map((p) => p.y - (swarm(67)[0] as HeapPlace).y);
    expect(a).not.toEqual(b);
  });
});

describe("a swarm laid in its heap on the landing", () => {
  const T = 31;
  const SIZE = 31.5;
  /** Ten fodder as the sim rests them, on the eight tiles round their hound, two doubled. */
  const resting = (first: number, wake: number): Mite[] => {
    const tiles = [
      [0, -1],
      [1, -1],
      [1, 0],
      [1, 1],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [-1, -1],
      [0, -1],
      [1, -1],
    ] as const;
    return tiles.map(([tx, ty], k) => ({
      x: 500 + tx * T,
      y: 300 + ty * T,
      face: 1,
      phase: 0,
      stretch: 1,
      flash: false,
      seed: first + k,
      build: (first + k) % 3,
      wake,
    }));
  };
  const sentinel = { x: 500, y: 300, face: 1 };
  const VIEW = { ox: 0, oy: 0, T };

  it("overlaps every body at rest with another by a third or more, none moved past a tile", () => {
    for (const first of FIRSTS) {
      const sim = resting(first, 0);
      const drawn = resting(first, 0);
      heapUp(drawn, SIZE, VIEW, sentinel);
      const places = drawn.map((m) => ({ x: m.x / SIZE, y: m.y / SIZE, tier: 0 }));
      for (const [i, p] of places.entries()) {
        const best = Math.max(...places.filter((_, j) => j !== i).map((q) => overlap(p, q)));
        expect(best, `from ${first}, body ${i}`).toBeGreaterThanOrEqual(1 / 3);
        const s = sim[i] as Mite;
        const m = drawn[i] as Mite;
        expect(Math.hypot(m.x - s.x, m.y - s.y)).toBeLessThanOrEqual(T + 1e-9);
      }
    }
  });

  it("draws the front of the heap again over its sentinel's feet, and holds still", () => {
    const a = resting(56, 0);
    const { front, stands, rest } = heapUp(a, SIZE, VIEW, sentinel);
    expect(stands).toBe(true);
    expect(rest).toBe(1);
    expect(front.length).toBeGreaterThan(0);
    for (const m of front) expect(m.y).toBeGreaterThan(sentinel.y);
    const b = resting(56, 0);
    heapUp(b, SIZE, VIEW, sentinel);
    expect(b).toEqual(a);
  });

  it("leaves an alert swarm where the sim has it, and a waking one part way", () => {
    const alert = resting(56, 1);
    expect(heapUp(alert, SIZE, VIEW, sentinel)).toEqual({ front: [], stands: false, rest: 0 });
    expect(alert).toEqual(resting(56, 1));
    const rest = resting(56, 0);
    heapUp(rest, SIZE, VIEW, sentinel);
    const waking = resting(56, 0.5);
    heapUp(waking, SIZE, VIEW, sentinel);
    const sim = resting(56, 0.5);
    for (const [i, m] of waking.entries()) {
      const s = sim[i] as Mite;
      const h = rest[i] as Mite;
      if (Math.hypot(h.x - s.x, h.y - s.y) < 1) continue;
      expect(Math.hypot(m.x - s.x, m.y - s.y)).toBeGreaterThan(0);
      expect(Math.hypot(m.x - h.x, m.y - h.y)).toBeGreaterThan(0);
    }
  });

  /** The swarm from `first` with these wakes, laid in its heap. */
  const laid = (
    first: number,
    wakes: readonly number[],
    at: { x: number; y: number } = sentinel,
    view = VIEW,
  ): Mite[] => {
    const mites = resting(first, 0).map((m, k) => ({ ...m, wake: wakes[k] ?? 0 }));
    heapUp(mites, SIZE, view, at);
    return mites;
  };

  it("keeps the bodies still at rest where they lie as the others wake one at a time, and settle again", () => {
    let most = 0;
    let turned = 0;
    for (const first of FIRSTS) {
      // The swarm lies at rest, then its bodies go alert one after another in an order its ids
      // give, each through the last step of its ease; then they settle in the same order.
      const wakes = Array.from({ length: 10 }, () => 0);
      laid(first, wakes);
      const by = Array.from({ length: 10 }, (_, k) => k).sort(
        (a, b) => ((first * 7 + a * 13) % 10) - ((first * 7 + b * 13) % 10),
      );
      const step = (k: number, from: number, to: number): void => {
        wakes[k] = from;
        const before = laid(first, wakes);
        wakes[k] = to;
        const after = laid(first, wakes);
        for (const [i, m] of after.entries()) {
          if (i === k || (wakes[i] as number) !== 0) continue;
          const b = before[i] as Mite;
          most = Math.max(most, Math.hypot(m.x - b.x, m.y - b.y));
          if (m.face !== b.face) turned++;
        }
      };
      for (const k of by) step(k, 0.999, 1);
      for (const k of by) step(k, 0.001, 0);
    }
    expect(most).toBe(0);
    expect(turned).toBe(0);
  });

  it("holds a waking heap where it lay when its sentinel walks off, with no snap back", () => {
    for (const first of FIRSTS.slice(0, 40)) {
      laid(first, []);
      const half = Array.from({ length: 10 }, () => 0.5);
      const held = laid(first, half);
      for (const off of [0.5, 1, 1.4, 1.6, 3]) {
        const walked = laid(first, half, { x: sentinel.x + off * T, y: sentinel.y });
        expect(walked).toEqual(held);
      }
    }
  });

  it("moves a heap with the view, as one", () => {
    const at = laid(56, []);
    const view = { ox: 40, oy: -25, T };
    const mites = resting(56, 0).map((m) => ({ ...m, x: m.x + 40, y: m.y - 25 }));
    heapUp(mites, SIZE, view, { x: sentinel.x + 40, y: sentinel.y - 25 });
    for (const [i, m] of mites.entries()) {
      expect(m.x).toBeCloseTo((at[i] as Mite).x + 40, 9);
      expect(m.y).toBeCloseTo((at[i] as Mite).y - 25, 9);
    }
  });
});
