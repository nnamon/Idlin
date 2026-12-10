import { describe, expect, it } from "vitest";
import type { Box } from "./plates.ts";
import { DRAWN_WIDE, FAR, FIGURE, type Fighter, standOff } from "./standoff.ts";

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
    // The hound's edge is 11 px east of the citizen's place, so the nearest clear spot is close.
    expect(Math.hypot(d?.[0] ?? 0, d?.[1] ?? 0)).toBeLessThanOrEqual(24);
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

  it("goes out to the rim of a heap past 64 px, and no further than FAR", () => {
    // Hounds packed 30 px apart over 240 px each way: the nearest clear ground is past the 64 px
    // the stand-off stopped at before (#913).
    const heap: Box[] = [];
    for (let dx = -120; dx <= 120; dx += 30)
      for (let dy = -120; dy <= 120; dy += 30) heap.push(hound(500 + dx, 500 + dy));
    const f = fighter(1, 500, 500);
    const d = standOff([f], heap).get(1) as [number, number];
    expect(Math.hypot(d[0], d[1])).toBeGreaterThan(64);
    expect(Math.hypot(d[0], d[1])).toBeLessThanOrEqual(FAR + 1e-9);
    for (const b of heap) expect(overlap(end(f, d), b)).toBe(0);
  });

  it("takes the spot that overlaps least when nothing within FAR is clear", () => {
    const heap: Box[] = [];
    for (let dx = -300; dx <= 300; dx += 30)
      for (let dy = -300; dy <= 300; dy += 30) heap.push(hound(500 + dx, 500 + dy));
    const f = fighter(1, 500, 500);
    const d = standOff([f], heap).get(1) as [number, number];
    expect(Math.hypot(d[0], d[1])).toBeLessThanOrEqual(FAR + 1e-9);
  });

  it("keeps fighters off citizens who aren't being placed", () => {
    // A walker drawn on the spot the striker would take first, east of the hound.
    const body = hound(500, 500);
    const f = fighter(1, 520, 500, { from: [505, 505] });
    const first = standOff([f], [body]).get(1) as [number, number];
    const walker = end(f, first);
    const d = standOff([f], [body], [walker]).get(1);
    expect(overlap(end(f, d), walker)).toBe(0);
    expect(overlap(end(f, d), body)).toBe(0);
  });

  it("gives eight citizens on one spot in a heap spots that don't share", () => {
    // A tight knot of four hounds and eight citizens drawn in its middle, the densest kind of
    // fight a crowd-15 landing has.
    const heap = [hound(500, 500), hound(530, 505), hound(510, 520), hound(540, 485)];
    const fs = [1, 2, 3, 4, 5, 6, 7, 8].map((id) => fighter(id, 515, 505, { from: [515, 500] }));
    const offs = standOff(fs, heap);
    const boxes = fs.map((f) => end(f, offs.get(f.id)));
    for (const b of boxes) for (const h of heap) expect(overlap(b, h)).toBe(0);
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++)
        expect(overlap(boxes[i] as Box, boxes[j] as Box)).toBe(0);
  });

  it("walks two citizens on one tile side by side, not one behind the other", () => {
    // Two walkers into a fight 9 px apart on one tile, as the landing drew them in file.
    const a = fighter(1, 500, 500, { walking: true });
    const b = fighter(2, 509, 500, { walking: true });
    const offs = standOff([a, b], []);
    expect(overlap(end(a, offs.get(1)), end(b, offs.get(2)))).toBe(0);
  });

  it("lets a walker go back to its path once that is clear, holding nothing", () => {
    const f = fighter(1, 520, 500, { held: [30, -4], walking: true });
    expect(standOff([f], []).get(1)).toEqual([0, 0]);
  });

  it("keeps a walker past a body no further off its path than where it drifted to", () => {
    // Its path runs through a hound; last tick it was drawn 80 px north of it, past the hound's
    // back, where a spot nearer its path is clear.
    const body = hound(500, 500);
    const f = fighter(1, 505, 500, { held: [0, -80], walking: true });
    const d = standOff([f], [body]).get(1) as [number, number];
    expect(overlap(end(f, d), body)).toBe(0);
    expect(Math.hypot(d[0], d[1])).toBeLessThan(80);
  });

  it("brings a striker holding a clear spot out of reach back beside what it strikes", () => {
    // Its spot from an earlier fight is clear but 70 px off the hound it now strikes.
    const body = hound(500, 500);
    const f = fighter(1, 520, 500, { held: [-90, 0], from: [505, 505], target: body });
    const d = standOff([f], [body]).get(1) as [number, number];
    const fig = end(f, d);
    expect(overlap(fig, body)).toBe(0);
    const gx = Math.max(0, body[0] - fig[2], fig[0] - body[2]);
    const gy = Math.max(0, body[1] - fig[3], fig[1] - body[3]);
    expect(Math.hypot(gx, gy)).toBeLessThanOrEqual(12);
  });

  it("places those holding spots before walkers, so walkers go round them", () => {
    const stand = fighter(2, 500, 500, { held: [6, 0] });
    const walker = fighter(1, 506, 500, { walking: true });
    const offs = standOff([walker, stand], []);
    expect(offs.get(2)).toEqual([6, 0]);
    expect(overlap(end(walker, offs.get(1)), end(stand, offs.get(2)))).toBe(0);
  });

  it("holds a clear spot after the fight, though its own place is clear again", () => {
    // The hound has gone: the citizen's place is clear, and the spot it stood off to stays.
    const f = fighter(1, 520, 500, { held: [30, -4] });
    expect(standOff([f], []).get(1)).toEqual([30, -4]);
  });

  it("finds a spot after a zoom has made the held offset longer than FAR", () => {
    // The held offset came out at 230 px after a zoom-in, and the spot it points at is covered.
    const heap: Box[] = [];
    for (let dx = -60; dx <= 260; dx += 30) heap.push(hound(500 + dx, 500));
    const f = fighter(1, 500, 500, { held: [230, 0] });
    const d = standOff([f], heap).get(1) as [number, number];
    expect(Math.hypot(d[0], d[1])).toBeGreaterThan(0);
    expect(Math.hypot(d[0], d[1])).toBeLessThanOrEqual(FAR + 1e-9);
    for (const b of heap) expect(overlap(end(f, d), b)).toBe(0);
  });

  it("stands two citizens on one spot two thirds of a drawn figure apart", () => {
    const fs = [fighter(1, 500, 500), fighter(2, 500, 500)];
    const offs = standOff(fs, []);
    const [ax, ay] = offs.get(1) as [number, number];
    const [bx, by] = offs.get(2) as [number, number];
    // Side by side their centres are 27 px apart; one directly behind the other clears its head.
    const side = Math.abs(ax - bx) >= Math.ceil((2 * DRAWN_WIDE) / 3) - 1e-9;
    const behind = Math.abs(ay - by) >= FIGURE[3] - FIGURE[1] - 1e-9;
    expect(side || behind).toBe(true);
  });

  it("keeps a walker's feet off a body's back as it steps round it", () => {
    // A brute walking beside the citizen's path covers it; the nearest way clear is up.
    const brute: Box = [470, 490, 560, 540];
    const f = fighter(1, 500, 500, { walking: true });
    const d = standOff([f], [brute]).get(1) as [number, number];
    const fig = end(f, d);
    expect(overlap(fig, brute)).toBe(0);
    // Its feet are 10 px up from the brute's back as drawn (a ninth of the box's height above the
    // box) or more, or it is off to one side.
    const back = brute[1] - (brute[3] - brute[1]) / 9;
    expect(overlap(fig, [brute[0], back - 10, brute[2], brute[3]])).toBe(0);
  });

  it("keeps a walker on the side of a body it stepped to, not crossing over it", () => {
    // From its path, the way up past the brute is a little shorter than the way left; the walker
    // already stands 40 px to the left, so it stays there.
    const brute: Box = [470, 480, 560, 540];
    const f = fighter(1, 500, 500, { walking: true, held: [-40, 0] });
    const fig = end(f, standOff([f], [brute]).get(1));
    expect(overlap(fig, brute)).toBe(0);
    expect(fig[2]).toBeLessThanOrEqual(brute[0]);
  });

  it("wades a striker into a heap of mites to stay within reach of the one it strikes", () => {
    // Mites 21 px wide every 25 px, with no clear spot within reach of the one at (500, 500);
    // the striker holds a clear spot 90 px out to the east, where its blow would hit the ground.
    const mite = (x: number, y: number): Box => [x - 10, y - 23, x + 11, y];
    const heap: Box[] = [];
    for (let x = 400; x <= 560; x += 25) for (let y = 450; y <= 575; y += 25) heap.push(mite(x, y));
    const target = mite(500, 500);
    const f = fighter(1, 500, 500, { held: [90, 0], from: [500, 500], target });
    const d = standOff([f], heap).get(1) as [number, number];
    const fig = end(f, d);
    const gx = Math.max(0, target[0] - fig[2], fig[0] - target[2]);
    const gy = Math.max(0, target[1] - fig[3], fig[1] - target[3]);
    expect(Math.hypot(gx, gy)).toBeLessThanOrEqual(12);
    // At most a quarter of its figure lies under mites drawn in front of it.
    const area = (fig[2] - fig[0]) * (fig[3] - fig[1]);
    const front = heap.filter((b) => b[3] > fig[3]).reduce((s, b) => s + overlap(fig, b), 0);
    expect(front).toBeLessThanOrEqual(area / 4);
  });

  it("lays one who falls on a body clear of it, and leaves one who falls clear where it is", () => {
    const lying: Box = [-22, -16, 22, 2];
    const at = (f: Fighter, d: readonly [number, number] | undefined): Box => {
      const [x, y] = [f.x + (d?.[0] ?? 0), f.y + (d?.[1] ?? 0)];
      return [x + lying[0], y + lying[1], x + lying[2], y + lying[3]];
    };
    // It stood off 30 px east of the hound, wading in, and fell there: its body reaches into it.
    const body = hound(500, 500);
    const onIt = fighter(1, 520, 500, { held: [30, 0], box: lying });
    const d = standOff([onIt], [body]).get(1);
    expect(overlap(at(onIt, d), body)).toBe(0);
    // Out on open ground it lies where it fell.
    const clear = fighter(2, 700, 500, { held: [10, 4], box: lying });
    expect(standOff([clear], [body]).get(2)).toEqual([10, 4]);
  });

  it("gives the same layout whatever order the citizens come in", () => {
    const body = hound(500, 500);
    const fs = [3, 1, 2].map((id) => fighter(id, 520, 500, { from: [505, 505] }));
    const a = standOff(fs, [body]);
    const b = standOff([...fs].reverse(), [body]);
    for (const f of fs) expect(a.get(f.id)).toEqual(b.get(f.id));
  });
});
