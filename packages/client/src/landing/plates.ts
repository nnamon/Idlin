// Laying out name plates on the landing (the art brief on #753, "Plates"):
// beside the owner, to the right and then the left, the plate's middle level
// with the helm; a short leader only when the plate's near end is more than
// 10 px from the figure. A plate never covers another plate, a helm or a
// head, and a leader never crosses a plate. Everyone gets a spot beside their own figure if one is free (#826);
// those left over share a column beside their bunch, ordered as the figures
// stand top to bottom, each plate with its own leader to its own figure. A
// plate keeps its spot from one tick to the next while that spot still holds,
// a column's plates keeping their places in it as a whole (#847). A plate that
// must move glides there at most 24 px a tick, starts a move at most once in
// HOLD ticks, and once shown stays shown while its owner is named. Pure, so
// the tests can check it.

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
/** A plate starts a move at most once in this many layouts, a second at ten a second. */
export const HOLD = 10;
/** The px of glide a moving column would trade for one leader crossing fewer. */
const GLIDE_PX = 100;
/** The longest leader a column's plate may have, about four citizens across at 1920 (#844). */
export const REACH = 160;
/** How far a column is tried up and down from level with its bunch, nearest first. */
const LIFTS = [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5].map((k) => k * ROW);
/** The same in finer steps, out to REACH, for one plate the coarse steps found no clean spot for. */
const FINE_LIFTS = Array.from({ length: 23 }, (_, i) => (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 14);

export type Box = readonly [x0: number, y0: number, x1: number, y1: number];

/** A citizen to name: its feet on screen and its plate's width. */
export interface Named {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
}

/**
 * Where a plate sits in a column, held as part of the column rather than against its owner, so
 * the column's plates keep their places in it as their owners shuffle. The column follows its
 * members' feet on average.
 */
interface Column {
  /** The column's anchor on screen at the last layout. */
  readonly ax: number;
  readonly ay: number;
  /** The plate's top left from the anchor. */
  readonly cx: number;
  readonly cy: number;
  /** 1 if the column is right of its figures, -1 if left. */
  readonly side: number;
  /** The ids of everyone laid in the column. */
  readonly members: readonly number[];
}

/** A spot for a plate: its box's top left as an offset from its owner's feet, and a leader if it has one. */
interface Spot {
  readonly id: number;
  readonly dx: number;
  readonly dy: number;
  readonly w: number;
  /** The leader's two ends as offsets from the owner's feet, or null. */
  readonly leader: readonly [number, number, number, number] | null;
  /** Set on a plate laid in a column rather than beside its figure. */
  readonly column?: true;
  readonly col?: Column;
}

/** A plate as shown: where it is now, and the spot it sits in or is gliding to. */
export interface Plate extends Spot {
  readonly goal: Spot;
  /** Layouts since the plate last started a move, or since it was first shown. */
  readonly since: number;
  readonly gliding: boolean;
  /** Its owner's feet at this layout. */
  readonly fx: number;
  readonly fy: number;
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

/** The middle of some numbers, or the mean of the middle two; 0 for none. */
function median(xs: number[]): number {
  if (!xs.length) return 0;
  xs.sort((a, b) => a - b);
  const h = xs.length >> 1;
  return xs.length % 2 ? (xs[h] as number) : ((xs[h - 1] as number) + (xs[h] as number)) / 2;
}

/** A held spot moved to this layout: a column's plate follows its column, any other its owner. */
function follow(
  p: Plate,
  n: Named,
  now: ReadonlyMap<number, Named>,
  held: ReadonlyMap<number, Plate>,
): Spot {
  const g = p.goal;
  const c = g.col;
  if (!c) return g;
  // The column moves by the median step of its members' feet since the last layout, so it
  // follows the deck and the camera but not one member walking off.
  const sx: number[] = [];
  const sy: number[] = [];
  for (const id of c.members) {
    const m = now.get(id);
    const was = held.get(id);
    if (!m || !was) continue;
    sx.push(m.x - was.fx);
    sy.push(m.y - was.fy);
  }
  const ax = c.ax + median(sx);
  const ay = c.ay + median(sy);
  const x = ax + c.cx;
  const y = ay + c.cy;
  const near = c.side > 0 ? x : x + g.w;
  const leader = [near - n.x, y - n.y + PLATE_H / 2, c.side > 0 ? 6 : -6, -34] as const;
  // An owner wandering from the column takes the plate along rather than stretch its leader past
  // REACH; the plate keeps its place against its owner and the column takes it from there.
  if (Math.hypot(leader[2] - leader[0], leader[3] - leader[1]) > REACH) {
    const col = { ...c, ax, ay, cx: n.x + g.dx - ax, cy: n.y + g.dy - ay };
    return { ...g, col };
  }
  return { ...g, dx: x - n.x, dy: y - n.y, leader, col: { ...c, ax, ay } };
}

/**
 * Lays plates out for `named`, keeping clear of `heads` (every helm on screen, the owners' too)
 * and of one another. `held` is last tick's layout by id. A plate whose spot still holds keeps
 * it. One that must move glides to its new spot at most MOST_MOVE px a tick, its leader re-aimed
 * on the way, and starts a move at most once in HOLD layouts; until then it stays where it is,
 * even over another plate. A plate shown last tick is shown this tick if its owner is still
 * named. Others that find no free spot are left out.
 */
export function layPlates(
  named: readonly Named[],
  heads: readonly Box[],
  held: ReadonlyMap<number, Plate>,
): Plate[] {
  const now = new Map(named.map((n) => [n.id, n]));
  const before = new Map<number, Spot>();
  // Plates that can't start a move this layout: those gliding, and those that started one or
  // were first shown under HOLD layouts ago.
  const fixed = new Set<number>();
  for (const [id, p] of held) {
    const n = now.get(id);
    if (!n) continue;
    before.set(id, follow(p, n, now, held));
    if (p.gliding || p.since + 1 < HOLD) fixed.add(id);
  }
  const out: Plate[] = [];
  for (const goal of layGoals(named, heads, before, fixed)) {
    const n = now.get(goal.id) as Named;
    const was = held.get(goal.id);
    const kept = before.get(goal.id);
    const feet = { fx: n.x, fy: n.y };
    // Coming into view isn't a move: a plate just shown may move the next tick.
    if (!was || !kept) {
      out.push({ ...goal, goal, since: HOLD, gliding: false, ...feet });
      continue;
    }
    // A new spot starts a move; the same spot, or the one a glide is headed for, goes on.
    const moved = Math.hypot(goal.dx - kept.dx, goal.dy - kept.dy) >= 1;
    const since = moved ? 0 : was.since + 1;
    if (!moved && !was.gliding) {
      out.push({ ...goal, goal, since, gliding: false, ...feet });
      continue;
    }
    const far = Math.hypot(goal.dx - was.dx, goal.dy - was.dy);
    if (far <= MOST_MOVE) {
      out.push({ ...goal, goal, since, gliding: false, ...feet });
      continue;
    }
    const k = MOST_MOVE / far;
    const dx = was.dx + (goal.dx - was.dx) * k;
    const dy = was.dy + (goal.dy - was.dy) * k;
    const leader = leaderOf(dx, dy, n.w);
    out.push({ id: n.id, dx, dy, w: n.w, leader, goal, since, gliding: true, ...feet });
  }
  return out;
}

/**
 * The spots plates sit in or head for this layout. `held` is last layout's spots moved to this
 * one; a plate in `fixed` keeps its spot whatever is there now.
 */
function layGoals(
  named: readonly Named[],
  heads: readonly Box[],
  held: ReadonlyMap<number, Spot>,
  fixed: ReadonlySet<number>,
): Spot[] {
  const taken: Box[] = [];
  const leaders: Segment[] = [];
  const out: Spot[] = [];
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
    taken.push([n.x + dx, n.y + dy, n.x + dx + n.w, n.y + dy + PLATE_H]);
    if (leader) leaders.push(onScreen(n.x, n.y, leader));
    out.push({ id: n.id, dx, dy, w: n.w, leader });
  };
  // By id, so a layout is the same each time.
  const order = [...named].sort((a, b) => a.id - b.id);
  const boxOf = (n: Named, p: { dx: number; dy: number }): Box => [
    n.x + p.dx,
    n.y + p.dy,
    n.x + p.dx + n.w,
    n.y + p.dy + PLATE_H,
  ];
  // Last tick's spot first, beside the figure or in a column, while it covers nothing, stays on
  // screen, keeps its leader within REACH and clear of the plates kept before it, and isn't
  // crossed by their leaders, so plates don't jump about as figures shuffle (#847). A plate that
  // can't move yet keeps its spot whatever is there. A column's plate goes back beside its owner
  // once there is a spot there that no one else's plate holds or crosses, so it can't flip back
  // the next tick.
  const kept = new Set<number>();
  const besideFree = (n: Named): boolean => {
    const others = order.filter((m) => m.id !== n.id && held.has(m.id));
    const boxes = others.map((m) => boxOf(m, held.get(m.id) as Spot));
    const lines = others.flatMap((m) => {
      const l = (held.get(m.id) as Spot).leader;
      return l ? [onScreen(m.x, m.y, l)] : [];
    });
    return spots(n.w).some(([dx, dy]) => {
      const b = boxOf(n, { dx, dy });
      if (b[0] < 0 || b[1] < 0 || b[2] > 1920 || b[3] > 1080) return false;
      if (boxes.some((o) => overlaps(b, o)) || heads.some((h) => overlaps(b, h))) return false;
      if (lines.some((l) => crosses(l, b))) return false;
      const l = leaderOf(dx, dy, n.w);
      return !l || !boxes.some((o) => crosses(onScreen(n.x, n.y, l), o));
    });
  };
  // Those that can't move go first, so one that can moves out of their way.
  const pinned = (n: Named) => (fixed.has(n.id) ? 0 : 1);
  for (const n of [...order].sort((a, b) => pinned(a) - pinned(b))) {
    const was = held.get(n.id);
    if (!was || was.w !== n.w) continue;
    const l = was.leader;
    if (!fixed.has(n.id)) {
      const beside = !was.column && spots(n.w).some(([x, y]) => x === was.dx && y === was.dy);
      if (!beside && !was.column) continue;
      if (!clear(boxOf(n, was)) || !leads(n, l)) continue;
      if (l && Math.hypot(l[2] - l[0], l[3] - l[1]) > REACH) continue;
      if (was.column && besideFree(n)) continue;
    }
    taken.push(boxOf(n, was));
    if (l) leaders.push(onScreen(n.x, n.y, l));
    out.push(was);
    kept.add(n.id);
  }
  // Beside its own figure next, for everyone else: a plate there needs nothing to say whose it
  // is (#826). One moving from a spot tries the spots nearest it first, so its glide is short.
  const left: Named[] = [];
  for (const n of order) {
    if (kept.has(n.id)) continue;
    let laid = false;
    const was = held.get(n.id);
    const near = spots(n.w);
    if (was)
      near.sort(
        (a, b) =>
          Math.hypot(a[0] - was.dx, a[1] - was.dy) - Math.hypot(b[0] - was.dx, b[1] - was.dy),
      );
    for (const [dx, dy] of near) {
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
  // viewer can follow a name to its figure. No leader is longer than REACH: a bunch with no
  // column inside that reach is split in two along its longer side, each half with a column of
  // its own (#844). A column whose leaders cross plates is split in two if the halves name as
  // many with fewer crossings; a half from such a split isn't split again for crossings, though
  // a half from a split for reach may be. Past that a column is laid all the same, and the
  // plates are drawn over the leaders. Returns the crossings laid and how many were left without
  // a plate.
  const column = (members: Named[], retry = true): { cost: number; missed: number } => {
    members.sort((a, b) => a.y - b.y || a.x - b.x || a.id - b.id);
    const wide = Math.max(...members.map((m) => m.w));
    // In coarse steps first, then in fine ones if those found no clean column.
    let best = columnSpot(members, false);
    if (!best || best.cost > 0) best = columnSpot(members, true) ?? best;
    const halves = (again: boolean): { cost: number; missed: number } => {
      const xs = members.map((m) => m.x);
      const ys = members.map((m) => m.y);
      const wideways = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys);
      const split = [...members].sort((a, b) =>
        wideways ? a.x - b.x || a.id - b.id : a.y - b.y || a.id - b.id,
      );
      const half = Math.ceil(split.length / 2);
      const a = column(split.slice(0, half), again);
      const b = column(split.slice(half), again);
      return { cost: a.cost + b.cost, missed: a.missed + b.missed };
    };
    // One alone with no column in reach takes the last fallback below, beside its figure.
    if (!best) return members.length < 2 ? { cost: 0, missed: 1 } : halves(retry);
    const lay = (spot: { at: number; top: number; side: number; cost: number }) => {
      const { at, top, side } = spot;
      const ax = members.reduce((s, m) => s + m.x, 0) / members.length;
      const ay = members.reduce((s, m) => s + m.y, 0) / members.length;
      const ids = members.map((m) => m.id);
      members.forEach((m, k) => {
        const leader = columnLeader(m, k, at, top, side, wide);
        const x = columnX(m, at, side, wide);
        taken.push([x, top + k * ROW, x + m.w, top + k * ROW + PLATE_H]);
        leaders.push(onScreen(m.x, m.y, leader));
        out.push({
          id: m.id,
          dx: x - m.x,
          dy: top + k * ROW - m.y,
          w: m.w,
          leader,
          column: true,
          col: { ax, ay, cx: x - ax, cy: top + k * ROW - ay, side, members: ids },
        });
      });
      return { cost: spot.cost, missed: 0 };
    };
    if (best.cost === 0 || members.length < 2 || !retry) return lay(best);
    const marks = [taken.length, leaders.length, out.length] as const;
    const tried = halves(false);
    if (tried.missed === 0 && tried.cost < best.cost) return tried;
    taken.length = marks[0];
    leaders.length = marks[1];
    out.length = marks[2];
    return lay(best);
  };
  const columnSpot = (
    members: Named[],
    fine: boolean,
  ): { at: number; top: number; side: number; cost: number } | null => {
    const wide = Math.max(...members.map((m) => m.w));
    const x0 = Math.min(...members.map((m) => m.x));
    const x1 = Math.max(...members.map((m) => m.x));
    const mid = (Math.min(...members.map((m) => m.y)) + Math.max(...members.map((m) => m.y))) / 2;
    const tall = members.length * ROW;
    // Nearest first: beside the bunch, then further out, in steps small enough to find a gap
    // among the plates and heads on a crowded deck. Columns whose leaders would pass REACH are
    // skipped below.
    const tries: [number, number][] = [];
    for (let reach = 18; reach <= REACH; reach += fine ? 12 : 30)
      for (const side of [1, -1]) tries.push([side, reach]);
    // Of the columns that cover nothing and whose leaders are all within REACH, the first whose
    // leaders cross no plate and run under no leader; failing that, the one with the fewest
    // crossings, rather than leaving the names out. Plates moving from a spot weigh each px of
    // their glide as a hundredth of a crossing, so a plate doesn't glide across the deck and over
    // the plates on the way to save its leader one crossing.
    let best: { at: number; top: number; side: number; cost: number } | null = null;
    let bestGlide = 0;
    const from = members.map((m) => {
      const was = held.get(m.id);
      return was ? ([m.x + was.dx, m.y + was.dy] as const) : null;
    });
    const moving = from.some((f) => f);
    const glide = (at: number, top: number, side: number): number =>
      members.reduce((s, m, k) => {
        const f = from[k];
        return f ? s + Math.hypot(columnX(m, at, side, wide) - f[0], top + k * ROW - f[1]) : s;
      }, 0);
    // Only the heads a column in reach could cover.
    const zone: Box = [
      x0 - REACH - wide,
      mid - REACH - tall,
      x1 + REACH + wide,
      mid + REACH + tall,
    ];
    const near = heads.filter((h) => overlaps(h, zone));
    const free = (b: Box): boolean =>
      b[0] >= 0 &&
      b[1] >= 0 &&
      b[2] <= 1920 &&
      b[3] <= 1080 &&
      taken.every((t) => !overlaps(b, t)) &&
      near.every((h) => !overlaps(b, h));
    for (const [side, reach] of tries) {
      for (const lift of fine ? FINE_LIFTS : LIFTS) {
        const top = Math.round(mid - TOP + PLATE_H / 2 - tall / 2 + lift);
        const at = side > 0 ? x1 + GAP + reach : x0 - GAP - reach - wide;
        const lines = members.map((m, k) =>
          onScreen(m.x, m.y, columnLeader(m, k, at, top, side, wide)),
        );
        if (lines.some((s) => Math.hypot(s[2] - s[0], s[3] - s[1]) > REACH)) continue;
        const boxes = members.map(
          (_, k): Box => [at, top + k * ROW, at + wide, top + k * ROW + PLATE_H],
        );
        if (!boxes.every(free)) continue;
        // Counting stops once this column can't beat the best so far.
        const g = moving ? glide(at, top, side) / GLIDE_PX : 0;
        const most = best ? best.cost + bestGlide - g : Number.POSITIVE_INFINITY;
        if (most <= 0) continue;
        let cost = 0;
        for (const b of boxes) {
          for (const l of leaders) if (crosses(l, b)) cost++;
          if (cost >= most) break;
        }
        for (let k = 0; k < lines.length && cost < most; k++) {
          const s = lines[k] as Segment;
          for (const t of taken) if (crosses(s, t)) cost++;
          for (let j = 0; j < boxes.length; j++) if (j !== k && crosses(s, boxes[j] as Box)) cost++;
        }
        if (cost >= most) continue;
        best = { at, top, side, cost };
        bestGlide = g;
        if (cost === 0 && !moving) break;
      }
      if (best?.cost === 0 && !moving) break;
    }
    return best;
  };
  const groups = bunches(left);
  groups.sort((a, b) => b.length - a.length || (a[0] as number) - (b[0] as number));
  for (const g of groups) column(g.map((i) => left[i] as Named));
  // Anyone still without a plate takes a spot beside their figure that covers nothing, though
  // its leader may cross a plate: a name with a crossing leader is better than none.
  const laid = new Set(out.map((p) => p.id));
  for (const n of left) {
    if (laid.has(n.id)) continue;
    for (const [dx, dy] of spots(n.w)) {
      if (!clear([n.x + dx, n.y + dy, n.x + dx + n.w, n.y + dy + PLATE_H], false)) continue;
      place(n, dx, dy, leaderOf(dx, dy, n.w));
      laid.add(n.id);
      break;
    }
  }
  // A plate shown last tick that found no spot now keeps the one it had, rather than going
  // for a tick and coming back.
  for (const n of left) {
    const was = held.get(n.id);
    if (laid.has(n.id) || !was) continue;
    taken.push(boxOf(n, was));
    out.push(was);
  }
  return out;
}

/**
 * The left of the `k`th plate in a column `wide` across at (at, top) on `side`. A column's plates
 * are flush on the edge toward the figures, so every leader starts on that edge and none starts
 * inside a wider plate's span.
 */
const columnX = (m: Named, at: number, side: number, wide: number): number =>
  side > 0 ? at : at + wide - m.w;

/** The leader from the `k`th plate of a column at (at, top) on `side` to its figure. */
function columnLeader(
  m: Named,
  k: number,
  at: number,
  top: number,
  side: number,
  wide: number,
): NonNullable<Plate["leader"]> {
  const near = side > 0 ? at : at + wide;
  const dy = top + k * ROW - m.y;
  return [near - m.x, dy + PLATE_H / 2, side > 0 ? 6 : -6, -34];
}
