// Laying out name plates on the landing (the art brief on #753, "Plates"):
// beside the owner, to the right and then the left, the plate's middle level
// with the helm; a short leader only when the plate's near end is more than
// 10 px from the figure. A plate never covers another plate, a helm or a
// head, and a leader never crosses a plate. Everyone gets a spot beside their own figure if one is free (#826);
// those left over share a column beside their bunch, ordered as the figures
// stand top to bottom, each plate with its own leader to its own figure. A
// plate keeps its spot while it's free, and moves at most 24 px a tick. Pure,
// so the tests can check it.

export const PLATE_H = 24;
/** The gap between a plate and its figure, and between plates in a column. */
const GAP = 9;
const ROW = PLATE_H + 3;
/** Plates' tops sit this far above the feet, so the middle is level with the helm. */
const TOP = 42;
/** Leftover citizens within BUNCH px of one another share a column. */
export const BUNCH = 60;
export const LEADER_FROM = 10;
export const MOST_MOVE = 24;

export type Box = readonly [x0: number, y0: number, x1: number, y1: number];

/** A citizen to name: its feet on screen and its plate's width. */
export interface Named {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
}

/** A placed plate: its box's top left as an offset from its owner's feet, and a leader if it has one. */
export interface Plate {
  readonly id: number;
  readonly dx: number;
  readonly dy: number;
  readonly w: number;
  /** The leader's two ends as offsets from the owner's feet, or null. */
  readonly leader: readonly [number, number, number, number] | null;
}

/** A citizen's head and helm on screen, from its feet. */
export const headOf = (x: number, y: number): Box => [x - 8, y - 42, x + 8, y - 26];

const overlaps = (a: Box, b: Box): boolean =>
  a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/** A leader on screen: its two ends. */
export type Segment = readonly [x0: number, y0: number, x1: number, y1: number];

/** Whether a segment passes through a box, more than a pixel inside its edge. */
export function crosses(s: Segment, b: Box): boolean {
  const [x0, y0, x1, y1] = s;
  const dx = x1 - x0;
  const dy = y1 - y0;
  let t0 = 0;
  let t1 = 1;
  // Clip the segment to the box shrunk by a pixel (Liang and Barsky).
  const sides: [number, number][] = [
    [-dx, x0 - (b[0] + 1)],
    [dx, b[2] - 1 - x0],
    [-dy, y0 - (b[1] + 1)],
    [dy, b[3] - 1 - y0],
  ];
  for (const [p, q] of sides) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) t0 = Math.max(t0, r);
      else t1 = Math.min(t1, r);
      if (t0 > t1) return false;
    }
  }
  return true;
}

/** A plate's leader on screen, for a figure whose feet are at (x, y). */
const onScreen = (x: number, y: number, l: NonNullable<Plate["leader"]>): Segment => [
  x + l[0],
  y + l[1],
  x + l[2],
  y + l[3],
];

/** Where a plate goes beside its figure, in the order tried. */
function spots(w: number): [number, number][] {
  return [
    [GAP, -TOP],
    [-GAP - w, -TOP],
    [GAP, -TOP - ROW],
    [-GAP - w, -TOP - ROW],
    [GAP, -TOP + ROW],
    [-GAP - w, -TOP + ROW],
    [GAP, -TOP - 2 * ROW],
    [-GAP - w, -TOP - 2 * ROW],
    [GAP + 14, -TOP - 3 * ROW],
    [-GAP - 14 - w, -TOP - 3 * ROW],
  ];
}

/** The leader from a plate at (dx, dy) to its figure, if its near end is over LEADER_FROM px away. */
function leaderOf(dx: number, dy: number, w: number): Plate["leader"] {
  // The near end: the plate's edge toward the figure, at its middle height; the figure's
  // nearest point is its helm's side.
  const right = dx >= 0;
  const ex = right ? dx : dx + w;
  const ey = dy + PLATE_H / 2;
  const fx = right ? 6 : -6;
  const fy = Math.max(-40, Math.min(-12, ey));
  if (Math.hypot(ex - fx, ey - fy) <= LEADER_FROM) return null;
  return [ex, ey, fx, fy];
}

