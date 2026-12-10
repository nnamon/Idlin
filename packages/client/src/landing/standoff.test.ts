import { describe, expect, it } from "vitest";
import type { Box } from "./plates.ts";
import { FIGURE, type Fighter, MOST, standOff } from "./standoff.ts";

const figureAt = (x: number, y: number): Box => [
  x + FIGURE[0],
  y + FIGURE[1],
  x + FIGURE[2],
  y + FIGURE[3],
];
const overlap = (a: Box, b: Box): number => {
  const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
  const h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  return w > 0 && h > 0 ? w * h : 0;
};
/** A hound facing east with its feet at (x, y), about as the landing draws one at 40 px. */
const hound = (x: number, y: number): Box => [x - 21, y - 44, x + 31, y + 5];
const fighter = (id: number, x: number, y: number, more: Partial<Fighter> = {}): Fighter => ({
  id,
  x,
  y,
  held: null,
  from: null,
  ...more,
});
const end = (f: Fighter, d: readonly [number, number] | undefined): Box =>
  figureAt(f.x + (d?.[0] ?? 0), f.y + (d?.[1] ?? 0));

describe("standOff", () => {
  it("leaves a citizen with nothing in its way where it is", () => {
    const f = fighter(1, 500, 500);
    expect(standOff([f], [hound(700, 500)]).get(1)).toEqual([0, 0]);
  });

  it("moves a striker drawn inside a hound to clear of it, on its own side", () => {
    // The sim has the citizen a tile east of the hound, 20 px at this zoom: inside its body.
    const body = hound(500, 500);
    const f = fighter(1, 520, 500, { from: [505, 505] });
    const d = standOff([f], [body]).get(1);
    expect(overlap(end(f, d), body)).toBe(0);
    expect(d?.[0]).toBeGreaterThan(0);
    expect(Math.hypot(d?.[0] ?? 0, d?.[1] ?? 0)).toBeLessThanOrEqual(MOST);
  });

  it("gives three citizens on one spot round one target three spots of their own", () => {
    const body = hound(500, 500);
    const fs = [1, 2, 3].map((id) => fighter(id, 520, 500, { from: [505, 505] }));
    const offs = standOff(fs, [body]);
    const boxes = fs.map((f) => end(f, offs.get(f.id)));
    for (const b of boxes) expect(overlap(b, body)).toBe(0);
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++)
        expect(overlap(boxes[i] as Box, boxes[j] as Box)).toBe(0);
  });

  it("keeps a held spot from one tick to the next while it is clear", () => {
    const body = hound(500, 500);
    const fs = [1, 2].map((id) => fighter(id, 520, 500, { from: [505, 505] }));
    const first = standOff(fs, [body]);
    // Next tick citizen 2 strikes from where the first layout put citizen 1, and the other way
    // round; each keeps the spot it held.
    const again = standOff(
      fs.map((f) => ({ ...f, held: first.get(f.id) ?? null })),
      [body],
    );
    for (const f of fs) {
      const a = first.get(f.id) as [number, number];
      const b = again.get(f.id) as [number, number];
      expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThanOrEqual(2);
    }
  });

  it("moves nobody further than MOST, taking the spot that overlaps least when none is clear", () => {
    // A heap of hounds all round, wider than MOST.
    const heap: Box[] = [];
    for (let dx = -120; dx <= 120; dx += 30)
      for (let dy = -120; dy <= 120; dy += 30) heap.push(hound(500 + dx, 500 + dy));
    const f = fighter(1, 500, 500);
    const d = standOff([f], heap).get(1) as [number, number];
    expect(Math.hypot(d[0], d[1])).toBeLessThanOrEqual(MOST + 1e-9);
  });

  it("gives the same layout whatever order the citizens come in", () => {
    const body = hound(500, 500);
    const fs = [3, 1, 2].map((id) => fighter(id, 520, 500, { from: [505, 505] }));
    const a = standOff(fs, [body]);
    const b = standOff([...fs].reverse(), [body]);
    for (const f of fs) expect(a.get(f.id)).toEqual(b.get(f.id));
  });
});
