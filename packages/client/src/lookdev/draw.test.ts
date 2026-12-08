import { describe, expect, it } from "vitest";
import { Draw, FORM, HEAVY } from "./draw.ts";
import type { Surface } from "./surface.ts";

function recordPen() {
  const fills: number[][] = [];
  const ribbons: number[][] = [];
  const d = new Draw({
    anchor() {},
    poly(points: number[], count: number) {
      fills.push(points.slice(0, count * 2));
    },
    strip(points: number[], count: number) {
      ribbons.push(Array.from(points.slice(0, count * 4)));
    },
  } as unknown as Surface);
  return { d, fills, ribbons };
}

describe("the registered pen", () => {
  it("lays the wash on the same transformed curve as the fill and ends the contour at its start", () => {
    const { d, fills, ribbons } = recordPen();
    d.move(20, 30).scale(2, 3);
    const points = [0, 0, 18, 0, 18, 16, 0, 16];
    d.registered(() => d.body(points, { wash: 0x876543, weight: HEAVY }));
    expect(fills[0]).toEqual(fills[1]);
    const ribbon = ribbons[0] as number[];
    const contour = fills[0] as number[];
    expect(ribbons).toHaveLength(1);
    expect(ribbon).toHaveLength(contour.length * 2 + 4);
    expect(ribbon.slice(-4)).toEqual(ribbon.slice(0, 4));
    for (let i = 0; i < contour.length; i += 2) {
      expect(((ribbon[2 * i] as number) + (ribbon[2 * i + 2] as number)) / 2).toBeCloseTo(
        contour[i] as number,
      );
      expect(((ribbon[2 * i + 1] as number) + (ribbon[2 * i + 3] as number)) / 2).toBeCloseTo(
        contour[i + 1] as number,
      );
    }
    d.wash(points, 0x876543, 1, true);
    expect(fills[2]?.[0]).toBeCloseTo((contour[0] as number) + d.offset);
  });

  it("keeps a seam at full width up to its joint and a frame rule on its points", () => {
    const { d, ribbons } = recordPen();
    d.registered(() => d.line(5, 8, 40, 8, FORM));
    d.rule(5, 8, 40, 8, FORM);
    const seam = [5, 8.75, 5, 7.25, 40, 8.75, 40, 7.25];
    expect(ribbons).toEqual([seam, seam]);
  });

  it("tapers only the end of a long open organic curve", () => {
    const { d, ribbons } = recordPen();
    d.registered(() => {
      d.curve([0, 0, 10, 0, 20, 0], HEAVY, 1, false, 1, true);
      d.curve([0, 0, 20, 0, 40, 0], HEAVY, 1, false, 1, true);
    });
    expect(ribbons[0]?.slice(-4)).toEqual([20, 2.5, 20, -2.5]);
    const long = ribbons[1] as number[];
    for (let i = 0; (long[i] as number) < 34; i += 4) expect(long[i + 1]).toBe(2.5);
    expect(long.at(-3)).toBeCloseTo(0.4);
  });
});
