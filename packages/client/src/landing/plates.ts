// Laying out name plates on the landing (the art brief on #753, "Plates"):
// beside the owner, to the right and then the left, the plate's middle level
// with the helm; a short leader only when the plate's near end is more than
// 10 px from the figure. Everyone gets a spot beside their own figure if one is
// free (#826); those left over share a column beside their bunch, ordered as
// the figures stand top to bottom, each plate with its own leader to its own
// figure, and anyone still left takes the nearest free spot with a leader, out
// to REACH.
//
// No two plates at rest cover each other at any frame (#874): each plate is
// laid against the box it sweeps over the tick, from its owner's feet now to
// its owner's feet at the end of the tick, so two plates clear of each other at
// the tick stay clear until the next. A citizen stepping off the deck or down
// the ramp jumps on screen at the hull's edge, so its plate needs room both
// where its feet start the tick and where they end it, and it gives way to the
// plates already there. A new plate keeps off every head and the corners, and
// its leader runs through no plate it can avoid.
//
// A plate is drawn at an offset from its owner's feet as drawn, and the offset
// runs smoothly from where the plate ended the last tick to where it ends this
// one (`Plate.draw`), so nothing jumps between ticks: a glide slides, and a
// column's plates move with the column rather than with their owners' steps.
// The one jump is a relocation's: a plate that must change spot as its owner
// steps off the deck jumps to its new spot as the figure does (`Plate.cut`),
// rather than sliding there from wherever the jump left it, often under a
// neighbour's name.
//
// A plate keeps its spot from one tick to the next while that spot is clear
// (#847), a column's plates keeping their places in it as a whole. A new spot
// needs MARGIN px clear of other plates and half that of other heads; a held
// one only needs to be clear of plates, so a neighbour's shuffle doesn't knock
// it off. A citizen walking under a held plate moves it only if it stays there
// HOLD ticks, and a leader crossing a held plate doesn't move it, since leaders
// are drawn under plates. A plate that must move glides there at most 24 px a
// tick, with its goal kept for it. It is drawn under the plates at rest, so a
// glide that passes one goes behind its name; a moving plate takes a spot it
// can reach without passing under a name where there is one. Besides a covered
// spot, a plate moves only to go back beside its owner from a column or a far
// spot, after 3 HOLD ticks where it is. A plate with no clear spot anywhere is
// left out, and once dropped it stays out for HOLD ticks so it doesn't blink.
// Pure, so the tests can check it.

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
/** A plate starts a move it doesn't have to make at most once in this many layouts, a second at ten a second. */
export const HOLD = 10;
/** The room a plate taking a new spot leaves round it; a held plate only needs to be clear. */
export const MARGIN = 4;
/** How far a held plate may reach into another citizen's helm before it moves off, of 16 px. */
export const HEAD_GIVE = 6;
/** The px of glide a moving column would trade for one leader crossing fewer. */
const GLIDE_PX = 100;
/** The px of glide a moving plate would trade for a path that passes under no other plate. */
const UNDER = 400;
/** The px of glide a moving plate would trade to stay beside its figure rather than go further out. */
const FAR_PX = 40;
/** The longest leader a plate may have, about four citizens across at 1920 (#844). */
export const REACH = 160;
/** How far a column is tried up and down from level with its bunch, nearest first. */
const LIFTS = [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5].map((k) => k * ROW);
/** The same in finer steps, out to REACH, for one plate the coarse steps found no clean spot for. */
const FINE_LIFTS = Array.from({ length: 23 }, (_, i) => (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 14);
/** The longest move in a tick a plate's box is swept over; a citizen walks well under it. */
const SWEEP_MOST = 2 * MOST_MOVE;
/** A glide's path is checked at boxes this many px apart. */
const PATH_STEP = 12;

export type Box = readonly [x0: number, y0: number, x1: number, y1: number];

/** A citizen to name: its feet on screen and its plate's width. */
export interface Named {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  /** Its feet on screen at the end of the tick, where it is walking to; (x, y) if left out. */
  readonly ex?: number;
  readonly ey?: number;
  /** Called (art.md, section 11): laid before the rest, so its plate is the last to find no room. */
  readonly first?: boolean;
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
  /** How far the column was drawn moving over the last tick, which the next layout moves it by. */
  readonly vx?: number;
  readonly vy?: number;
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
  /** Set on a plate laid in the wider search past the spots beside its figure. */
  readonly far?: true;
  /** Set on a spot over another citizen's helm, taken only when there was no other. */
  readonly rough?: true;
}

/** A plate as shown: where it is now, and the spot it sits in or is gliding to. */
export interface Plate extends Spot {
  readonly goal: Spot;
  /** Layouts since the plate last started a move, or since it was first shown or left out. */
  readonly since: number;
  readonly gliding: boolean;
  /** Its owner's feet at this layout, and where they were to be at the end of the tick. */
  readonly fx: number;
  readonly fy: number;
  readonly tx: number;
  readonly ty: number;
  /** Named but given no spot: not drawn, and not tried again for HOLD layouts unless called. */
  readonly hidden?: true;
  /** Layouts in a row a held plate has lain over another citizen's helm; it moves off at HOLD. */
  readonly over?: number;
  /**
   * Where it is drawn over the tick, when that isn't (dx, dy) throughout: its offset from its
   * owner's feet as drawn at the start of the tick and at the end, drawn in between in step with
   * the tick. A glide moves smoothly this way, and a plate in a column keeps to the column rather
   * than to its owner's walk.
   */
  readonly draw?: readonly [x0: number, y0: number, x1: number, y1: number];
  /**
   * Set when its owner relocates and the plate changes spot with it: drawn at `draw`'s first
   * offset while the feet are where they start and at its second once they have jumped, so the
   * plate jumps with its figure rather than sliding from where the jump left it.
   */
  readonly cut?: true;
}

/**
 * Where a plate is drawn `f` of the way through the tick, as an offset from its owner's feet as
 * drawn then; `landed` says whether a relocating owner's feet have jumped yet.
 */
export const drawnAt = (p: Plate, f: number, landed = f >= 0.5): [number, number] => {
  if (!p.draw) return [p.dx, p.dy];
  const [x0, y0, x1, y1] = p.draw;
  if (p.cut) return landed ? [x1, y1] : [x0, y0];
  const t = Math.max(0, Math.min(1, f));
  return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
};

/** A spot chosen for a plate, and what it costs a moving plate to get there. */
interface Pick {
  readonly dx: number;
  readonly dy: number;
  readonly leader: Plate["leader"];
  readonly cost: number;
}

/** A citizen's head and helm on screen, from its feet. */
export const headOf = (x: number, y: number): Box => [x - 8, y - 42, x + 8, y - 26];

const overlaps = (a: Box, b: Box): boolean =>
  a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

const grow = (b: Box, m: number): Box => [b[0] - m, b[1] - m, b[2] + m, b[3] + m];

/** A plate's box at its owner's feet now, at offset (dx, dy). */
const boxAt = (n: Named, dx: number, dy: number, w = n.w): Box => [
  n.x + dx,
  n.y + dy,
  n.x + dx + w,
  n.y + dy + PLATE_H,
];

/**
 * Whether its owner moves more than SWEEP_MOST px on screen over the tick: a step down the ramp
 * or off the deck's edge, where the feet jump as they cross the hull's edge.
 */
export const relocates = (n: Named): boolean =>
  Math.hypot((n.ex ?? n.x) - n.x, (n.ey ?? n.y) - n.y) > SWEEP_MOST;

/** A plate's box with its owner's feet at (x, y), swept by (mx, my). */
const sweep = (
  x: number,
  y: number,
  mx: number,
  my: number,
  dx: number,
  dy: number,
  w: number,
): Box => [
  x + dx + Math.min(0, mx),
  y + dy + Math.min(0, my),
  x + dx + w + Math.max(0, mx),
  y + dy + PLATE_H + Math.max(0, my),
];

/**
 * The boxes a plate at offset (dx, dy) covers over the tick as it follows its owner from its feet
 * now to its feet at the end of the tick: one box, swept along the walk. For a relocation the feet
 * jump at the hull's edge partway through the tick, so the plate is drawn near where they are now
 * and then near where they end up, and those are its two boxes, each swept by the walk across. A
 * box swept over the whole jump would leave such a plate nowhere to go.
 */
export const sweptBoxes = (n: Named, dx: number, dy: number, w = n.w): Box[] => {
  const ex = n.ex ?? n.x;
  const ey = n.ey ?? n.y;
  const mx = ex - n.x;
  const my = ey - n.y;
  if (!relocates(n)) return [sweep(n.x, n.y, mx, my, dx, dy, w)];
  const across = Math.abs(mx) <= SWEEP_MOST ? mx : 0;
  return [sweep(n.x, n.y, across, 0, dx, dy, w), sweep(ex, ey, -across, 0, dx, dy, w)];
};

/** The boxes a laid plate covers over the tick as it is drawn (see `Plate.draw`). */
export const drawnBoxes = (n: Named, p: Plate): Box[] => {
  if (p.cut && p.draw) {
    const [start] = sweptBoxes(n, p.draw[0], p.draw[1], p.w);
    const [, end] = sweptBoxes(n, p.draw[2], p.draw[3], p.w);
    return [start as Box, end as Box];
  }
  if (!p.draw || relocates(n)) return sweptBoxes(n, p.dx, p.dy, p.w);
  const [x0, y0, x1, y1] = p.draw;
  const mx = (n.ex ?? n.x) + x1 - (n.x + x0);
  const my = (n.ey ?? n.y) + y1 - (n.y + y0);
  return [sweep(n.x, n.y, mx, my, x0, y0, p.w)];
};

/** Where a plate at offset (dx, dy) stands still this tick: by the feet now, and for a relocation also by where they end up. */
const stillAt = (n: Named, dx: number, dy: number, w = n.w): Box[] =>
  relocates(n)
    ? [boxAt(n, dx, dy, w), sweep(n.ex ?? n.x, n.ey ?? n.y, 0, 0, dx, dy, w)]
    : [boxAt(n, dx, dy, w)];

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

const length = (l: NonNullable<Plate["leader"]>): number => Math.hypot(l[2] - l[0], l[3] - l[1]);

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

/**
 * The wider set of spots, with a leader, for a plate that found no room beside its figure or in
 * a column: rows from four above the helm to three below, out to the sides in steps of 30 px,
 * nearest first. Those whose leader would pass REACH are skipped where they are tried.
 */
function farSpots(w: number): [number, number][] {
  const out: [number, number, number][] = [];
  for (let out_ = 0; out_ <= 150; out_ += 30)
    for (let k = -5; k <= 4; k++) {
      const dy = -TOP + k * ROW;
      for (const dx of [GAP + 14 + out_, -GAP - 14 - out_ - w])
        out.push([dx, dy, Math.hypot(out_ + 14, k * ROW)]);
    }
  out.sort((a, b) => a[2] - b[2]);
  return out.map(([dx, dy]) => [dx, dy]);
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
  // follows the deck and the camera but not one member walking off: by as much as it was drawn
  // moving over the last tick, worked out then, so it doesn't jump when the set named changes.
  // On top of that, how far the members' feet are from where they were to end the tick: the
  // camera's pan between layouts, which moves everything alike.
  const sx: number[] = [];
  const sy: number[] = [];
  const px: number[] = [];
  const py: number[] = [];
  for (const id of c.members) {
    const m = now.get(id);
    const was = held.get(id);
    if (!m || !was) continue;
    sx.push(m.x - was.fx);
    sy.push(m.y - was.fy);
    px.push(m.x - (was.tx ?? was.fx));
    py.push(m.y - (was.ty ?? was.fy));
  }
  const ax = c.ax + (c.vx === undefined ? median(sx) : c.vx + median(px));
  const ay = c.ay + (c.vy === undefined ? median(sy) : c.vy + median(py));
  const x = ax + c.cx;
  const y = ay + c.cy;
  const near = c.side > 0 ? x : x + g.w;
  const leader = [near - n.x, y - n.y + PLATE_H / 2, c.side > 0 ? 6 : -6, -34] as const;
  // An owner wandering from the column past REACH has its plate glide from the column to a spot
  // nearer (the layout moves a plate whose leader is past REACH).
  return { ...g, dx: x - n.x, dy: y - n.y, leader, col: { ...c, ax, ay } };
}

/** The boxes a plate's box passes through gliding from one offset to another, PATH_STEP px apart. */
function path(n: Named, from: readonly [number, number], dx: number, dy: number): Box[] {
  const far = Math.hypot(dx - from[0], dy - from[1]);
  const steps = Math.max(1, Math.ceil(far / PATH_STEP));
  const out: Box[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    out.push(...stillAt(n, from[0] + (dx - from[0]) * t, from[1] + (dy - from[1]) * t));
  }
  return out;
}

/**
 * Lays plates out for `named`, keeping clear of `heads` (every helm on screen, the owners' too,
 * and the corners) and of one another. `held` is last tick's layout by id. Returns a plate for
 * everyone named; one marked `hidden` found no room and is not drawn.
 */
export function layPlates(
  named: readonly Named[],
  heads: readonly Box[],
  held: ReadonlyMap<number, Plate>,
): Plate[] {
  const now = new Map(named.map((n) => [n.id, n]));
  // What is laid this tick: the box each plate sweeps over the tick, the path and goal of each
  // glide, and every leader.
  const taken: Box[] = [];
  // The boxes along each glide's way from where it is to its goal.
  const passing: Box[] = [];
  const leaders: Segment[] = [];
  const out: Plate[] = [];
  const done = new Set<number>();
  /**
   * How far a column of these citizens is drawn moving over the tick: the median of their steps,
   * as `follow` moves it at the next layout.
   */
  const driftOf = (ids: readonly number[]): [number, number] => {
    const sx: number[] = [];
    const sy: number[] = [];
    for (const id of ids) {
      const m = now.get(id);
      if (!m) continue;
      sx.push((m.ex ?? m.x) - m.x);
      sy.push((m.ey ?? m.y) - m.y);
    }
    return sx.length ? [median(sx), median(sy)] : [0, 0];
  };
  /**
   * A spot's offset from its owner's feet as drawn at the end of the tick: the same, but for a
   * plate in a column, which moves with the column, by the median step of its members, rather
   * than with its owner, so it doesn't follow its owner a step and snap back to the column at the
   * next layout.
   */
  const endOf = (n: Named, s: Spot): [number, number] => {
    if (!s.col || relocates(n)) return [s.dx, s.dy];
    const [mx, my] = driftOf(s.col.members);
    return [s.dx - ((n.ex ?? n.x) - n.x) + mx, s.dy - ((n.ey ?? n.y) - n.y) + my];
  };
  /** The boxes a plate in spot `s` covers over the tick: one in a column moves with the column. */
  const boxesOf = (n: Named, s: Spot): Box[] => {
    if (!s.col || relocates(n)) return sweptBoxes(n, s.dx, s.dy, s.w);
    const [mx, my] = driftOf(s.col.members);
    return [sweep(n.x, n.y, mx, my, s.dx, s.dy, s.w)];
  };

  const onFrame = (b: Box): boolean => b[0] >= 0 && b[1] >= 0 && b[2] <= 1920 && b[3] <= 1080;
  const offHeads = (b: Box): boolean => heads.every((h) => !overlaps(b, h));
  /**
   * Off its owner's head, which a plate beside it abuts, and `m` px clear of every other head (a
   * negative `m` lets it overlap them by that much).
   */
  const clearOfHeads = (n: Named, b: Box, m: number): boolean => {
    const own = headOf(n.x, n.y);
    const g = grow(b, m);
    return heads.every((h) => {
      const mine = h[0] === own[0] && h[1] === own[1] && h[2] === own[2] && h[3] === own[3];
      return !overlaps(mine ? b : g, h);
    });
  };
  const offTaken = (b: Box, m: number): boolean => {
    const g = grow(b, m);
    return taken.every((t) => !overlaps(g, t));
  };
  /** Off the paths of the glides laid so far, which a new spot keeps clear of. */
  const offPaths = (b: Box): boolean => passing.every((t) => !overlaps(b, t));
  const uncrossed = (b: Box): boolean => leaders.every((l) => !crosses(l, b));
  const leads = (n: Named, l: Plate["leader"]): boolean => {
    if (!l) return true;
    const s = onScreen(n.x, n.y, l);
    return taken.every((t) => !crosses(s, t));
  };
  /**
   * Whether a plate may take a new spot at (dx, dy) this tick: `m` px clear of the plates laid so
   * far, half that clear of other heads, and off the glides' paths.
   */
  const fits = (n: Named, dx: number, dy: number, l: Plate["leader"], m: number, w = n.w) => {
    return (
      sweptBoxes(n, dx, dy, w).every(
        (b) => onFrame(b) && offTaken(b, m) && offPaths(b) && uncrossed(b),
      ) &&
      stillAt(n, dx, dy, w).every((b) => clearOfHeads(n, b, m / 2)) &&
      leads(n, l)
    );
  };
  /**
   * Whether a held spot still holds: on screen and clear of the plates kept so far. A leader
   * crossing it, or its leader crossing a plate, doesn't move it: leaders are drawn under the
   * plates.
   */
  const holds = (n: Named, s: Spot): boolean =>
    boxesOf(n, s).every((b) => onFrame(b) && offTaken(b, 0));
  /** Whether a spot lies more than HEAD_GIVE px into another citizen's helm, or on its owner's. */
  const onHead = (n: Named, s: Spot): boolean =>
    !stillAt(n, s.dx, s.dy, s.w).every((b) => clearOfHeads(n, b, -HEAD_GIVE));
  const feet = (n: Named) => ({ fx: n.x, fy: n.y, tx: n.ex ?? n.x, ty: n.ey ?? n.y });
  /** A spot with, for a column, how far the column is drawn moving this tick, for `follow`. */
  const withDrift = (n: Named, s: Spot): Spot => {
    if (!s.col || relocates(n)) return s;
    const [vx, vy] = driftOf(s.col.members);
    return { ...s, col: { ...s.col, vx, vy } };
  };
  /** Whether a plate was drawn last tick. */
  const shown = (id: number): boolean => {
    const p = held.get(id);
    return !!p && !p.hidden;
  };
  /** Lays a plate resting at its goal, drawn as `endOf` says. */
  const rest = (n: Named, spot: Spot, since: number, over = spot.rough ? 1 : 0): void => {
    const goal = withDrift(n, spot);
    taken.push(...boxesOf(n, goal));
    if (goal.leader) leaders.push(onScreen(n.x, n.y, goal.leader));
    const [x1, y1] = endOf(n, goal);
    const still = Math.abs(x1 - goal.dx) + Math.abs(y1 - goal.dy) <= 0.01;
    const draw: Plate["draw"] = still ? undefined : [goal.dx, goal.dy, x1, y1];
    out.push({
      ...goal,
      goal,
      since,
      gliding: false,
      ...feet(n),
      ...(over ? { over } : {}),
      ...(draw ? { draw } : {}),
    });
    done.add(n.id);
  };
  /**
   * Lays a plate gliding from `from` toward its goal: a step of at most MOST_MOVE this tick, with
   * its goal kept for it. Gliding plates are drawn under those at rest, so a glide that passes a
   * plate goes behind its name.
   */
  const glide = (n: Named, from: readonly [number, number], spot: Spot, since: number): void => {
    const goal = withDrift(n, spot);
    const far = Math.hypot(goal.dx - from[0], goal.dy - from[1]);
    // Within a pixel it is there: a glide into a moving column otherwise never quite arrives.
    if (far <= 1) {
      rest(n, goal, since);
      return;
    }
    if (relocates(n)) {
      // Its figure jumps at the hull's edge this tick: the plate is drawn where it was until the
      // feet jump, then at its goal, which is clear where the feet land.
      const [start] = sweptBoxes(n, from[0], from[1], n.w);
      const [, end] = sweptBoxes(n, goal.dx, goal.dy, goal.w);
      taken.push(start as Box, end as Box);
      if (goal.leader) leaders.push(onScreen(n.x, n.y, goal.leader));
      const draw = [from[0], from[1], goal.dx, goal.dy] as const;
      out.push({ ...goal, goal, since, gliding: false, draw, cut: true, ...feet(n) });
      done.add(n.id);
      return;
    }
    if (far <= MOST_MOVE) {
      // The last step: it reaches its goal this tick, drawn sliding the rest of the way.
      taken.push(...boxesOf(n, goal));
      for (const b of path(n, from, goal.dx, goal.dy)) passing.push(b);
      if (goal.leader) leaders.push(onScreen(n.x, n.y, goal.leader));
      const draw = [from[0], from[1], ...endOf(n, goal)] as const;
      out.push({ ...goal, goal, since, gliding: true, draw, ...feet(n) });
      done.add(n.id);
      return;
    }
    const k = MOST_MOVE / far;
    const dx = from[0] + (goal.dx - from[0]) * k;
    const dy = from[1] + (goal.dy - from[1]) * k;
    taken.push(...boxesOf(n, goal));
    for (const b of path(n, from, goal.dx, goal.dy)) passing.push(b);
    const leader = leaderOf(dx, dy, n.w);
    if (leader) leaders.push(onScreen(n.x, n.y, leader));
    // Drawn sliding from where it was to this tick's step over the tick.
    const draw = [from[0], from[1], dx, dy] as const;
    out.push({ id: n.id, dx, dy, w: n.w, leader, goal, since, gliding: true, draw, ...feet(n) });
    done.add(n.id);
  };
  /** Whether a glide from `from` to (dx, dy) passes under no plate laid so far. */
  const open = (n: Named, from: readonly [number, number], dx: number, dy: number): boolean =>
    path(n, from, dx, dy).every((b) => offTaken(b, 0));

  // Last tick's spot first, while it is clear, on screen, keeps its leader within REACH and clear
  // of the plates kept before it, and isn't crossed by their leaders, so plates don't move as
  // figures shuffle (#847). Plates at rest go first, those that moved most recently first among
  // them, so in a clash the plate that has been still the longest is the one that moves, and none
  // moves twice within HOLD ticks unless both sides of a clash moved within it. Gliding plates
  // come last: one whose goal is taken turns for another spot from where it is.
  const order = [...named].sort((a, b) => a.id - b.id);
  const rank = (n: Named): number => {
    const p = held.get(n.id);
    if (!p || p.hidden) return Number.POSITIVE_INFINITY;
    // A plate whose owner relocates gives way to those already there, as a glide does.
    return p.gliding || relocates(n) ? Number.MAX_SAFE_INTEGER : p.since;
  };
  const before = new Map<number, Spot>();
  for (const n of order) {
    const p = held.get(n.id);
    if (p && !p.hidden) before.set(n.id, follow(p, n, now, held));
  }
  // A plate in a column or a far spot goes back beside its owner, once it may move again, when
  // there is a spot there that no one else's plate holds or crosses, so it can't flip back the
  // next tick.
  const besideFree = (n: Named): boolean => {
    const others = order.filter((m) => m.id !== n.id && before.has(m.id));
    const boxes = others.flatMap((m) => boxesOf(m, before.get(m.id) as Spot));
    const lines = others.flatMap((m) => {
      const l = (before.get(m.id) as Spot).leader;
      return l ? [onScreen(m.x, m.y, l)] : [];
    });
    return spots(n.w).some(([dx, dy]) => {
      const bs = sweptBoxes(n, dx, dy);
      if (!bs.every(onFrame) || !stillAt(n, dx, dy).every(offHeads)) return false;
      // Twice the room a new spot needs, so a sway of a pixel or two doesn't send it back.
      const gs = bs.map((b) => grow(b, 2 * MARGIN));
      if (boxes.some((o) => gs.some((g) => overlaps(g, o)))) return false;
      if (lines.some((l) => bs.some((b) => crosses(l, b)))) return false;
      const l = leaderOf(dx, dy, n.w);
      return !l || !boxes.some((o) => crosses(onScreen(n.x, n.y, l), o));
    });
  };
  /** Where a plate that has to move starts from: where it is drawn now. */
  const from = new Map<number, readonly [number, number]>();
  for (const n of [...order].sort((a, b) => rank(a) - rank(b) || a.id - b.id)) {
    const p = held.get(n.id);
    const goal = before.get(n.id);
    if (!p || !goal || p.w !== n.w) continue;
    const since = p.since + 1;
    const settled = !p.gliding && p.since + 1 >= 3 * HOLD;
    // From where it is drawn now: a glide from where it was drawn as the last tick ended (its
    // step, or for a last step into a column, where the column took it), a resting plate from its
    // spot as followed.
    const drawnEnd = drawnAt(p, 1);
    const move = () => from.set(n.id, p.gliding ? drawnEnd : [goal.dx, goal.dy]);
    // A column's plate whose owner steps off the deck goes with its owner, not the column.
    if ((goal.leader && length(goal.leader) > REACH) || (goal.col && relocates(n))) {
      move();
      continue;
    }
    if (p.gliding) {
      // Goes on toward its goal while the goal is still clear.
      if (holds(n, goal) && (goal.rough || !onHead(n, goal))) glide(n, drawnEnd, goal, since);
      else move();
      continue;
    }
    if ((goal.column || goal.far) && settled && besideFree(n)) {
      move();
      continue;
    }
    if (!holds(n, goal)) {
      move();
      continue;
    }
    // A citizen walking under a plate doesn't move it; one that stays there a second does.
    const over = onHead(n, goal) ? (p.over ?? 0) + 1 : 0;
    if (over >= HOLD) move();
    else rest(n, goal, since, over);
  }

  /**
   * The best of `tries` for a plate, or null: the first that fits for a new plate; for one moving
   * from a spot, the nearest that fits, a glide that would pass under a plate weighed as UNDER px
   * further.
   */
  const pick = (
    n: Named,
    tries: readonly [number, number][],
    leaderAt: (dx: number, dy: number) => Plate["leader"],
  ): Pick | null => {
    const was = from.get(n.id);
    let best: Pick | null = null;
    for (let i = 0; i < tries.length; i++) {
      const [dx, dy] = tries[i] as [number, number];
      const leader = leaderAt(dx, dy);
      if (leader && length(leader) > REACH) continue;
      // Order breaks ties, so a plate takes the first of two spots as near as each other.
      const base = i * 0.01;
      if (!was) {
        if (fits(n, dx, dy, leader, MARGIN)) return { dx, dy, leader, cost: 0 };
        continue;
      }
      const far = Math.hypot(dx - was[0], dy - was[1]);
      if (far + base >= (best?.cost ?? Number.POSITIVE_INFINITY)) continue;
      if (!fits(n, dx, dy, leader, MARGIN)) continue;
      const cost = far + base + (open(n, was, dx, dy) ? 0 : UNDER);
      if (cost < (best?.cost ?? Number.POSITIVE_INFINITY)) best = { dx, dy, leader, cost };
    }
    return best;
  };
  const set = (n: Named, s: Omit<Pick, "cost">, extra: Partial<Spot>) => {
    const goal: Spot = { id: n.id, dx: s.dx, dy: s.dy, w: n.w, leader: s.leader, ...extra };
    const was = from.get(n.id);
    // Coming into view isn't a move: a plate just shown may move the next tick.
    if (was) glide(n, was, goal, 0);
    else rest(n, goal, shown(n.id) ? 0 : HOLD);
  };

  // Beside its own figure next, for everyone else: a plate there needs nothing to say whose it
  // is (#826). Called citizens go first, then those moving from a spot, then new ones.
  const waiting = (n: Named): boolean => {
    const p = held.get(n.id);
    return !n.first && !!p?.hidden && p.since + 1 < HOLD;
  };
  const turn = (n: Named): number => (n.first ? 0 : from.has(n.id) ? 1 : 2);
  const left: Named[] = [];
  for (const n of [...order].sort((a, b) => turn(a) - turn(b) || a.id - b.id)) {
    if (done.has(n.id) || waiting(n)) continue;
    const s = pick(n, spots(n.w), (dx, dy) => leaderOf(dx, dy, n.w));
    // A plate moving off a spot would rather take a spot further out, with a leader, than glide
    // under another plate's name to get beside its figure.
    if (s && s.cost >= UNDER) {
      const f = pick(n, farSpots(n.w), (dx, dy) => leaderOf(dx, dy, n.w));
      if (f && f.cost + FAR_PX < s.cost) {
        set(n, f, { far: true });
        continue;
      }
    }
    if (s) set(n, s, {});
    else left.push(n);
  }

  // Whoever found no room beside their figure goes in a column beside their bunch, each plate
  // with a leader of its own to its own figure, ordered top to bottom as the figures stand, so a
  // viewer can follow a name to its figure. No leader is longer than REACH: a bunch with no
  // column inside that reach is split in two along its longer side, each half with a column of
  // its own (#844). A column whose leaders cross plates is split in two if the halves name as
  // many with fewer crossings; a half from such a split isn't split again for crossings, though
  // a half from a split for reach may be. Past that a column is laid all the same, and the
  // plates are drawn over the leaders.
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
    // One alone with no column in reach takes the far spots below.
    if (!best) return members.length < 2 ? { cost: 0, missed: 1 } : halves(retry);
    const lay = (spot: { at: number; top: number; side: number; cost: number }) => {
      const { at, top, side } = spot;
      const ax = members.reduce((s, m) => s + m.x, 0) / members.length;
      const ay = members.reduce((s, m) => s + m.y, 0) / members.length;
      const ids = members.map((m) => m.id);
      const goals = members.map((m, k): Spot => {
        const x = columnX(m, at, side, wide);
        return {
          id: m.id,
          dx: x - m.x,
          dy: top + k * ROW - m.y,
          w: m.w,
          leader: columnLeader(m, k, at, top, side, wide),
          column: true,
          col: { ax, ay, cx: x - ax, cy: top + k * ROW - ay, side, members: ids },
        };
      });
      // A plate already shown glides into its place; a new one is set there.
      members.forEach((m, k) => {
        const g = goals[k] as Spot;
        const was = from.get(m.id);
        if (was) glide(m, was, g, 0);
        else rest(m, g, shown(m.id) ? 0 : HOLD);
      });
      return { cost: spot.cost, missed: 0 };
    };
    if (best.cost === 0 || members.length < 2 || !retry) return lay(best);
    const marks = [taken.length, leaders.length, out.length, passing.length] as const;
    const laidBefore = new Set(done);
    const tried = halves(false);
    if (tried.missed === 0 && tried.cost < best.cost) return tried;
    taken.length = marks[0];
    leaders.length = marks[1];
    out.length = marks[2];
    passing.length = marks[3];
    done.clear();
    for (const id of laidBefore) done.add(id);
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
    const starts = members.map((m) => {
      const was = from.get(m.id);
      return was ? ([m.x + was[0], m.y + was[1]] as const) : null;
    });
    const moving = starts.some((f) => f);
    const travel = (at: number, top: number, side: number): number =>
      members.reduce((s, m, k) => {
        const f = starts[k];
        return f ? s + Math.hypot(columnX(m, at, side, wide) - f[0], top + k * ROW - f[1]) : s;
      }, 0);
    // Only the heads and plates a column in reach could cover.
    const zone: Box = [
      x0 - REACH - wide - BUNCH,
      mid - REACH - tall - BUNCH,
      x1 + REACH + wide + BUNCH,
      mid + REACH + tall + BUNCH,
    ];
    const near = heads.filter((h) => overlaps(h, zone));
    const nearTaken = taken.filter((t) => overlaps(t, zone));
    const nearPaths = passing.filter((t) => overlaps(t, zone));
    // A column's plates are drawn moving with the column (see `rest`).
    const [mx, my] = driftOf(members.map((m) => m.id));
    const colBox = (m: Named, x: number, y: number): Box =>
      sweep(m.x, m.y, mx, my, x - m.x, y - m.y, m.w);
    const free = (m: Named, x: number, y: number): boolean => {
      const b = colBox(m, x, y);
      const g = grow(b, MARGIN);
      const still = boxAt(m, x - m.x, y - m.y);
      return (
        onFrame(b) &&
        nearTaken.every((t) => !overlaps(g, t)) &&
        nearPaths.every((t) => !overlaps(b, t)) &&
        near.every((h) => !overlaps(still, h))
      );
    };
    for (const [side, reach] of tries) {
      for (const lift of fine ? FINE_LIFTS : LIFTS) {
        const top = Math.round(mid - TOP + PLATE_H / 2 - tall / 2 + lift);
        const at = side > 0 ? x1 + GAP + reach : x0 - GAP - reach - wide;
        const lines = members.map((m, k) =>
          onScreen(m.x, m.y, columnLeader(m, k, at, top, side, wide)),
        );
        if (lines.some((s) => Math.hypot(s[2] - s[0], s[3] - s[1]) > REACH)) continue;
        if (!members.every((m, k) => free(m, columnX(m, at, side, wide), top + k * ROW))) continue;
        // The column's own plates must keep clear of each other.
        const each = members.map((m, k): Box[] => [
          colBox(m, columnX(m, at, side, wide), top + k * ROW),
        ]);
        let apart = true;
        for (let i = 0; i < each.length && apart; i++)
          for (let j = i + 1; j < each.length; j++)
            if ((each[i] as Box[]).some((a) => (each[j] as Box[]).some((b) => overlaps(a, b)))) {
              apart = false;
              break;
            }
        if (!apart) continue;
        const boxes = each.flat();
        // Counting stops once this column can't beat the best so far.
        const g = moving ? travel(at, top, side) / GLIDE_PX : 0;
        const most = best ? best.cost + bestGlide - g : Number.POSITIVE_INFINITY;
        if (most <= 0) continue;
        let cost = 0;
        for (const b of boxes) {
          for (const l of leaders) if (crosses(l, b)) cost++;
          if (cost >= most) break;
        }
        for (let k = 0; k < lines.length && cost < most; k++) {
          const s = lines[k] as Segment;
          for (const t of nearTaken) if (crosses(s, t)) cost++;
          for (let j = 0; j < each.length; j++)
            if (j !== k) for (const b of each[j] as Box[]) if (crosses(s, b)) cost++;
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
  // One stepping off the deck this tick isn't put in a column: its plate goes with it.
  const pack = left.filter((n) => !relocates(n));
  const groups = bunches(pack);
  groups.sort(
    (a, b) =>
      Number(b.some((i) => pack[i]?.first)) - Number(a.some((i) => pack[i]?.first)) ||
      b.length - a.length ||
      (a[0] as number) - (b[0] as number),
  );
  for (const g of groups) column(g.map((i) => pack[i] as Named));

  // Anyone still without a plate takes the nearest free spot of a wider set, with a leader. Failing
  // that, the first of the set clear of every plate, its leader crossing plates and the plate
  // over another's head if it must: a name over a helm, or with a leader under a plate, is better
  // than none. With no room even there, the plate is left out.
  for (const n of left) {
    if (done.has(n.id)) continue;
    const tries = farSpots(n.w);
    const strict = pick(n, tries, (dx, dy) => leaderOf(dx, dy, n.w));
    if (strict) {
      set(n, strict, { far: true });
      continue;
    }
    const free = (dx: number, dy: number, rough: boolean): boolean => {
      const l = leaderOf(dx, dy, n.w);
      if (l && length(l) > REACH) return false;
      const own = headOf(n.x, n.y);
      const heads = stillAt(n, dx, dy).every((s) => (rough ? !overlaps(s, own) : offHeads(s)));
      return heads && sweptBoxes(n, dx, dy).every((b) => onFrame(b) && offTaken(b, MARGIN));
    };
    const loose = tries.find(([dx, dy]) => free(dx, dy, false));
    const rough = loose ? undefined : tries.find(([dx, dy]) => free(dx, dy, true));
    const spot = loose ?? rough;
    if (spot) {
      const [dx, dy] = spot;
      set(
        n,
        { dx, dy, leader: leaderOf(dx, dy, n.w) },
        rough ? { far: true, rough: true } : { far: true },
      );
    }
  }

  // Named but placed nowhere: left out. One dropped after being shown is kept out for HOLD
  // layouts, so it doesn't blink; one never shown is tried again the next.
  for (const n of order) {
    if (done.has(n.id)) continue;
    const p = held.get(n.id);
    const since = p?.hidden ? p.since + 1 : shown(n.id) ? 0 : HOLD;
    const goal: Spot = { id: n.id, dx: 0, dy: 0, w: n.w, leader: null };
    out.push({ ...goal, goal, since, gliding: false, hidden: true, ...feet(n) });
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
