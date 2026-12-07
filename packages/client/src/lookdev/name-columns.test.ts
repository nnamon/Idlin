import { describe, expect, it } from "vitest";
import {
  BUNCH_SIDES,
  Bunches,
  columnRows,
  columnSpot,
  crewSides,
  GroundNameTurns,
  makeColumn,
  nameBox,
  stepColumn,
} from "./name-columns.ts";
import { Boxes, type PlacedTag } from "./stage.ts";

const row = (w: number): PlacedTag => ({
  key: w,
  name: "a_username",
  rgb: 0,
  x: 0,
  y: 0,
  cx: 0,
  base: 0,
  w,
  alpha: 1,
  ink: 1,
  size: 20,
  called: false,
  feet: null,
  column: true,
});
const city = { ox: 960, oy: 540, T: 12, t: 0, gait: 0, walk: 0, settle: 1, rampSide: 1 } as const;

describe("name columns on a landing", () => {
  it("chains neighbours at 60 px and splits beyond 90 px on the next second", () => {
    const bunches = new Bunches();
    const at = (t: number, xs: number[]) =>
      bunches.at(
        t,
        xs.map((x, i) => ({ x, i, y: 100 })),
      );
    expect(at(0, [0, 60, 120, 180, 240, 300])).toEqual([[0, 1, 2, 3, 4, 5]]);
    expect(at(1, [0, 60, 120, 210, 270, 330])).toEqual([[0, 1, 2, 3, 4, 5]]);
    expect(at(1.9, [0, 60, 120, 211, 271, 331])).toEqual([[0, 1, 2, 3, 4, 5]]);
    expect(at(2, [0, 60, 120, 211, 271, 331])).toEqual([
      [0, 1, 2],
      [3, 4, 5],
    ]);
    expect(at(3, [0, 60, 120, 200, 260, 320])).toEqual([
      [0, 1, 2],
      [3, 4, 5],
    ]);
  });

  it("tries right, left, above and below with the longest whole row", () => {
    const owner = [500, 400, 560, 460] as const;
    const box = [...owner] as [number, number, number, number];
    const rows = columnRows([row(40), row(180), row(60)]);
    const hard = Boxes.of([]);
    const spot = () => columnSpot(rows, box, hard, BUNCH_SIDES);
    expect(spot()?.[0]).toBeGreaterThan(box[2]);
    hard.add(730, 380, 761, 475);
    expect(spot()?.[0]).toBeLessThan(box[0]);
    hard.add(303, 390, 337, 470);
    expect(spot()?.[1]).toBeLessThan(box[1] - 24);
    hard.add(410, 300, 600, 385);
    expect(spot()?.[1]).toBeGreaterThan(box[3]);
  });

  it("moves the entire crew column to the nearest clear paper past a pack", () => {
    const hull = [800, 400, 1080, 610] as const;
    const rows = columnRows([row(46), row(145), row(78), row(70)]);
    const empty = Boxes.of([]);
    const pack = Boxes.of([625, 480, 790, 535]);
    const place = (hard: Boxes) => columnSpot(rows, [...hull], hard, ["left", "right"], 440);
    const clear = place(empty);
    const moved = place(pack);
    if (!clear || !moved) throw new Error("The crew needs a column");
    expect(moved[0]).toBe(clear[0]);
    expect(moved[1]).not.toBe(clear[1]);
    const column = makeColumn(rows, moved, [800, 470]);
    expect(column.tags).toHaveLength(4);
    for (const tag of column.tags) expect(pack.meets(...nameBox(tag))).toBe(false);
  });

  it("steps a bunch column at most 24 px per tick relative to the moving figures", () => {
    const initial = stepColumn(10, [700, 400], [535, 425], undefined);
    const same = stepColumn(10.05, [490, 280], [555, 425], initial.place);
    expect(same.at).toEqual([720, 400]);
    const next = stepColumn(10.1, [490, 280], [555, 425], same.place);
    expect(Math.hypot(next.at[0] - same.at[0], next.at[1] - same.at[1])).toBeCloseTo(24);
  });

  it("moves the crew a few pixels when a sliding pack changes the nearest endpoint", () => {
    const rows = columnRows([row(100)]);
    const original = crewSides(city, rows, Boxes.of([]))?.tags[0];
    if (!original) throw new Error("Expected a clear crew column");
    const [x0, , x1] = nameBox(original);
    const pack = (dy: number) =>
      Boxes.of([x0, original.base - 53.5 + dy, x1, original.base + 42.4 + dy]);
    const before = crewSides(city, rows, pack(0));
    const after = crewSides(city, rows, pack(-2), before?.place);
    const a = before?.tags[0];
    const b = after?.tags[0];
    if (!a || !b) throw new Error("Expected a crew row in both frames");
    expect(a.base).toBeLessThan(original.base);
    expect(Math.abs(b.base - a.base)).toBeCloseTo(2);
    expect(b.cx).toBe(a.cx);
    expect(pack(-2).meets(...nameBox(b))).toBe(false);
  });

  it("keeps the called crew row when the full column no longer fits", () => {
    const rows = columnRows([{ ...row(110), called: true, size: 24 }, row(80), row(100), row(90)]);
    const closed = Boxes.of([
      0, 0, 860, 500, 0, 536, 860, 1080, 1060, 0, 1920, 1080, 0, 0, 1920, 440,
    ]);
    const before = crewSides(city, rows, Boxes.of([]));
    expect(before?.tags).toHaveLength(4);
    const after = crewSides(city, rows, closed, before?.place);
    expect(after?.tags.map(({ called, key }) => [called, key])).toEqual([[true, 110]]);
  });

  it("gives every ordinary citizen a turn when crew and priority names take rows", () => {
    const ordinary = Array.from({ length: 144 }, (_, id) => id);
    const turns = new GroundNameTurns();
    const all = new Set<number>();
    for (let turn = 0; turn < 8; turn++) {
      const room = turn % 3 === 0 ? 18 : 20;
      const shown = turns.pick(turn, ordinary, room);
      expect(shown).toHaveLength(room);
      expect(turns.pick(turn, ordinary, room - 1)).toEqual(shown.slice(0, -1));
      for (const id of shown) all.add(id);
    }
    expect(all.size).toBe(ordinary.length);
  });
});
