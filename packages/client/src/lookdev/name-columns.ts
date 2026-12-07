import { BACK, type Boxes, FRAME, HALO, nameBox, type PlacedTag, UP } from "./stage.ts";
import { footAt, HULL_DEEP, hullRide, LEGS, type TopCity } from "./topcity.ts";

type Point = readonly [number, number];
export type NameBox = ReturnType<typeof nameBox>;
type Side = "right" | "left" | "above" | "below";
export const BUNCH_SIDES = ["right", "left", "above", "below"] as const;
const GAP = 12;
const ROW = 24;

export interface NameColumn {
  tags: PlacedTag[];
  leader: [number, number, number, number];
}

type CrewCity = Pick<TopCity, "ox" | "oy" | "T" | "t" | "gait" | "walk" | "settle" | "rampSide">;

interface CrewPlace {
  side: Side;
  offset: number;
}

export function cityFootprint({ ox, oy, T, t, gait, walk, settle }: CrewCity): {
  footprint: NameBox;
  rimY: number;
  railY: number;
} {
  const H = hullRide(t, gait, walk, settle).belly + HULL_DEEP;
  const rimY = oy - H * UP * T;
  const railY = rimY - 3 * BACK * T;
  const feet = LEGS.map((leg) => footAt(leg, gait, walk, settle));
  const footprint: NameBox = [
    ox + Math.min(-7.5, ...feet.map((foot) => foot.x - 0.7)) * T,
    Math.min(railY - 4 * T, ...feet.map((foot) => oy + (foot.y * BACK - foot.lift * UP) * T)),
    ox + Math.max(7.6, ...feet.map((foot) => foot.x + 0.7)) * T,
    oy + Math.max(3, ...feet.map((foot) => foot.y * BACK + 0.5)) * T,
  ];
  return { footprint, rimY, railY };
}

export function crewSides(
  city: CrewCity,
  rows: readonly PlacedTag[],
  obstacles: Boxes,
  previous?: CrewPlace,
): (NameColumn & { place: CrewPlace }) | null {
  const { ox, T, rampSide } = city;
  const { footprint, rimY, railY } = cityFootprint(city);
  const sides: Side[] = ["left", "right", rampSide > 0 ? "above" : "below"];
  if (previous && sides.includes(previous.side)) {
    sides.splice(sides.indexOf(previous.side), 1);
    sides.unshift(previous.side);
  }
  // Keep the priority prefix if the column runs out of paper.
  for (let count = rows.length; count > 0; count--) {
    const tags = rows.slice(0, count);
    const starts = columnStarts(tags, footprint, railY);
    const boxes = tags.map(nameBox);
    for (const side of sides) {
      const [x, y] = starts[side];
      const axis = side === "left" || side === "right" ? 1 : 0;
      const from: [number, number] = [x, y];
      if (previous?.side === side) from[axis] += previous.offset;
      const at = freeAlong(boxes, obstacles, side, from, true);
      if (!at) continue;
      const rimX = side === "left" ? ox - 7.5 * T : side === "right" ? ox + 7.6 * T : ox;
      return {
        ...makeColumn(tags, at, [rimX, rimY]),
        place: { side, offset: at[axis] - starts[side][axis] },
      };
    }
  }
  return null;
}

export { nameBox };

/** Rows use a common left edge. Leave extra room below a called row's larger letters. */
export function columnRows(tags: readonly PlacedTag[]): PlacedTag[] {
  let baseline = 0;
  return tags.map((tag, i) => {
    if (i > 0) baseline += ROW + (tag.called ? 4 : 0) + (tags[i - 1]?.called ? 2 : 0);
    return { ...tag, cx: HALO + tag.w / 2, base: baseline };
  });
}

function extent(tags: readonly PlacedTag[]): NameBox {
  return [
    0,
    Math.min(...tags.map((tag) => nameBox(tag)[1])),
    Math.max(...tags.map((tag) => nameBox(tag)[2])),
    Math.max(...tags.map((tag) => nameBox(tag)[3])),
  ];
}

