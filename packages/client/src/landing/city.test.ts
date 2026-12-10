import { CITIES, cityOf } from "@idlin/sim";
import { describe, expect, it } from "vitest";
import {
  CITY_PARTS,
  cityDust,
  cityKeeps,
  cityParts,
  citySky,
  DECK_Z,
  deckAt,
  dustStage,
  HOUSES_TOP,
  housesOf,
  legsOf,
  OPEN_ROW,
  PAD,
  rampAt,
  rampOf,
  roomsOf,
  rowOf,
  solidsOf,
  TALL_TOP,
  wallsOf,
} from "./city.ts";
import { DEPTH, SHEAR } from "./project.ts";

const SIZES = [1, 2] as const;
type P3 = readonly [number, number, number];
const screen = ([x, y, z]: P3): [number, number] => [x - SHEAR * y, DEPTH * y - z];

/** Whether a point is inside a polygon given as a flat list, by the even-odd rule. */
function inside(poly: readonly number[], x: number, y: number): boolean {
  let odd = false;
  const n = poly.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i * 2] as number;
    const yi = poly[i * 2 + 1] as number;
    const xj = poly[j * 2] as number;
    const yj = poly[j * 2 + 1] as number;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) odd = !odd;
  }
  return odd;
}

describe("the parked city", () => {
  it("stands everything on its deck inside the solids the sim's lee was cut for", () => {
    for (const size of SIZES) {
      const spec = CITIES[size];
      const [W, H] = spec.hull;
      for (const s of solidsOf(size)) {
        const what = `city ${size} ${s.name} at ${s.x0.toFixed(2)}`;
        expect(s.x0, what).toBeGreaterThanOrEqual(0);
        expect(s.x1, what).toBeLessThanOrEqual(W);
        expect(s.y0, what).toBeGreaterThanOrEqual(0);
        if (s.name === "tower" || s.name === "stack") {
          // A tall thing stands in one of the sim's tall columns, three rows deep, to 14.
          const col = spec.tall.find(([a, w]) => s.x0 >= a && s.x1 <= a + w);
          expect(col, what).toBeDefined();
          expect(s.y1, what).toBeLessThanOrEqual(3);
          expect(s.z1, what).toBeLessThanOrEqual(TALL_TOP);
        } else {
          // Houses, the engine house and the crane: the far half, to 7.5.
          expect(s.y1, what).toBeLessThanOrEqual(H >> 1);
          expect(s.z1, what).toBeLessThanOrEqual(HOUSES_TOP + 1e-9);
        }
      }
      // The houses stand north of the open deck, stacked two and three high.
      const houses = housesOf(size);
      expect(houses.length).toBeGreaterThan(15);
      for (const h of houses) expect(h.y1).toBeLessThanOrEqual(OPEN_ROW);
      expect(houses.some((h) => h.storeys.length === 3)).toBe(true);
      expect(new Set(houses.map((h) => h.roof)).size).toBe(3);
    }
  });

  it("walks on the sim's legs, knees over the deck, feet on the ground the sim gives them", () => {
    for (const size of SIZES) {
      const [W, H] = CITIES[size].hull;
      const [FW, FH] = CITIES[size].feet;
      const ox = (FW - W) / 2;
      const oy = (FH - H) / 2;
      const legs = legsOf(size);
      expect(legs).toHaveLength(cityOf(size).legs);
      expect(legs.filter((l) => l.near)).toHaveLength(legs.length / 2);
      for (const l of legs) {
        const what = `city ${size} leg at ${l.foot[0]}, ${l.foot[1]}`;
        expect(l.knee[2], what).toBeGreaterThan(DECK_Z);
        expect(l.foot[0] - PAD, what).toBeGreaterThanOrEqual(-ox);
        expect(l.foot[0] + PAD, what).toBeLessThanOrEqual(W + ox);
        expect(l.foot[1] - PAD, what).toBeGreaterThanOrEqual(-oy);
        expect(l.foot[1] + PAD, what).toBeLessThanOrEqual(H + oy);
        // Planted off the hull's footprint, so the ground under the deck stays open.
        expect(l.foot[1] > H + PAD || l.foot[1] < -PAD, what).toBe(true);
      }
      // A middle leg runs up a wall between two rooms.
      for (const l of legs.filter((q) => q.middle))
        expect(wallsOf(size), `city ${size}`).toContain(l.hip[0]);
      // None stands in a south ramp's run.
      const xs = rampOf(size, "south").map((q) => q[0]);
      const [r0, r1] = [Math.min(...xs) - 0.3, Math.max(...xs) + 0.3];
      for (const l of legs.filter((q) => q.near))
        for (const x of [l.hip[0], l.knee[0], l.foot[0]])
          expect(x < r0 || x > r1, `city ${size} leg at ${x}`).toBe(true);
    }
  });

  it("cuts the near face into rooms four tiles wide or more, walls a tile thick, each seen into", () => {
    for (const size of SIZES) {
      const [W, H] = CITIES[size].hull;
      const rooms = roomsOf(size);
      expect(rooms.length).toBeGreaterThanOrEqual(5);
      expect((rooms[0] as (typeof rooms)[number]).x0).toBeGreaterThanOrEqual(1);
      expect((rooms[rooms.length - 1] as (typeof rooms)[number]).x1).toBeLessThanOrEqual(W - 1);
      for (const [i, r] of rooms.entries()) {
        expect(r.x1 - r.x0, `city ${size} ${r.kind}`).toBeGreaterThanOrEqual(4);
        if (i > 0) expect(r.x0 - (rooms[i - 1] as typeof r).x1).toBe(1);
      }
      // The near legs, as drawn, cover less than a tenth of any room's opening.
      const t = 30;
      const near = cityParts(size, t, "south").find((q) => q.part === "near-legs");
      const fills = (near?.drawing.ops ?? []).flatMap((op) => (op.k === "fill" ? [op.pts] : []));
      expect(fills.length).toBeGreaterThan(20);
      for (const r of rooms) {
        let n = 0;
        let hit = 0;
        for (let x = r.x0 + 0.05; x < r.x1; x += 0.1)
          for (let z = 1.75; z < 3.7; z += 0.1) {
            n++;
            const [sx, sy] = screen([x, H, z]);
            if (fills.some((f) => inside(f, sx * t, sy * t))) hit++;
          }
        expect(hit / n, `city ${size} ${r.kind}`).toBeLessThan(0.1);
      }
    }
  });

  it("draws the deck's eight rows on the open deck, in order, and blends them down a side ramp", () => {
    for (const size of SIZES) {
      const [W, H] = CITIES[size].hull;
      let last = Number.NEGATIVE_INFINITY;
      for (let y = 0; y <= H; y += 0.5) {
        const [x, dy] = deckAt(size, null, 5, y);
        expect(x).toBe(5);
        expect(dy).toBeGreaterThanOrEqual(OPEN_ROW);
        expect(dy).toBeLessThanOrEqual(H);
        expect(dy).toBeGreaterThan(last);
        last = dy;
      }
      // The near edge is where it is, so a south ramp needs no blend.
      expect(deckAt(size, "south", 5, H)).toEqual([5, H]);
      expect(deckAt(size, "south", 5, H + 1)).toEqual([5, H + 1]);
      for (const side of ["east", "west"] as const) {
        const rim = side === "east" ? W : 0;
        const out = side === "east" ? 1 : -1;
        const cy = (H >> 1) + 0.5;
        for (const y of [cy - 1.4, cy, cy + 1.4]) {
          // No jump at the rim, and where the sim has them at the foot.
          const a = deckAt(size, side, rim - out * 1e-6, y);
          const b = deckAt(size, side, rim + out * 1e-6, y);
          expect(b[1]).toBeCloseTo(a[1], 4);
          const foot = deckAt(size, side, rim + out * (2 - 1e-6), y);
          expect(foot[1]).toBeCloseTo(y, 4);
        }
        // The ramp's drawn top meets the deck's drawn rows.
        const top = rampOf(size, side).filter((q) => q[2] > 0);
        for (const q of top) expect(q[1]).toBeGreaterThanOrEqual(OPEN_ROW);
      }
      // Off the deck and off the ramp, nothing moves.
      expect(deckAt(size, "east", -3, 2)).toEqual([-3, 2]);
      expect(deckAt(size, null, W + 1, 4)).toEqual([W + 1, 4]);
    }
  });

  it("keeps the flag's top, the stacks' tops and every foot pad in the camera's frame", () => {
    for (const size of SIZES) {
      const keeps = cityKeeps(size);
      expect(Math.max(...keeps.map((k) => k[2]))).toBe(TALL_TOP);
      for (const l of legsOf(size)) {
        expect(keeps.some((k) => k[0] === l.foot[0] - PAD && k[2] === 0)).toBe(true);
        expect(keeps.some((k) => k[0] === l.foot[0] + PAD && k[2] === 0)).toBe(true);
      }
    }
  });

  it("moves the smoke and the flag with the beat, and raises dust for three seconds after the legs plant", () => {
    const a = citySky(1, 20, 0).drawing.ops;
    const b = citySky(1, 20, 1).drawing.ops;
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
    expect(JSON.stringify(citySky(1, 20, 4).drawing.ops)).toBe(JSON.stringify(a));
    expect(dustStage(-1)).toBeNull();
    expect(dustStage(0)).toBe(0);
    expect(dustStage(9)).toBe(0);
    expect(dustStage(10)).toBe(1);
    expect(dustStage(29)).toBe(2);
    expect(dustStage(30)).toBeNull();
  });

  it("lays the dust low on the ground ahead of each pad, the far feet's before the hull", () => {
    const t = 30;
    for (const size of SIZES) {
      const parts = cityParts(size, t, "east").map((q) => q.part);
      for (const stage of [0, 1, 2] as const) {
        const [far, near] = cityDust(size, t, stage);
        expect(far.part).toBe("far-dust");
        expect(near.part).toBe("dust");
        for (const [p, isNear] of [
          [far, false],
          [near, true],
        ] as const) {
          const feet = legsOf(size)
            .filter((l) => l.near === isNear)
            .map((l) => screen([l.foot[0], l.foot[1], 0]));
          const colours = new Set<string>();
          for (const op of p.drawing.ops) {
            if (op.k !== "fill") continue;
            colours.add(op.c);
            for (let i = 0; i < op.pts.length; i += 2) {
              const sx = (op.pts[i] as number) / t;
              const sy = (op.pts[i + 1] as number) / t;
              // Next to a pad of its own side, never more than 0.6 of a tile up off the ground
              // at the pad's back edge, and never behind it.
              const by = feet.find(([fx]) => Math.abs(sx - fx) < PAD + 2.5);
              expect(by, `city ${size} stage ${stage}`).toBeDefined();
              const [, fy] = by as [number, number];
              expect(sy, `city ${size} stage ${stage}`).toBeGreaterThan(fy - 0.6);
              expect(sy).toBeLessThan(fy + (PAD + 1.5) * DEPTH);
            }
          }
          // Ink and the dust's three tones, no more.
          expect(colours.size).toBe(4);
        }
      }
      // The far dust's layer comes between the far legs and the hull; the near legs stand
      // nearer than a side ramp, so they come after it.
      const at = (part: string): number => CITY_PARTS.indexOf(part as (typeof CITY_PARTS)[number]);
      expect(at("far-dust")).toBe(at("far-legs") + 1);
      expect(at("hull")).toBe(at("far-dust") + 1);
      expect(parts.indexOf("ramp")).toBeLessThan(parts.indexOf("near-legs"));
    }
  });

  it("puts a drawn point on a side ramp's treads at their height, and leaves a point on them be", () => {
    for (const size of SIZES) {
      const [W, H] = CITIES[size].hull;
      const cy = (H >> 1) + 0.5;
      for (const side of ["east", "west"] as const) {
        const out = side === "east" ? 1 : -1;
        const rim = side === "east" ? W : 0;
        for (const along of [0.1, 1, 1.9])
          for (const y of [cy - 1.4, cy, cy + 1.4]) {
            // Where `deckAt` draws someone the sim has on the ramp, `rampAt` keeps them.
            const [dx, dy] = deckAt(size, side, rim + out * along, y);
            const q = rampAt(size, side, dx, dy) as [number, number, number];
            expect(q[0]).toBeCloseTo(dx, 6);
            expect(q[1]).toBeCloseTo(dy, 6);
            expect(q[2]).toBeCloseTo(DECK_Z * (1 - along / 2), 6);
          }
        // Carried in over the hull by a crowd's shift, onto the ramp's top at the deck's height;
        // carried off its side, back onto its width.
        const top = rampAt(size, side, rim - out * 5, 7.9) as [number, number, number];
        expect(top[0]).toBe(rim);
        expect(top[2]).toBe(DECK_Z);
        expect(top[1]).toBeLessThanOrEqual(rowOf(size, cy + 1.5) + 1e-9);
        const off = rampAt(size, side, rim + out, H + 2) as [number, number, number];
        expect(off[1]).toBeLessThan(H);
      }
      expect(rampAt(size, "north", 3, -1)).toBeNull();
      const s = rampAt(size, "south", 0, H + 1) as [number, number, number];
      expect(s[0]).toBe((W >> 1) + 0.5 - 1.5);
      expect(s[2]).toBeCloseTo(DECK_Z / 2, 6);
    }
  });
});
