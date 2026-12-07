// How a name tag moves (docs/art.md, section 11; #652): lifted off a figure that comes over it, it
// holds its new spot for three seconds unless covered again, and a slide is never more than 24 px a
// tick, however often the tags are stepped.
import { describe, expect, it } from "vitest";
import { type PlacedTag, TagLayout, type TagWant, tagBox, tagSeen } from "./stage.ts";

/** A figure 120 px tall standing with its feet at x, y: its box from the top of its hat down. */
const figure = (x: number, feet: number): [number, number, number, number] => [
  x - 38,
  feet - 120,
  x + 38,
  feet,
];

const owner: TagWant = {
  key: 1,
  x: 640,
  y: 400,
  name: "tinytoaster",
  rgb: 0x803020,
  feet: [640, 520, 120],
};

/** Where a tag is against its owner's hat. */
const offset = (tag: PlacedTag): [number, number] => [tag.cx - tag.x, tag.base - tag.y];

describe("a lifted tag", () => {
  it("holds its new spot for three seconds after a figure walks over it, unless covered again", () => {
    // The owner stands still, with something either side of its head. Another figure walks right
    // along the row behind at 300 px a second, over the owner's tag, and on out of the way.
    const layout = new TagLayout();
    const sides = [680, 405, 800, 470, 480, 405, 600, 470];
    const at = (t: number) => {
      const walker = figure(320 + 300 * t, 395);
      const box = figure(640, 520);
      const step = layout.step(
        t,
        [owner],
        [...box, ...sides, ...walker],
        true,
        [],
        [],
        true,
        false,
        [640, 400, 320 + 300 * t, 275],
        [1, ...box, 2, ...walker],
      );
      return { tag: step[0] as PlacedTag, walker };
    };
    let lifted = -1;
    let last: [number, number] | null = null;
    const moves: { t: number; covered: boolean }[] = [];
    for (let n = 0; n <= 60 * 7; n++) {
      const t = n / 60;
      const { tag, walker } = at(t);
      expect(tagSeen(tag), `the tag is shown at ${t.toFixed(2)} s`).toBeGreaterThan(0);
      const now = offset(tag);
      if (last && Math.hypot(now[0] - last[0], now[1] - last[1]) > 0.01) {
        // Was the spot it left under the walker?
        const [x0, y0, x1, y1] = tagBox(tag.x + last[0], tag.y + last[1], tag.w, tag.size);
        const covered = x0 < walker[2] && x1 > walker[0] && y0 < walker[3] && y1 > walker[1];
        if (lifted < 0 && covered) lifted = t;
        else moves.push({ t, covered });
      }
      last = now;
    }
    expect(lifted, "the walker comes over the tag and it is lifted").toBeGreaterThan(0);
    const early = moves.filter((m) => m.t - lifted < 3 && !m.covered);
    expect(early, "moves inside three seconds of the lift, not covered").toEqual([]);
  });

  it("slides no more than 24 px a tick at 240 frames a second", () => {
    // Something sits over the owner's head for half a second, so its tag starts high over it; then
    // it goes and the tag slides home. Stepped at 240 frames a second, as a fast screen draws.
    const layout = new TagLayout();
    const offsets: [number, number][] = [];
    for (let n = 0; n <= 240 * 3; n++) {
      const t = n / 240;
      const taken = [...figure(640, 520)];
      if (t < 0.5) taken.push(560, 330, 720, 470);
      const tag = layout.step(t, [owner], taken, true)[0] as PlacedTag;
      offsets.push(offset(tag));
    }
    const first = offsets[0] as [number, number];
    const end = offsets[offsets.length - 1] as [number, number];
    expect(Math.hypot(first[0], first[1] + 6), "it starts off its own spot").toBeGreaterThan(60);
    expect(Math.hypot(end[0], end[1] + 6), "it ends over its owner's hat").toBeLessThan(0.5);
    let most = 0;
    for (let n = 24; n < offsets.length; n++) {
      const a = offsets[n - 24] as [number, number];
      const b = offsets[n] as [number, number];
      most = Math.max(most, Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    expect(most, "the most it moves in a tenth of a second").toBeLessThanOrEqual(24);
  });
});