/** Groups of citizens whose feet are within BUNCH px of one another, chained. */
export function bunches(named: readonly Named[]): number[][] {
  const parent = named.map((_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i] as number] as number;
    return i;
  };
  for (let i = 0; i < named.length; i++)
    for (let j = i + 1; j < named.length; j++) {
      const a = named[i] as Named;
      const b = named[j] as Named;
      if (Math.hypot(a.x - b.x, a.y - b.y) <= BUNCH) parent[root(i)] = root(j);
    }
  const groups = new Map<number, number[]>();
  for (let i = 0; i < named.length; i++) {
    const r = root(i);
    const g = groups.get(r);
    if (g) g.push(i);
    else groups.set(r, [i]);
  }
  return [...groups.values()];
}

/**
 * Lays plates out for `named`, keeping clear of `heads` (every helm on screen, the owners' too)
 * and of one another. `held` is last tick's layout by id; a plate whose spot is still free keeps
 * it, and one that moves goes at most MOST_MOVE px toward its new spot. Plates that find no free
 * spot are left out.
 */
export function layPlates(
  named: readonly Named[],
  heads: readonly Box[],
  held: ReadonlyMap<number, Plate>,
): Plate[] {
  const taken: Box[] = [];
  const leaders: Segment[] = [];
  const out: Plate[] = [];
  const clear = (b: Box, strict = true): boolean => {
    for (const t of taken) if (overlaps(b, t)) return false;
    for (const h of heads) if (overlaps(b, h)) return false;
    if (strict) for (const l of leaders) if (crosses(l, b)) return false;
    return b[0] >= 0 && b[1] >= 0 && b[2] <= 1920 && b[3] <= 1080;
  };
  // A leader never crosses a plate.
  const leads = (n: Named, l: Plate["leader"]): boolean => {
    if (!l) return true;
    const s = onScreen(n.x, n.y, l);
    for (const t of taken) if (crosses(s, t)) return false;
    return true;
  };
  const place = (n: Named, dx: number, dy: number, leader: Plate["leader"]): void => {
    const was = held.get(n.id);
    let px = dx;
    let py = dy;
    let lead = leader;
    if (was && (was.dx !== dx || was.dy !== dy)) {
      const far = Math.hypot(dx - was.dx, dy - was.dy);
      if (far > MOST_MOVE) {
        const k = MOST_MOVE / far;
        const mx = was.dx + (dx - was.dx) * k;
        const my = was.dy + (dy - was.dy) * k;
        // On the way it must not cover anything either; if it would, it goes straight there.
        const mid = leaderOf(mx, my, n.w);
        if (clear([n.x + mx, n.y + my, n.x + mx + n.w, n.y + my + PLATE_H]) && leads(n, mid)) {
          px = mx;
          py = my;
          lead = mid;
        }
      }
    }
    taken.push([n.x + px, n.y + py, n.x + px + n.w, n.y + py + PLATE_H]);
    if (lead) leaders.push(onScreen(n.x, n.y, lead));
    out.push({ id: n.id, dx: px, dy: py, w: n.w, leader: lead });
  };
  // Beside its own figure first, for everyone: a plate there needs nothing to say whose it is
  // (#826). By id, so a layout is the same each time.
  const order = [...named].sort((a, b) => a.id - b.id);
  const left: Named[] = [];
  for (const n of order) {
    const options = spots(n.w);
    const was = held.get(n.id);
    // Last tick's spot comes first while it is one of the spots beside the figure. A column's
    // spot, or one part of the way through a capped move, is not kept once the owner is alone.
    if (was && options.some(([x, y]) => x === was.dx && y === was.dy))
      options.unshift([was.dx, was.dy]);
    let laid = false;
    for (const [dx, dy] of options) {
      const box: Box = [n.x + dx, n.y + dy, n.x + dx + n.w, n.y + dy + PLATE_H];
      const lead = leaderOf(dx, dy, n.w);
      if (!clear(box) || !leads(n, lead)) continue;
      place(n, dx, dy, lead);
      laid = true;
      break;
    }
    if (!laid) left.push(n);
  }
  // Whoever found no room beside their figure goes in a column beside their bunch, each plate
  // with a leader of its own to its own figure, ordered top to bottom as the figures stand, so a
  // viewer can follow a name to its figure.
  const groups = bunches(left);
  groups.sort((a, b) => b.length - a.length || (a[0] as number) - (b[0] as number));
  for (const g of groups) {
    const members = g.map((i) => left[i] as Named);
    members.sort((a, b) => a.y - b.y || a.x - b.x || a.id - b.id);
    const wide = Math.max(...members.map((m) => m.w));
    const x0 = Math.min(...members.map((m) => m.x));
    const x1 = Math.max(...members.map((m) => m.x));
    const mid = (Math.min(...members.map((m) => m.y)) + Math.max(...members.map((m) => m.y))) / 2;
    const tall = members.length * ROW;
    // Nearest first: beside the bunch, then out past the plates already beside it.
    const tries: [number, number][] = [];
    for (const reach of [18, 18 + wide + GAP, 18 + 2 * (wide + GAP)])
      for (const side of [1, -1]) tries.push([side, reach]);
    // Of the columns that cover nothing, the first whose leaders cross no plate and run under
    // no leader; failing that, the one with the fewest crossings, rather than leaving the
    // names out.
    let best: { at: number; top: number; side: number; cost: number } | null = null;
    for (const [side, reach] of tries) {
      for (const lift of [0, -ROW, ROW, -2 * ROW, 2 * ROW]) {
        const top = Math.round(mid - TOP + PLATE_H / 2 - tall / 2 + lift);
        const at = side > 0 ? x1 + GAP + reach : x0 - GAP - reach - wide;
        const boxes = members.map(
          (_, k): Box => [at, top + k * ROW, at + wide, top + k * ROW + PLATE_H],
        );
        if (!boxes.every((b) => clear(b, false))) continue;
        let cost = 0;
        for (const b of boxes) for (const l of leaders) if (crosses(l, b)) cost++;
        members.forEach((m, k) => {
          const s = onScreen(m.x, m.y, columnLeader(m, k, at, top, side));
          for (const t of taken) if (crosses(s, t)) cost++;
          boxes.forEach((b, j) => {
            if (j !== k && crosses(s, b)) cost++;
          });
        });
        if (!best || cost < best.cost) best = { at, top, side, cost };
        if (cost === 0) break;
      }
      if (best?.cost === 0) break;
    }
    if (!best) continue;
    const { at, top, side } = best;
    members.forEach((m, k) => {
      const leader = columnLeader(m, k, at, top, side);
      taken.push([at, top + k * ROW, at + m.w, top + k * ROW + PLATE_H]);
      leaders.push(onScreen(m.x, m.y, leader));
      out.push({ id: m.id, dx: at - m.x, dy: top + k * ROW - m.y, w: m.w, leader });
    });
  }
  // Anyone still without a plate takes a spot beside their figure that covers nothing, though
  // its leader may cross a plate: a name with a crossing leader is better than none.
  const laid = new Set(out.map((p) => p.id));
  for (const n of left) {
    if (laid.has(n.id)) continue;
    for (const [dx, dy] of spots(n.w)) {
      if (!clear([n.x + dx, n.y + dy, n.x + dx + n.w, n.y + dy + PLATE_H], false)) continue;
      place(n, dx, dy, leaderOf(dx, dy, n.w));
      break;
    }
  }
  return out;
}

/** The leader from the `k`th plate of a column at (at, top) on `side` to its figure. */
function columnLeader(
  m: Named,
  k: number,
  at: number,
  top: number,
  side: number,
): NonNullable<Plate["leader"]> {
  const dx = at - m.x;
  const dy = top + k * ROW - m.y;
  return [side > 0 ? dx : dx + m.w, dy + PLATE_H / 2, side > 0 ? 6 : -6, -34];
}