/** An obstacle excludes the offsets on this axis where a row would meet it. */
function freeAlong(
  rows: readonly NameBox[],
  hard: Boxes,
  side: Side,
  [x, y]: Point,
  slide: boolean,
): Point | null {
  const fits = rows.every(
    ([x0, y0, x1, y1]) =>
      x0 + x >= FRAME.x0 + 2 &&
      y0 + y >= FRAME.y0 + 2 &&
      x1 + x <= FRAME.x1 - 2 &&
      y1 + y <= FRAME.y1 - 2 &&
      !hard.meets(x0 + x, y0 + y, x1 + x, y1 + y),
  );
  if (fits) return [x, y];
  if (!slide) return null;
  const vertical = side === "left" || side === "right";
  const across = vertical ? x : y;
  const along = vertical ? y : x;
  const a = vertical ? 0 : 1;
  const b = vertical ? 1 : 0;
  const frame = [FRAME.x0 + 2, FRAME.y0 + 2, FRAME.x1 - 2, FRAME.y1 - 2];
  const intervals: [number, number][] = [];
  let lo = -Infinity;
  let hi = Infinity;
  for (const row of rows) {
    const [a0, b0, a1, b1] = [row[a], row[b], row[a + 2] as number, row[b + 2] as number];
    if (across + a0 < (frame[a] as number) || across + a1 > (frame[a + 2] as number)) return null;
    lo = Math.max(lo, (frame[b] as number) - b0);
    hi = Math.min(hi, (frame[b + 2] as number) - b1);
    const bounds: NameBox = vertical
      ? [across + a0, FRAME.y0, across + a1, FRAME.y1]
      : [FRAME.x0, across + a0, FRAME.x1, across + a1];
    const crossed = new Set<number>();
    hard.some(...bounds, (i) => {
      if (
        (hard.all[i + a] as number) < across + a1 &&
        (hard.all[i + a + 2] as number) > across + a0
      )
        crossed.add(i);
      return false;
    });
    for (const i of crossed)
      intervals.push([(hard.all[i + b] as number) - b1, (hard.all[i + b + 2] as number) - b0]);
  }
  if (lo > hi) return null;
  const allowed = (v: number): boolean =>
    v >= lo && v <= hi && intervals.every(([l, h]) => v <= l || v >= h);
  const nearest = [lo, hi, ...intervals.flat()]
    .sort((u, v) => Math.abs(u - along) - Math.abs(v - along))
    .find(allowed);
  return nearest === undefined ? null : vertical ? [x, nearest] : [nearest, y];
}

const center = ([x0, y0, x1, y1]: NameBox): Point => [(x0 + x1) / 2, (y0 + y1) / 2];

function columnStarts(
  tags: readonly PlacedTag[],
  owner: NameBox,
  rail?: number,
): Record<Side, Point> {
  const [left, top, right, bottom] = owner;
  const [cx, cy] = center(owner);
  const [, y0, width, y1] = extent(tags);
  const y = rail === undefined ? cy - (y0 + y1) / 2 : rail - y0;
  const x = cx - width / 2;
  return {
    left: [left - GAP - width, y],
    right: [right + GAP, y],
    above: [x, top - GAP - y1],
    below: [x, bottom + GAP - y0],
  };
}

export function columnSpot(
  tags: readonly PlacedTag[],
  owner: NameBox,
  hard: Boxes,
  sides: readonly Side[],
  rail?: number,
  slide = rail !== undefined,
): Point | null {
  const starts = columnStarts(tags, owner, rail);
  const rows = tags.map(nameBox);
  for (const side of sides) {
    const at = freeAlong(rows, hard, side, starts[side], slide);
    if (at) return at;
  }
  return null;
}

/** Find a nearby spot for a held column when a body moves into its rows. */
export function columnNear(tags: readonly PlacedTag[], hard: Boxes, at: Point): Point | null {
  const rows = tags.map(nameBox);
  const vertical = freeAlong(rows, hard, "left", at, true);
  if (vertical?.[1] === at[1]) return vertical;
  const horizontal = freeAlong(rows, hard, "above", at, true);
  if (!vertical || (horizontal && Math.abs(horizontal[0] - at[0]) < Math.abs(vertical[1] - at[1])))
    return horizontal;
  return vertical;
}

