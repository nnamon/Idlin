import { describe, expect, it } from "vitest";
import { brightness } from "./bright.ts";
import type { Image } from "./sheet.ts";

/** A 100 by 100 grey frame with the given squares painted at a grey level. */
function frame(squares: [number, number, number, number][]): Image {
  const w = 100;
  const data = new Uint8Array(w * w * 4).fill(60);
  for (const [x0, y0, s, v] of squares)
    for (let y = y0; y < y0 + s; y++)
      for (let x = x0; x < x0 + s; x++) data.fill(v, (y * w + x) * 4, (y * w + x) * 4 + 3);
  return { width: w, height: w, data };
}

describe("the brightest pixels", () => {
  it("counts the brightest pixels inside the blow boxes and finds the brightest outside them", () => {
    // 5 white pixels in a blow box, a plate of pale pixels outside it.
    const image = frame([
      [10, 10, 2, 255],
      [11, 12, 1, 250],
      [60, 60, 8, 230],
    ]);
    const b = brightness(image, [[5, 5, 20, 20]]);
    expect(b.top).toBe(5);
    expect(b.topInside).toBe(5);
    expect(b.maxInside).toBe(255);
    expect(b.maxOutside).toBe(230);
    expect(b.maxOutsideAt).toEqual([60, 60]);
  });

  it("says so when something outside the boxes is the brightest thing in the frame", () => {
    const image = frame([
      [10, 10, 1, 200],
      [60, 60, 3, 255],
    ]);
    const b = brightness(image, [[5, 5, 20, 20]]);
    expect(b.topInside).toBe(0);
    expect(b.maxOutside).toBeGreaterThan(b.maxInside);
  });
});