export function makeColumn(rows: readonly PlacedTag[], at: Point, target: Point): NameColumn {
  const [x, y] = at;
  const tags = rows.map((tag) => ({ ...tag, cx: tag.cx + x, base: tag.base + y }));
  const [, y0, width, y1] = extent(rows);
  const [tx, ty] = target;
  const cx = x + width / 2;
  const cy = y + (y0 + y1) / 2;
  // Use the near edge, so the shared hairline ends outside the lettering.
  const dx = tx - cx;
  const dy = ty - cy;
  const k = Math.min((width / 2 + 2) / Math.abs(dx), ((y1 - y0) / 2 + 2) / Math.abs(dy), 1);
  return { tags, leader: [cx + dx * k, cy + dy * k, tx, ty] };
}

export function columnClear(column: NameColumn, hard: Boxes): boolean {
  return column.tags.every((tag) => {
    const box = nameBox(tag);
    return (
      box[0] >= FRAME.x0 &&
      box[1] >= FRAME.y0 &&
      box[2] <= FRAME.x1 &&
      box[3] <= FRAME.y1 &&
      !hard.meets(...box)
    );
  });
}

interface Neighbour {
  i: number;
  x: number;
  y: number;
}

/** Give the available ordinary rows to those who have waited longest for a turn. */
export class GroundNameTurns {
  private turn = -Infinity;
  private readonly last = new Map<number, number>();
  private readonly shown = new Set<number>();

  pick(turn: number, ordinary: readonly number[], room: number): number[] {
    if (turn !== this.turn) {
      for (const id of this.shown) this.last.set(id, this.turn);
      this.shown.clear();
      this.turn = turn;
    }
    // Keep the same order within a turn, even as priority names arrive or leave.
    const previous = (id: number): number => this.last.get(id) ?? -1;
    const selected = [...ordinary]
      .sort((a, b) => previous(a) - previous(b) || a - b)
      .slice(0, Math.max(0, room));
    for (const id of selected) this.shown.add(id);
    return selected;
  }
}

/** Keep links by pair so a new bridge can join two chains without lengthening either link. */
export class Bunches {
  private second = -Infinity;
  private links = new Set<string>();
  private groups: number[][] = [];

  at(t: number, people: readonly Neighbour[]): readonly number[][] {
    const second = Math.floor(t + 1e-6);
    if (second <= this.second) return this.groups;
    this.second = second;
    const parent = new Map(people.map(({ i }) => [i, i]));
    const root = (i: number): number => {
      let p = parent.get(i) as number;
      while (p !== i) {
        i = p;
        p = parent.get(i) as number;
      }
      return p;
    };
    const links = new Set<string>();
    for (const [j, a] of people.entries()) {
      for (let k = j + 1; k < people.length; k++) {
        const b = people[k] as Neighbour;
        const key = [Math.min(a.i, b.i), Math.max(a.i, b.i)].join(":");
        if (Math.hypot(a.x - b.x, a.y - b.y) > (this.links.has(key) ? 90 : 60)) continue;
        links.add(key);
        parent.set(root(b.i), root(a.i));
      }
    }
    this.links = links;
    const groups = new Map<number, number[]>();
    for (const { i } of [...people].sort((a, b) => a.y - b.y || a.x - b.x || a.i - b.i)) {
      const p = root(i);
      const group = groups.get(p);
      if (group) group.push(i);
      else groups.set(p, [i]);
    }
    this.groups = [...groups.values()].filter((group) => group.length >= 3);
    return this.groups;
  }
}

interface BunchPlace {
  tick: number;
  offset: Point;
  target: Point;
}

export function columnTarget([x, y]: Point, prior: BunchPlace): Point {
  return [x + prior.target[0], y + prior.target[1]];
}

/** A column travels with its bunch. Only its offset from the bunch is limited. */
export function stepColumn(
  t: number,
  wanted: Point,
  [x, y]: Point,
  prior: BunchPlace | undefined,
): { at: Point; place: BunchPlace } {
  const tick = Math.floor(t * 10 + 1e-6);
  const target: Point = [wanted[0] - x, wanted[1] - y];
  let offset = target;
  if (prior) {
    const dx = offset[0] - prior.offset[0];
    const dy = offset[1] - prior.offset[1];
    const distance = Math.hypot(dx, dy);
    if (distance > 0) {
      const fraction = Math.min(1, (24 * Math.max(0, tick - prior.tick)) / distance);
      offset = [prior.offset[0] + dx * fraction, prior.offset[1] + dy * fraction];
    }
  }
  return { at: [x + offset[0], y + offset[1]], place: { tick, offset, target } };
}
