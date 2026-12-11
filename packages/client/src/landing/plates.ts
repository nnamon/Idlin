// Laying out name plates on the landing (the art brief on #753, "Plates"):
// beside the owner, to the right and then the left, the plate's middle level
// with the helm; a short leader only when the plate's near end is more than
// 10 px from the figure. Everyone gets a spot beside their own figure if one is
// free (#826); those left over share a column beside their bunch, ordered as
// the figures stand top to bottom, each plate with its own leader to its own
// figure, and anyone still left takes the nearest free spot with a leader, out
// to REACH, the 100 px art.md allows (#889).
//
// No plate lies over a citizen (#889): plates keep off every figure's whole
// box (`figureOf`), not only its helm, and a new plate with no clear spot is
// left out rather than laid over someone. A held plate that a figure comes to
// stand under moves off after OVER ticks, so a citizen walking past doesn't
// knock it; one shown last tick with no clear spot left may lie over figures
// for those OVER ticks rather than blink out. The walls (the hull while the
// deck's column is up, a den's lettering, the corner slips) no plate rests on.
//
// No two plates at rest cover each other at any frame (#874): each plate is
// laid against the box it sweeps over the tick, from its owner's feet now to
// its owner's feet at the end of the tick, so two plates clear of each other at
// the tick stay clear until the next. A citizen stepping off the deck or down
// the ramp jumps on screen at the hull's edge, so its plate needs room both
// where its feet start the tick and where they end it, and it gives way to the
// plates already there. A new plate keeps off every figure and the corners, and
// its leader runs through no plate it can avoid.
//
// A plate is drawn at an offset from its owner's feet as drawn, and the offset
// runs smoothly from where the plate ended the last tick to where it ends this
// one (`Plate.draw`), so nothing jumps between ticks: a glide slides, and a
// column's plates move with the column rather than with their owners' steps.
// Besides a lift (below), the one jump is a relocation's: a plate that must change spot as its owner
// steps off the deck jumps to its new spot as the figure does (`Plate.cut`),
// rather than sliding there from wherever the jump left it, often under a
// neighbour's name.
//
// On a landing the names of those aboard stand in one column beside the city
// (`Deck`, art.md section 11, #889). A plate in it, or gliding to or from it, is
// drawn from the column's anchor rather than from its owner's feet
// (`Plate.anchored`), so a figure's jump at the hull's edge doesn't move it.
// Names keep their order in the column, new names come after them, and the
// lines are filled from the top with no gap, so when someone leaves the names
// under them move up a line. Called names take a block of lines of their own,
// ordered so that no two of their leaders cross (`deckLines`, #908). A plate goes between the column and its figure by
// gliding, at most 24 px a tick, as any glide, when the trip is LIFT_PX or
// less; a longer trip, by any plate, is lifted: set at its goal at once,
// fading out where it was and in there over the tick (`Plate.lifted`). Where
// another plate is drawn over where it was in the first half of the tick, it
// is taken away there at once instead (`Plate.gone`, #917).
//
// A plate keeps its spot from one tick to the next while that spot is clear
// (#847), a column's plates keeping their places in it as a whole. A new spot
// needs MARGIN px clear of other plates and half that of other figures; a held
// one only needs to be clear of plates, so a neighbour's shuffle doesn't knock
// it off. A leader crossing a held plate doesn't move it, since leaders are
// drawn under plates. A plate that must move glides there at most 24 px a
// tick, with its goal kept for it, straight there or round one corner when
// that keeps it from passing under a plate. It is drawn under the plates at
// rest, so a glide that must pass one goes behind its name; a moving plate
// takes a spot it can reach without passing under a name where there is one,
// and the spot it is leaving stays its own while the rest are laid. Besides a covered
// spot, a plate moves only to go back beside its owner from a column or a far
// spot, after BACK ticks where it is. A plate
// with no clear spot anywhere is left out, and once dropped it stays out for
// HOLD ticks so it doesn't blink. Pure, so the tests can check it.

import { CAP_W, GAUGE_W, ICONS } from "./tag-state.ts";

/**
 * A plate's height as laid out: 20 px lettering on a 28 px plate (art.md, section 11). A called
 * plate is drawn 32 px tall, 2 px proud of this box at the top and bottom (`CALLED_PROUD`).
 */
export const PLATE_H = 28;
export const CALLED_PROUD = 2;
/** The gap between a plate and its figure, and between plates in a column. */
const GAP = 9;
/** Lines in a column are this far apart, leaving 4 px between plates. */
export const ROW = PLATE_H + 4;
/** Plates' tops sit this far above the feet, so the middle is level with the helm. */
const TOP = 30 + PLATE_H / 2;
/** A plate's hard shadow, this far east and south of it (art.md, section 1: light from the west). */
export const SHADOW_DX = 3;
export const SHADOW_DY = 2;
/** How far a column plate, its shadow included, keeps clear of a monster's drawn box. */
export const MONSTER_CLEAR = 6;
/** The most citizens called at once (art.md, section 11). */
export const MOST_CALLED = 6;
/** Leftover citizens within BUNCH px of one another share a column. */
export const BUNCH = 60;
/** Two in a bunch stay in it until they are this far apart (art.md, section 11). */
export const BUNCH_BREAK = 90;
/** How far a bunch's column stands from the bunch's outline, nearest first: 12 px, then further. */
const BUNCH_GAPS = [12, 30, 48, 66];
/** How far a column beside a bunch is tried up and down from level with its middle. */
const BUNCH_LIFTS = [0, -16, 16, -32, 32, -48, 48, -64, 64];
/** How far a column above or below a bunch is tried left and right of its middle. */
const BUNCH_SHIFTS = [0, -24, 24, -48, 48];
export const LEADER_FROM = 10;
export const MOST_MOVE = 24;
/** A plate starts a move it doesn't have to make at most once in this many layouts, a second at ten a second. */
export const HOLD = 10;
/** The room a plate taking a new spot leaves round it; a held plate only needs to be clear. */
export const MARGIN = 4;
/** Layouts in a row a held plate may lie over another citizen's figure before it moves off. */
export const OVER = HOLD;
/**
 * Layouts a plate that needs help waits after it was dropped before it is tried again: fewer
 * than HOLD, so its cap shows sooner, but enough that it can't blink in and out each layout.
 */
export const URGENT_HOLD = 3;
/**
 * Layouts in a row a held plate may hide a quarter or more of another citizen's figure before it
 * moves off: a tag never lies over a citizen (art.md, section 11), and a figure that has walked
 * that far under a plate is standing there, not passing.
 */
export const BURIED = 3;
/** Layouts a plate in a column or a far spot stays there before it may go back nearer its figure. */
const BACK = 2 * HOLD;
/** The px of glide a moving column would trade for one leader crossing fewer. */
const GLIDE_PX = 100;
/** The px of glide a moving plate would trade for a path that passes under no other plate. */
const UNDER = 400;
/** What a column whose plates would glide under another plate to reach it costs, in crossings. */
const UNDER_COST = 1000;
/** The px of glide a moving plate would trade to stay beside its figure rather than go further out. */
const FAR_PX = 40;
/** The longest leader a plate may have: art.md's "up to 100 px away" (#844, #889). */
export const REACH = 100;
/** How far past REACH a held plate's leader may stretch as its owner walks before the plate moves. */
export const STRETCH = 30;
/** How far a column is tried up and down from level with its bunch, nearest first. */
const LIFTS = [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5].map((k) => k * ROW);
/** The same in finer steps, out to REACH, for one plate the coarse steps found no clean spot for. */
const FINE_LIFTS = Array.from({ length: 23 }, (_, i) => (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 14);
/**
 * The longest trip a plate glides, about half a second at MOST_MOVE a tick. A longer one is
 * lifted: the plate is set at its goal at once, fading out where it was and in there over the
 * tick (art.md, section 11).
 */
export const LIFT_PX = 120;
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
  /**
   * Down, being aided, at risk or on the lift-off line (#938): laid next after the called, and
   * tried again the next layout when it finds no room, so its cap is the next to be shown.
   */
  readonly urgent?: true;
  /** Aboard on a landing, and named in the deck's column (`Deck`) rather than beside its figure. */
  readonly deck?: true;
}

/**
 * The column the names aboard stand in on a landing: its anchor on screen at the start of the
 * tick and at its end, the near top corner of its first line, on the edge toward the city.
 */
export interface Deck {
  readonly x: number;
  readonly y: number;
  readonly ex: number;
  readonly ey: number;
  /** 1 when the column stands east of the city, its plates flush left on the anchor; -1 west, flush right. */
  readonly side: 1 | -1;
  /**
   * Where the column's one leader meets the hull's rim on screen at the start of the tick, if it
   * has one: called names are ordered so that it crosses as few of their leaders as can be.
   */
  readonly rim?: readonly [number, number];
}

/** The top left of line `k` of the deck's column, for a plate `w` wide, from the anchor. */
export const lineAt = (deck: Deck, k: number, w: number): [number, number] => [
  deck.side > 0 ? 0 : -w,
  k * ROW,
];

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
  /** 1 if the column is right of its figures, -1 if left; for a bunch's, 2 above and -2 below. */
  readonly side: number;
  /** The ids of everyone laid in the column, for a bunch's in order of id. */
  readonly members: readonly number[];
  /** Set on a bunch's column, with one leader to the bunch's middle (#978). */
  readonly bunch?: true;
  /** For a bunch's column, layouts since who is in it last changed. */
  readonly age?: number;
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
  /** Set on a line of the deck's column: which line it is. */
  readonly slot?: number;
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
  /** Layouts in a row a held plate has lain over another citizen's figure; it moves off at OVER. */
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
  /**
   * Set on a plate in the deck's column or gliding to or from it: `draw` is its offset from the
   * column's anchor (`Deck`) as drawn, not from its owner's feet, and `span` is the box it sweeps
   * on screen over the tick.
   */
  readonly anchored?: true;
  /**
   * Set on an anchored plate that ends the tick at its goal beside its owner: from the next tick
   * it is drawn from its owner's feet again, at `goal`'s offset as `end` has it.
   */
  readonly arrives?: true;
  readonly end?: readonly [number, number];
  readonly span?: Box;
  /**
   * Set on a plate lifted this tick, a trip longer than LIFT_PX: where it was drawn as the last
   * tick ended, as an offset from its owner's feet as drawn, or with a third value of 1 from the
   * deck's anchor. It fades out there and in at its new spot over the tick.
   */
  readonly lifted?: readonly [number, number, 0 | 1];
  /**
   * Set on a lifted plate that another plate is drawn over where it was, over the first half of
   * the tick: it is taken away there at once rather than faded out under that plate, so no part
   * of it shows past the other's ends (#917). It still fades in at its new spot.
   */
  readonly gone?: true;
  /**
   * Set on a called name's plate in the deck's column: its place among the called names there,
   * and how many layouts the called names in the column have kept their order among themselves
   * (`deckOrder`). Names coming and going around them don't change that count.
   */
  readonly order?: readonly [rank: number, held: number];
  /** Set on a plate in the deck's column: how many layouts since it was last lifted. */
  readonly still?: number;
}

/**
 * Where a plate is drawn `f` of the way through the tick, as an offset from its owner's feet as
 * drawn then; `landed` says whether a relocating owner's feet have jumped yet. An anchored plate
 * is drawn from the deck's anchor instead (`placeAt`); one that arrives beside its owner gives
 * its offset there at the end of the tick.
 */
export const drawnAt = (p: Plate, f: number, landed = f >= 0.5): [number, number] => {
  if (p.anchored && p.arrives && p.end && f >= 1) return [p.end[0], p.end[1]];
  if (!p.draw) return [p.dx, p.dy];
  const [x0, y0, x1, y1] = p.draw;
  if (p.cut) return landed ? [x1, y1] : [x0, y0];
  const t = Math.max(0, Math.min(1, f));
  return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
};

/**
 * Where a plate's top left is drawn on screen `f` of the way through the tick, its owner's feet
 * drawn at `feet` and the deck's anchor at `anchor` then.
 */
export const placeAt = (
  p: Plate,
  f: number,
  feet: readonly [number, number],
  anchor: readonly [number, number] | null,
  landed = f >= 0.5,
): [number, number] => {
  if (p.anchored && p.draw && anchor) {
    const [x0, y0, x1, y1] = p.draw;
    const t = Math.max(0, Math.min(1, f));
    return [anchor[0] + x0 + (x1 - x0) * t, anchor[1] + y0 + (y1 - y0) * t];
  }
  const [dx, dy] = drawnAt(p, f, landed);
  return [feet[0] + dx, feet[1] + dy];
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

/**
 * A citizen's whole figure on screen, from its feet: 18 px across and 45 px tall, round the
 * figure as drawn at 40 px with its helm, so a plate beside it (GAP px out) just touches it.
 */
export const figureOf = (x: number, y: number): Box => [x - GAP, y - 44, x + GAP, y + 1];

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
  if (p.anchored && p.span) return [p.span];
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

/**
 * The box a lifted plate covers on screen as it fades out over the first half of the tick, or
 * null if it isn't lifted: from where it was as the tick starts to where it is drawn at the half,
 * following its owner's feet or, for one lifted from the deck's column, the column's anchor.
 */
const fadeBox = (n: Named, p: Plate, deck: Deck | null): Box | null => {
  const l = p.lifted;
  if (!l || (l[2] && !deck)) return null;
  // A relocating owner's feet jump at the half, as the plate finishes fading.
  const [x, y, ex, ey] =
    l[2] && deck
      ? [deck.x, deck.y, deck.ex, deck.ey]
      : relocates(n)
        ? [n.x, n.y, n.x, n.y]
        : [n.x, n.y, n.ex ?? n.x, n.ey ?? n.y];
  return sweep(x, y, (ex - x) / 2, (ey - y) / 2, l[0], l[1], p.w);
};

/**
 * The box a plate that isn't lifted is drawn over in the first half of the tick: from where it is
 * drawn as the tick starts to where it is at the half. One whose owner relocates takes the boxes
 * it covers over the whole tick.
 */
const halfBoxes = (n: Named, p: Plate, deck: Deck | null): Box[] => {
  if (relocates(n)) {
    // Its figure jumps at the hull's edge somewhere in the tick, so it counts as anywhere on
    // the way too, at the offset it starts the tick at (#978).
    const [x, y] = drawnAt(p, 0, false);
    const mx = (n.ex ?? n.x) - n.x;
    const my = (n.ey ?? n.y) - n.y;
    return [...drawnBoxes(n, p), sweep(n.x, n.y, mx, my, x, y, p.w)];
  }
  const at = (f: number): [number, number] =>
    placeAt(
      p,
      f,
      [n.x + ((n.ex ?? n.x) - n.x) * f, n.y + ((n.ey ?? n.y) - n.y) * f],
      deck ? [deck.x + (deck.ex - deck.x) * f, deck.y + (deck.ey - deck.y) * f] : null,
    );
  const [x0, y0] = at(0);
  const [x1, y1] = at(0.5);
  return [[Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1) + p.w, Math.max(y0, y1) + PLATE_H]];
};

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

/**
 * Bunches as art.md section 11 has them (#978): citizens whose feet are within BUNCH px of
 * another's, chained, where two already in one bunch last layout (the same key in `prev`) stay
 * linked out to BUNCH_BREAK px. Groups of indices into `named`, singles included.
 */
export function bunchGroups(
  named: readonly Named[],
  prev: ReadonlyMap<number, string> = new Map(),
): number[][] {
  const parent = named.map((_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i] as number] as number;
    return i;
  };
  for (let i = 0; i < named.length; i++)
    for (let j = i + 1; j < named.length; j++) {
      const a = named[i] as Named;
      const b = named[j] as Named;
      const was = prev.get(a.id);
      const reach = was !== undefined && was === prev.get(b.id) ? BUNCH_BREAK : BUNCH;
      if (Math.hypot(a.x - b.x, a.y - b.y) <= reach) parent[root(i)] = root(j);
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
 * Which line of a bunch's column of `count` carries its one leader: the middle one beside the
 * bunch, the bottom one above it, the top one below it.
 */
export const lineOfLeader = (count: number, side: number): number =>
  side === 2 ? count - 1 : side === -2 ? 0 : (count - 1) >> 1;

/**
 * The one leader of a bunch's column, carried by the plate in spot `s` of `n`: from the middle
 * of that plate's edge toward the bunch to the bunch's middle, as offsets from `n`'s feet.
 */
export function bunchLeader(
  n: Named,
  s: { readonly dx: number; readonly dy: number; readonly w: number },
  side: number,
  middle: readonly [number, number],
): NonNullable<Plate["leader"]> {
  const [x0, y0] =
    side === 1
      ? [s.dx, s.dy + PLATE_H / 2]
      : side === -1
        ? [s.dx + s.w, s.dy + PLATE_H / 2]
        : side === 2
          ? [s.dx + s.w / 2, s.dy + PLATE_H]
          : [s.dx + s.w / 2, s.dy];
  // A wide bunch's middle can be further than REACH: the leader then stops REACH into it.
  const tx = middle[0] - n.x - x0;
  const ty = middle[1] - n.y - y0;
  const k = Math.min(1, REACH / Math.max(1e-9, Math.hypot(tx, ty)));
  return [x0, y0, x0 + tx * k, y0 + ty * k];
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
    if (!m || !was || Math.hypot(m.x - was.fx, m.y - was.fy) > SWEEP_MOST) continue;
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

/**
 * A plate of last tick at width `w`, which a cap coming or going or a call has changed: it keeps
 * its near end, the end its tab is at, where it was, and grows or shrinks at the far end
 * (#938). So a held plate keeps its spot rather than being laid afresh.
 */
export function resize(p: Plate, w: number, deck: { readonly side: 1 | -1 } | null): Plate {
  const d = w - p.w;
  const left = tabOnLeft(p, deck);
  const sx = left ? 0 : -d;
  const spot = <S extends Spot>(s: S): S => ({
    ...s,
    w,
    dx: s.dx + sx,
    ...(s.col ? { col: { ...s.col, cx: s.col.cx + sx } } : {}),
  });
  const s = p.span;
  return {
    ...spot(p),
    goal: spot(p.goal),
    ...(p.draw ? { draw: [p.draw[0] + sx, p.draw[1], p.draw[2] + sx, p.draw[3]] as const } : {}),
    ...(p.lifted ? { lifted: [p.lifted[0] + sx, p.lifted[1], p.lifted[2]] as const } : {}),
    ...(p.end ? { end: [p.end[0] + sx, p.end[1]] as const } : {}),
    ...(s
      ? { span: (left ? [s[0], s[1], s[2] + d, s[3]] : [s[0] - d, s[1], s[2], s[3]]) as Box }
      : {}),
  };
}

/** Last tick's plates, each named one whose width has changed brought to its new width (`resize`). */
function resized(
  held: ReadonlyMap<number, Plate>,
  named: readonly Named[],
  deck: Deck | null,
): ReadonlyMap<number, Plate> {
  let out: Map<number, Plate> | null = null;
  for (const n of named) {
    const p = held.get(n.id);
    if (!p || p.w === n.w) continue;
    out ??= new Map(held);
    out.set(n.id, resize(p, n.w, deck));
  }
  return out ?? held;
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
 * Lays plates out for `named`, keeping clear of `heads` (every citizen's figure on screen as
 * `figureOf` has it, the owners' too, and the corners) and of one another. `held` is last tick's
 * layout by id, and `deck` the column for those named aboard, if there is one this tick. `walls`
 * are boxes among `heads` that no plate stays over, even one held there: the hull, a den's
 * lettering, the corner slips. `frame` is the frame's width and height in pixels (#977); no plate
 * goes outside it. Returns a plate for everyone named; one marked `hidden` found no room and is
 * not drawn.
 */
export function layPlates(
  named: readonly Named[],
  heads: readonly Box[],
  lastTick: ReadonlyMap<number, Plate>,
  deck: Deck | null = null,
  walls: readonly Box[] = [],
  frame: readonly [number, number] = [1920, 1080],
): Plate[] {
  const held = resized(lastTick, named, deck);
  const now = new Map(named.map((n) => [n.id, n]));
  // What is laid this tick: the box each plate sweeps over the tick, the path and goal of each
  // glide, and every leader.
  const taken: Box[] = [];
  // The boxes along each glide's way from where it is to its goal.
  const passing: Box[] = [];
  // Where each plate that has to move this tick is now, by owner, kept from new plates.
  const leaving: [number, Box[]][] = [];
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
      // A member jumping at the hull's edge doesn't carry the column with it.
      if (!m || relocates(m)) continue;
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

  const onFrame = (b: Box): boolean =>
    b[0] >= 0 && b[1] >= 0 && b[2] <= frame[0] && b[3] <= frame[1];
  const offHeads = (b: Box): boolean => heads.every((h) => !overlaps(b, h));
  /**
   * Off its owner's figure, which a plate beside it abuts, and `m` px clear of every other figure
   * and box.
   */
  const clearOfHeads = (n: Named, b: Box, m: number): boolean => {
    const own = figureOf(n.x, n.y);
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
  /** Off the spots that plates other than `id`'s are leaving this tick. */
  const offLeaving = (id: number, b: Box): boolean =>
    leaving.every(([o, bs]) => o === id || bs.every((t) => !overlaps(b, t)));
  const leads = (n: Named, l: Plate["leader"]): boolean => {
    if (!l) return true;
    const s = onScreen(n.x, n.y, l);
    return taken.every((t) => !crosses(s, t));
  };
  /**
   * Whether a plate may take a new spot at (dx, dy) this tick: `m` px clear of the plates laid so
   * far, half that clear of other heads, and off the glides' paths and the spots others are
   * leaving.
   */
  const fits = (n: Named, dx: number, dy: number, l: Plate["leader"], m: number, w = n.w) => {
    return (
      sweptBoxes(n, dx, dy, w).every(
        (b) => onFrame(b) && offTaken(b, m) && offPaths(b) && uncrossed(b) && offLeaving(n.id, b),
      ) &&
      stillAt(n, dx, dy, w).every((b) => clearOfHeads(n, b, m / 2)) &&
      leads(n, l)
    );
  };
  /**
   * Whether a held spot still holds: on screen, off the walls and clear of the plates kept so
   * far. A leader crossing it, or its leader crossing a plate, doesn't move it: leaders are drawn
   * under the plates.
   */
  const holds = (n: Named, s: Spot): boolean =>
    boxesOf(n, s).every((b) => onFrame(b) && offTaken(b, 0) && walls.every((w) => !overlaps(b, w)));
  /** Whether a spot lies over another citizen's figure, or its owner's. */
  const onHead = (n: Named, s: Spot): boolean =>
    !stillAt(n, s.dx, s.dy, s.w).every((b) => clearOfHeads(n, b, 0));
  /** Whether a plate at (dx, dy) hides a quarter or more of another citizen's figure. */
  const buries = (n: Named, dx: number, dy: number, w = n.w): boolean => {
    const own = figureOf(n.x, n.y);
    return stillAt(n, dx, dy, w).some((b) =>
      heads.some((h) => {
        if (h[2] - h[0] !== own[2] - own[0] || h[3] - h[1] !== own[3] - own[1]) return false;
        if (h[0] === own[0] && h[1] === own[1]) return false;
        const ix = Math.min(b[2], h[2]) - Math.max(b[0], h[0]);
        const iy = Math.min(b[3], h[3]) - Math.max(b[1], h[1]);
        return ix > 0 && iy > 0 && 4 * ix * iy >= (h[2] - h[0]) * (h[3] - h[1]);
      }),
    );
  };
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
  const rest = (n: Named, spot: Spot, since: number, over = 0, lifted?: Plate["lifted"]): void => {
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
      ...(lifted ? { lifted } : {}),
    });
    done.add(n.id);
  };
  /**
   * Where each plate leaving the deck's column starts the tick, as an offset from the column's
   * anchor: it glides from there in the anchor's frame (`anchoredGlide`) until it arrives beside
   * its owner.
   */
  const fromDeck = new Map<number, readonly [number, number]>();
  /** The box on screen a plate sweeps gliding over the tick from anchor offset `a` to `b`. */
  const spanOf = (w: number, a: readonly [number, number], b: readonly [number, number]): Box => {
    const d = deck as Deck;
    const x0 = d.x + a[0];
    const y0 = d.y + a[1];
    const x1 = d.ex + b[0];
    const y1 = d.ey + b[1];
    return [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1) + w, Math.max(y0, y1) + PLATE_H];
  };
  /**
   * Lays a plate gliding in the deck anchor's frame from `a` (its offset from the anchor as the
   * tick starts) toward `goal`, a spot beside its owner, at most MOST_MOVE this tick. It aims at
   * where the spot will be at the end of the tick, and arrives once that is within MOST_MOVE and
   * its owner isn't jumping at the hull's edge.
   */
  const anchoredGlide = (n: Named, a: readonly [number, number], spot: Spot, since: number) => {
    const d = deck as Deck;
    const goal = withDrift(n, spot);
    const [gx, gy] = endOf(n, goal);
    const tx = (n.ex ?? n.x) + gx - d.ex;
    const ty = (n.ey ?? n.y) + gy - d.ey;
    const far = Math.hypot(tx - a[0], ty - a[1]);
    if (far > LIFT_PX) {
      // Too far to glide: set beside its owner at once.
      rest(n, goal, 0, onHead(n, goal) ? 1 : 0, [a[0], a[1], 1]);
      return;
    }
    taken.push(...boxesOf(n, goal));
    if (far <= MOST_MOVE && !relocates(n)) {
      if (goal.leader) leaders.push(onScreen(n.x, n.y, goal.leader));
      out.push({
        ...goal,
        goal,
        since,
        gliding: true,
        draw: [a[0], a[1], tx, ty],
        anchored: true,
        arrives: true,
        end: [gx, gy],
        span: spanOf(n.w, a, [tx, ty]),
        ...feet(n),
      });
      done.add(n.id);
      return;
    }
    const k = Math.min(1, MOST_MOVE / far);
    const bx = a[0] + (tx - a[0]) * k;
    const by = a[1] + (ty - a[1]) * k;
    // Its offset from its owner's feet as the tick starts, where it is drawn then.
    const dx = d.x + a[0] - n.x;
    const dy = d.y + a[1] - n.y;
    // Its leader shows once it is within REACH, so a name crossing the city doesn't draw a line
    // across the hull.
    const near = leaderOf(dx, dy, n.w);
    const leader = near && length(near) <= REACH ? near : null;
    if (leader) leaders.push(onScreen(n.x, n.y, leader));
    out.push({
      id: n.id,
      dx,
      dy,
      w: n.w,
      leader,
      goal,
      since,
      gliding: true,
      draw: [a[0], a[1], bx, by],
      anchored: true,
      span: spanOf(n.w, a, [bx, by]),
      ...feet(n),
    });
    done.add(n.id);
  };
  /** How many of a straight glide's PATH_STEP steps from `from` to (dx, dy) pass under a plate. */
  const under = (n: Named, from: readonly [number, number], dx: number, dy: number): number =>
    path(n, from, dx, dy).filter((b) => !offTaken(b, 0)).length;
  /**
   * Where a glide from `from` to (dx, dy) heads first, and how many of its steps pass under the
   * plates laid so far: straight there, or round one corner (across then down, or down then
   * across) when that passes under fewer. A plate that starts its glide touching another can't
   * help its first steps, but takes the way that leaves soonest.
   */
  const route = (
    n: Named,
    from: readonly [number, number],
    dx: number,
    dy: number,
  ): { via: readonly [number, number]; under: number } => {
    let best = { via: [dx, dy] as readonly [number, number], under: under(n, from, dx, dy) };
    for (const c of [
      [dx, from[1]],
      [from[0], dy],
    ] as const) {
      if (best.under === 0) break;
      const k = under(n, from, c[0], c[1]) + under(n, c, dx, dy);
      if (k === 0) best = { via: c, under: k };
    }
    return best;
  };
  /** Whether a glide from `from` to (dx, dy) can pass under no plate laid so far. */
  const open = (n: Named, from: readonly [number, number], dx: number, dy: number): boolean =>
    route(n, from, dx, dy).under === 0;
  /**
   * Lays a plate gliding from `from` toward its goal: a step of at most MOST_MOVE this tick, with
   * its goal kept for it, straight or round a corner so it passes under no plate where it can.
   * Gliding plates are drawn under those at rest, so a glide that must pass a plate goes behind
   * its name. One leaving the deck's column glides in the anchor's frame.
   */
  const glide = (n: Named, from: readonly [number, number], spot: Spot, since: number): void => {
    const a = fromDeck.get(n.id);
    if (a) {
      anchoredGlide(n, a, spot, since);
      return;
    }
    const goal = withDrift(n, spot);
    const far = Math.hypot(goal.dx - from[0], goal.dy - from[1]);
    // Within a pixel it is there: a glide into a moving column otherwise never quite arrives.
    if (far <= 1) {
      // A figure that has come to stand on its goal while it glided counts from here (OVER).
      rest(n, goal, since, onHead(n, goal) ? 1 : 0);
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
      // Where the feet land it may lie over a figure, from the last resort below (OVER).
      const landed = sweep(n.ex ?? n.x, n.ey ?? n.y, 0, 0, goal.dx, goal.dy, goal.w);
      const over = clearOfHeads(n, landed, 0) ? {} : { over: 1 };
      out.push({ ...goal, goal, since, gliding: false, draw, cut: true, ...over, ...feet(n) });
      done.add(n.id);
      return;
    }
    if (far > LIFT_PX) {
      // Too far to glide: set at its goal at once.
      rest(n, goal, 0, onHead(n, goal) ? 1 : 0, [from[0], from[1], 0]);
      return;
    }
    const { via } = route(n, from, goal.dx, goal.dy);
    const corner = via[0] !== goal.dx || via[1] !== goal.dy;
    const passes = corner
      ? [...path(n, from, via[0], via[1]), ...path(n, via, goal.dx, goal.dy)]
      : path(n, from, goal.dx, goal.dy);
    if (!corner && far <= MOST_MOVE) {
      // The last step: it reaches its goal this tick, drawn sliding the rest of the way.
      taken.push(...boxesOf(n, goal));
      for (const b of passes) passing.push(b);
      if (goal.leader) leaders.push(onScreen(n.x, n.y, goal.leader));
      const draw = [from[0], from[1], ...endOf(n, goal)] as const;
      out.push({ ...goal, goal, since, gliding: true, draw, ...feet(n) });
      done.add(n.id);
      return;
    }
    const to = Math.hypot(via[0] - from[0], via[1] - from[1]);
    const k = Math.min(1, MOST_MOVE / to);
    const dx = from[0] + (via[0] - from[0]) * k;
    const dy = from[1] + (via[1] - from[1]) * k;
    taken.push(...boxesOf(n, goal));
    for (const b of passes) passing.push(b);
    // On its way into a bunch's column a plate has no leader: the column has one, to the bunch.
    // One gliding out of a column far from its figure gets its own once it is within reach.
    const line = goal.col?.bunch ? null : leaderOf(dx, dy, n.w);
    const leader = line && length(line) <= REACH + STRETCH ? line : null;
    if (leader) leaders.push(onScreen(n.x, n.y, leader));
    // Drawn sliding from where it was to this tick's step over the tick.
    const draw = [from[0], from[1], dx, dy] as const;
    out.push({ id: n.id, dx, dy, w: n.w, leader, goal, since, gliding: true, draw, ...feet(n) });
    done.add(n.id);
  };

  // The deck's column first, where art.md puts it, so the other plates keep off its lines. Each
  // name keeps its line while it is in the column, and a new one takes the first free line, the
  // called first. A plate that was beside its figure glides to its line in the anchor's frame,
  // so its owner's jump at the hull's edge as it boards doesn't move it; a new one is set there.
  const deckBoxes: Box[] = [];
  if (deck) {
    // Those already in the column keep their order in it, and new names come after them; the
    // called take a block of lines of their own (`deckLines`). The lines are filled from the top
    // with no gap, so when a name leaves, the names under it move up a line.
    const members = deckLines(
      named.filter((n) => n.deck),
      held,
      deck,
    );
    const lines = new Map(members.map((n, k) => [n.id, k]));
    const slotOf = (id: number): number | undefined => {
      const p = held.get(id);
      return p && !p.hidden && p.anchored ? p.slot : undefined;
    };
    // The plates that keep their place among the names in the column last tick, and only shift
    // as names come and go above them: the longest run of them still in last tick's order, those
    // whose call began or ended this tick counting half, and those lifted within the last HOLD
    // layouts double, so they are the ones that keep still.
    const olders = members.filter((n) => slotOf(n.id) !== undefined);
    const ids = olders.map((n) => n.id);
    const olds = ids.map((id) => slotOf(id) as number);
    const weight = olders.map((n) => {
      const p = held.get(n.id);
      return (!!n.first === !!p?.order ? 2 : 1) * ((p?.still ?? HOLD) < HOLD ? 2 : 1);
    });
    const run = weight.map((w) => ({ len: w, prev: -1 }));
    olds.forEach((s, i) => {
      for (let j = 0; j < i; j++) {
        const len = (run[j]?.len ?? 0) + (weight[i] as number);
        if ((olds[j] as number) < s && len > (run[i]?.len ?? 0)) run[i] = { len, prev: j };
      }
    });
    const stay = new Set<number>();
    let last = run.reduce((m, r, k) => (r.len > (run[m]?.len ?? 0) ? k : m), 0);
    while (last >= 0 && run[last]) {
      stay.add(ids[last] as number);
      last = run[last]?.prev ?? -1;
    }
    // Each called name's place among the called, and how long it has kept its place in the
    // column. Names coming, going or being called around it don't count; one called before it
    // going under it or the other way round, or the block changing side past it, starts the count
    // again (`deckOrder`).
    const calledIds = members.filter((n) => n.first).map((n) => n.id);
    const before = calledIds.filter((id) => slotOf(id) !== undefined && held.get(id)?.order);
    const orderOf = (n: Named): readonly [number, number] => {
      const rank = calledIds.indexOf(n.id);
      const was = slotOf(n.id);
      const count = held.get(n.id)?.order?.[1];
      if (was === undefined || count === undefined || !stay.has(n.id)) return [rank, 0];
      const k = lines.get(n.id) as number;
      const turned = before.some(
        (id) => id !== n.id && (slotOf(id) as number) < was !== (lines.get(id) as number) < k,
      );
      return [rank, turned ? 0 : count + 1];
    };
    // Where each starts the tick, from the anchor: an anchored plate where it ended the last
    // tick, and one beside its figure where it was drawn then.
    const startOf = (n: Named, s: readonly [number, number]): readonly [number, number] => {
      const p = held.get(n.id);
      if (!p || p.hidden) return s;
      // A call changes a plate's width: one in a flush-right column keeps its right edge.
      if (p.anchored && !p.arrives && p.draw)
        return [p.draw[2] + (deck.side > 0 ? 0 : p.w - n.w), p.draw[3]];
      if (p.w !== n.w) return s;
      const [ox, oy] =
        p.gliding || p.anchored ? drawnAt(p, 1) : ((g) => [g.dx, g.dy])(follow(p, n, now, held));
      return [n.x + (ox as number) - deck.x, n.y + (oy as number) - deck.y];
    };
    const trips = members.map((n) => {
      const s = lineAt(deck, lines.get(n.id) as number, n.w);
      return { n, s, a: startOf(n, s) };
    });
    const moves = (t: (typeof trips)[number]): boolean =>
      Math.hypot(t.s[0] - t.a[0], t.s[1] - t.a[1]) > 1;
    const pathOf = (t: (typeof trips)[number]): Box => [
      Math.min(t.a[0], t.s[0]),
      Math.min(t.a[1], t.s[1]),
      Math.max(t.a[0], t.s[0]) + t.n.w,
      Math.max(t.a[1], t.s[1]) + PLATE_H,
    ];
    const lineOf = (t: (typeof trips)[number]): Box => [
      t.s[0],
      t.s[1],
      t.s[0] + t.n.w,
      t.s[1] + PLATE_H,
    ];
    // A trip of more than LIFT_PX is lifted: the plate is set on its line at once, fading out
    // where it was and in on the line over the tick. When one is, or when a glide would pass
    // over a line that keeps its name or takes a new one, every plate changing its place in the
    // column this tick is lifted with it, so no name is set on a line another is still leaving.
    // Plates that only shift up or down as names come and go glide, keeping their spacing,
    // unless a name is set this tick on a line they have yet to pass; so a name is lifted when
    // its place in the order changes, and seldom otherwise.
    const liftAll = trips.some((t) => {
      if (!moves(t)) return false;
      if (Math.hypot(t.s[0] - t.a[0], t.s[1] - t.a[1]) > LIFT_PX) return true;
      return trips.some((o) => o !== t && !moves(o) && overlaps(pathOf(t), lineOf(o)));
    });
    const lift = new Set(
      trips
        .filter((t) => {
          const far = Math.hypot(t.s[0] - t.a[0], t.s[1] - t.a[1]);
          // One changing its place in the order with more than a line to go would pass over
          // lines others have reached by the next tick, so it is lifted at once.
          const across = slotOf(t.n.id) !== undefined && !stay.has(t.n.id) && far > ROW + 1;
          return far > 1 && ((liftAll && !stay.has(t.n.id)) || far > LIFT_PX || across);
        })
        .map((t) => t.n.id),
    );
    // A plate moving between lines of the column moves a line a tick, so a name lifted onto the line it leaves,
    // which shows there only in the second half of the tick, finds it clear by the tick's end.
    const stepOf = (t: (typeof trips)[number]): number =>
      slotOf(t.n.id) !== undefined ? ROW : MOST_MOVE;
    const endOf = (t: (typeof trips)[number]): Box => {
      const far = Math.hypot(t.s[0] - t.a[0], t.s[1] - t.a[1]);
      const k1 = far <= stepOf(t) ? 1 : stepOf(t) / far;
      const x = t.a[0] + (t.s[0] - t.a[0]) * k1;
      const y = t.a[1] + (t.s[1] - t.a[1]) * k1;
      return [x, y, x + t.n.w, y + PLATE_H];
    };
    const tickOf = (t: (typeof trips)[number]): Box => {
      const e = endOf(t);
      return [
        Math.min(t.a[0], e[0]),
        Math.min(t.a[1], e[1]),
        Math.max(t.a[0] + t.n.w, e[2]),
        Math.max(t.a[1] + PLATE_H, e[3]),
      ];
    };
    // A name not drawn last tick is set on its line whole; where a plate is still leaving that
    // line this tick, it waits, not drawn, for a tick or two until the line is clear.
    const fresh = (t: (typeof trips)[number]): boolean => {
      const p = held.get(t.n.id);
      return !p || !!p.hidden;
    };
    // One lifted within the last HOLD layouts isn't lifted again for a name lifted onto a line it
    // is gliding through: that name waits, not drawn, until the line is clear.
    const recent = (t: (typeof trips)[number]): boolean => {
      const p = held.get(t.n.id);
      return !!p && !p.hidden && (p.still ?? HOLD) < HOLD;
    };
    const wait = new Set<number>();
    for (let grew = true; grew; ) {
      grew = false;
      for (const t of trips) {
        if (lift.has(t.n.id) || wait.has(t.n.id) || !moves(t)) continue;
        // Lifted with a name lifted onto a line it is still on at the tick's end or has yet to
        // pass, or set whole on one it crosses this tick.
        const e = endOf(t);
        const g = lineOf(t);
        const rest: Box = [
          Math.min(e[0], g[0]),
          Math.min(e[1], g[1]),
          Math.max(e[2], g[2]),
          Math.max(e[3], g[3]),
        ];
        const onto = trips.filter((o) => o !== t && lift.has(o.n.id) && overlaps(rest, lineOf(o)));
        const crosses = trips.some(
          (o) => o !== t && !moves(o) && !fresh(o) && overlaps(tickOf(t), lineOf(o)),
        );
        if (onto.length && !crosses && recent(t)) {
          for (const o of onto) {
            lift.delete(o.n.id);
            wait.add(o.n.id);
          }
          grew = true;
        } else if (onto.length || crosses) {
          lift.add(t.n.id);
          grew = true;
        }
      }
    }
    for (const t of trips) {
      const { n, s, a: start } = t;
      const k = lines.get(n.id) as number;
      const p = held.get(n.id);
      let a = start;
      let far = Math.hypot(s[0] - a[0], s[1] - a[1]);
      const lifted: Plate["lifted"] = lift.has(n.id) ? [a[0], a[1], 1] : undefined;
      if (lifted) {
        a = s;
        far = 0;
      }
      const k1 = far <= stepOf(t) ? 1 : stepOf(t) / far;
      const b: [number, number] =
        far <= 1 ? [s[0], s[1]] : [a[0] + (s[0] - a[0]) * k1, a[1] + (s[1] - a[1]) * k1];
      const at = (q: readonly [number, number]): [number, number] => [
        deck.x + q[0] - n.x,
        deck.y + q[1] - n.y,
      ];
      // A called citizen aboard keeps a leader of its own to its head; the rest share the
      // column's one leader to the hull's rim, which the page draws.
      const near = (q: readonly [number, number]): Plate["leader"] => {
        if (!n.first) return null;
        const [qx, qy] = at(q);
        return [qx + (deck.side > 0 ? 0 : n.w), qy + PLATE_H / 2, deck.side > 0 ? 6 : -6, -34];
      };
      const [gx, gy] = at(s);
      const goal: Spot = { id: n.id, dx: gx, dy: gy, w: n.w, leader: near(s), slot: k };
      const line = spanOf(n.w, s, s);
      taken.push(line);
      deckBoxes.push(line);
      const leaving = (o: (typeof trips)[number]) =>
        o !== t &&
        moves(o) &&
        !lift.has(o.n.id) &&
        !wait.has(o.n.id) &&
        overlaps(pathOf(o), lineOf(t));
      if (wait.has(n.id) || (fresh(t) && trips.some(leaving))) {
        out.push({ ...goal, goal, since: HOLD, gliding: false, hidden: true, ...feet(n) });
        done.add(n.id);
        continue;
      }
      const moving = far > 1;
      const [dx, dy] = at(a);
      const leader = near(a);
      if (leader) leaders.push(onScreen(n.x, n.y, leader));
      out.push({
        id: n.id,
        dx,
        dy,
        w: n.w,
        leader,
        goal,
        since:
          !p || p.hidden
            ? HOLD
            : lifted || (moving && !(p.anchored && p.gliding))
              ? 0
              : p.since + 1,
        gliding: moving,
        draw: [a[0], a[1], b[0], b[1]],
        anchored: true,
        slot: k,
        span: spanOf(n.w, a, b),
        ...(n.first ? { order: orderOf(n) } : {}),
        still: lifted ? 0 : (p && !p.hidden ? (p.still ?? HOLD) : HOLD) + 1,
        ...(lifted ? { lifted } : {}),
        ...feet(n),
      });
      done.add(n.id);
    }
  }

  // A bunch of three or more out is named in one column beside it (art.md, section 11, #978):
  // the names flush on the edge toward the bunch, in the order the figures stand from the top
  // down, 12 px from the bunch's outline on the right, the left, above or below, at the first
  // place clear, and one leader from the column to the middle of the bunch. A called citizen
  // keeps its own tag and is left out, and so is one whose plate was left out under HOLD layouts
  // ago (`waiting`, below). A bunch forms at BUNCH px, breaks at BUNCH_BREAK, and changes who is
  // in it at most once in HOLD layouts. Who is in a bunch is settled here; the columns are laid
  // once the called and those needing help have their spots (`layBunches`).
  const waiting = (n: Named): boolean => {
    const p = held.get(n.id);
    return !n.first && !!p?.hidden && p.since + 1 < (n.urgent ? URGENT_HOLD : HOLD);
  };
  /** The ids of everyone whose plate goes in a bunch's column this layout. */
  const bunched = new Set<number>();
  let layBunches = (_holding: boolean): void => {};
  {
    // One that needs help keeps its own tag too, laid next after the called (#938), so its cap
    // is beside its figure.
    const eligible = named.filter(
      (n) => !n.deck && !done.has(n.id) && !relocates(n) && !waiting(n) && !n.urgent,
    );
    const prevKey = new Map<number, string>();
    const prevAge = new Map<string, number>();
    for (const n of eligible) {
      const p = held.get(n.id);
      const c = p && !p.hidden ? p.goal.col : undefined;
      if (!c?.bunch) continue;
      const k = c.members.join(",");
      prevKey.set(n.id, k);
      prevAge.set(k, c.age ?? 0);
    }
    const byId = new Map(eligible.map((n) => [n.id, n]));
    /**
     * Where a column for `members` goes beside a bunch with this outline and middle: the left of
     * each line, the top line, and the side (1 right, -1 left, 2 above, -2 below), or null when
     * no place out to 66 px from the outline is clear of plates, figures and the walls. Of the
     * clear places, the first whose leader is within REACH and crosses no plate; failing that,
     * the clear place whose leader crosses fewest.
     */
    const bunchSpot = (
      members: readonly Named[],
      outline: Box,
      middle: readonly [number, number],
      was: { side: number; at: number; top: number } | null,
      only: boolean,
    ): { xs: number[]; top: number; side: number } | null => {
      const wide = Math.max(...members.map((m) => m.w));
      const tall = members.length * ROW - (ROW - PLATE_H);
      const [mx, my] = driftOf(members.map((m) => m.id));
      // Where the column stood, first, so a name joining or leaving doesn't move the rest.
      const tries: { side: number; at: number; top: number }[] = was
        ? [{ ...was, at: was.side === -1 ? was.at - wide : was.at }]
        : [];
      for (const gap of only ? [] : BUNCH_GAPS) {
        for (const side of [1, -1])
          for (const lift of BUNCH_LIFTS) {
            const top = Math.round(middle[1] - tall / 2 + lift);
            tries.push({ side, at: side > 0 ? outline[2] + gap : outline[0] - gap - wide, top });
          }
        for (const side of [2, -2])
          for (const shift of BUNCH_SHIFTS)
            tries.push({
              side,
              at: Math.round(middle[0] - wide / 2 + shift),
              top: side > 0 ? outline[1] - gap - tall : outline[3] + gap,
            });
      }
      let best: { xs: number[]; top: number; side: number; cost: number } | null = null;
      for (const t of tries) {
        const xs = members.map((m) => (t.side === -1 ? t.at + wide - m.w : t.at));
        const clear = members.every((m, k) => {
          const x = xs[k] as number;
          const y = t.top + k * ROW;
          const b = sweep(m.x, m.y, mx, my, x - m.x, y - m.y, m.w);
          const still = grow(boxAt(m, x - m.x, y - m.y), MARGIN / 2);
          return (
            onFrame(b) &&
            offTaken(b, MARGIN) &&
            offPaths(b) &&
            offLeaving(m.id, b) &&
            heads.every((h) => !overlaps(still, h))
          );
        });
        if (!clear) continue;
        const k = lineOfLeader(members.length, t.side);
        const n = members[k] as Named;
        const s: Spot = {
          id: n.id,
          dx: (xs[k] as number) - n.x,
          dy: t.top + k * ROW - n.y,
          w: n.w,
          leader: null,
        };
        const seg = onScreen(n.x, n.y, bunchLeader(n, s, t.side, middle));
        // A place whose leader stops short of the bunch's middle is taken only past the others.
        const short = Math.hypot(middle[0] - seg[0], middle[1] - seg[1]) > REACH + 0.5;
        const cost = taken.filter((b) => crosses(seg, b)).length + (short ? 0.5 : 0);
        if (cost === 0) return { xs, top: t.top, side: t.side };
        if (!best || cost < best.cost) best = { xs, top: t.top, side: t.side, cost };
      }
      return best;
    };
    let groups = bunchGroups(eligible, prevKey).map((g) => g.map((i) => (eligible[i] as Named).id));
    // A column whose names changed under HOLD layouts ago keeps them while they are all still
    // out and uncalled; the bunches it takes them from are bunches only if three are left.
    const kept: number[][] = [];
    for (const [k, age] of prevAge) {
      if (age + 1 >= HOLD) continue;
      const ids = k.split(",").map(Number);
      if (!ids.every((id) => byId.has(id) && !byId.get(id)?.first)) continue;
      groups = groups.map((g) => g.filter((id) => !ids.includes(id)));
      kept.push(ids);
    }
    groups = groups.filter((g) => g.length >= 3);
    const loose = (g: readonly number[]) => g.filter((id) => !byId.get(id)?.first);
    const sorted = [...groups.map(loose), ...kept]
      .map((g) => [...g].sort((a, b) => a - b))
      .filter((g) => g.length >= 2)
      .sort((a, b) => b.length - a.length || Math.min(...a) - Math.min(...b));
    groups = [...groups, ...kept];
    // Every figure in a bunch, the called included, makes its outline.
    const outlineOf = (ids: readonly number[]): Box => {
      const bs = ids.map((id) => {
        const n = byId.get(id) as Named;
        return figureOf(n.x, n.y);
      });
      return [
        Math.min(...bs.map((b) => b[0])),
        Math.min(...bs.map((b) => b[1])),
        Math.max(...bs.map((b) => b[2])),
        Math.max(...bs.map((b) => b[3])),
      ];
    };
    const whole = new Map<string, number[]>();
    for (const g of groups) {
      const key = g
        .filter((id) => !byId.get(id)?.first)
        .sort((a, b) => a - b)
        .join(",");
      if (key) whole.set(key, g);
    }
    for (const ids of sorted) for (const id of ids) bunched.add(id);
    /**
     * Keeps `sub`, names of last tick's column `old`, on the lines they had in it, following the
     * column, when every one of them still holds and none has lain over a figure for OVER
     * layouts. False, laying nothing, when they don't.
     */
    const hold = (sub: readonly Named[], old: string, mid: readonly [number, number]): boolean => {
      const spots = sub.map((n) => follow(held.get(n.id) as Plate, n, now, held));
      const overs = sub.map((n, k) => {
        const s = spots[k] as Spot;
        return onHead(n, s) ? (held.get(n.id)?.over ?? 0) + 1 : 0;
      });
      if (!sub.every((n, k) => holds(n, spots[k] as Spot)) || overs.some((o) => o >= OVER))
        return false;
      const ids = sub.map((n) => n.id).sort((a, b) => a - b);
      const age = ids.join(",") === old ? (prevAge.get(old) ?? 0) + 1 : 0;
      const side = (spots[0] as Spot).col?.side ?? 1;
      // The leader goes on the middle line of those left, counted down the column.
      const down = sub
        .map((_, k) => k)
        .sort(
          (a, b) =>
            (spots[a] as Spot).dy +
            (sub[a] as Named).y -
            ((spots[b] as Spot).dy + (sub[b] as Named).y),
        );
      const lead = down[lineOfLeader(sub.length, side)];
      sub.forEach((n, k) => {
        const s = spots[k] as Spot;
        const leader = k === lead ? bunchLeader(n, s, side, mid) : null;
        const p = held.get(n.id) as Plate;
        const col = { ...(s.col as Column), members: ids, age };
        if (p.gliding) glide(n, drawnAt(p, 1), { ...s, leader, col }, p.since + 1);
        else rest(n, { ...s, leader, col }, p.since + 1, overs[k]);
      });
      return true;
    };
    // Laid twice: first, before any other held plate, the columns that stay where they were, so
    // a plate whose owner walks into a column's place moves rather than the column; then, once
    // the called and those needing help have theirs, the columns that have to move or are new.
    const laid = new Set<string>();
    layBunches = (holding) => {
      for (const ids of sorted) {
        const key = ids.join(",");
        if (laid.has(key)) continue;
        const members = ids
          .map((id) => byId.get(id) as Named)
          .sort((a, b) => a.y - b.y || a.x - b.x || a.id - b.id);
        const outline = outlineOf(whole.get(key) ?? ids);
        const mid: [number, number] = [
          (outline[0] + outline[2]) / 2,
          (outline[1] + outline[3]) / 2,
        ];
        const same = members.every((n) => prevKey.get(n.id) === key);
        // Held: each plate follows the column, and the column stays while its plates hold.
        if (same && hold(members, key, mid)) {
          laid.add(key);
          continue;
        }
        if (holding) continue;
        // Where each member's plate is now stays its own while the rest are laid, as for any plate
        // that has to move.
        const wereAt = members.map((n): readonly [number, number] | null => {
          const p = held.get(n.id);
          if (!p || p.hidden || (p.anchored && !p.arrives)) return null;
          return p.gliding
            ? drawnAt(p, 1)
            : ((g) => [g.dx, g.dy] as const)(follow(p, n, now, held));
        });
        members.forEach((n, k) => {
          const w = wereAt[k];
          if (w) leaving.push([n.id, stillAt(n, w[0], w[1])]);
        });
        /** Lays the members of `members` not in `kept` as anyone's, from where they are. */
        const free = (kept: ReadonlySet<number>): void =>
          members.forEach((n, k) => {
            if (kept.has(n.id)) return;
            bunched.delete(n.id);
            const w = wereAt[k];
            if (w) from.set(n.id, w);
          });
        // The column most of them were in, as it has followed them: its near edge and top line.
        const counts = new Map<string, number>();
        for (const n of members) {
          const k = prevKey.get(n.id);
          if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
        }
        const old = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0];
        const olds = members.filter((n) => old && prevKey.get(n.id) === old);
        let was: { side: number; at: number; top: number } | null = null;
        if (olds.length) {
          const spots = olds.map((n) => follow(held.get(n.id) as Plate, n, now, held));
          const c = (spots[0] as Spot).col as Column;
          const xs = spots.map((s) => (s.col?.ax ?? 0) + (s.col?.cx ?? 0));
          const tops = spots.map((s) => (s.col?.ay ?? 0) + (s.col?.cy ?? 0));
          const at =
            c.side === -1
              ? Math.max(...spots.map((s, k) => (xs[k] as number) + s.w))
              : Math.min(...xs);
          was = { side: c.side, at, top: Math.min(...tops) };
        }
        // The column where it stood, with the names it has now; failing that, those of its names
        // still in the bunch on the lines they had, three or more, the rest named as anyone's
        // until it may change again; failing that, the first place clear.
        let at =
          was && olds.length * 2 > members.length
            ? bunchSpot(members, outline, mid, was, true)
            : null;
        if (!at && old && olds.length >= 3 && hold(olds, old, mid)) {
          free(new Set(olds.map((n) => n.id)));
          continue;
        }
        at ??= bunchSpot(members, outline, mid, null, false);
        if (!at) {
          free(new Set());
          continue;
        }
        const age = same ? (prevAge.get(key) ?? 0) + 1 : 0;
        const ax = members.reduce((s, m) => s + m.x, 0) / members.length;
        const ay = members.reduce((s, m) => s + m.y, 0) / members.length;
        const lead = lineOfLeader(members.length, at.side);
        members.forEach((n, k) => {
          const x = at.xs[k] as number;
          const y = at.top + k * ROW;
          const s0: Spot = { id: n.id, dx: x - n.x, dy: y - n.y, w: n.w, leader: null };
          const goal: Spot = {
            ...s0,
            leader: k === lead ? bunchLeader(n, s0, at.side, mid) : null,
            column: true,
            col: { ax, ay, cx: x - ax, cy: y - ay, side: at.side, members: ids, bunch: true, age },
          };
          const p = held.get(n.id);
          if (!p || p.hidden) {
            rest(n, goal, HOLD);
            return;
          }
          const was: readonly [number, number] =
            p.anchored && p.draw
              ? deck
                ? [deck.x + p.draw[2] - n.x, deck.y + p.draw[3] - n.y]
                : [goal.dx, goal.dy]
              : p.gliding
                ? drawnAt(p, 1)
                : ((g) => [g.dx, g.dy] as const)(follow(p, n, now, held));
          // A name that keeps its line as the column is laid again hasn't moved.
          const kept = !p.gliding && Math.hypot(goal.dx - was[0], goal.dy - was[1]) <= 1;
          glide(n, was, goal, kept ? p.since + 1 : 0);
        });
      }
    };
  }

  // Last tick's spot first, while it is clear, on screen, keeps its leader within REACH and clear
  // of the plates kept before it, and isn't crossed by their leaders, so plates don't move as
  // figures shuffle (#847). Plates at rest go first, those that moved most recently first among
  // them, so in a clash the plate that has been still the longest is the one that moves, and none
  // moves twice within HOLD ticks unless both sides of a clash moved within it. Gliding plates
  // come last: one whose goal is taken turns for another spot from where it is.
  layBunches(true);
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
    if (p && !p.hidden && !done.has(n.id) && !bunched.has(n.id) && !(p.anchored && !p.arrives))
      before.set(n.id, follow(p, n, now, held));
  }
  // A plate in a column or a far spot goes back beside its owner, once it may move again, when
  // there is a spot there that no one else's plate holds or crosses, so it can't flip back the
  // next tick.
  const besideFree = (n: Named): boolean => {
    const others = order.filter((m) => m.id !== n.id && before.has(m.id));
    const boxes = [...deckBoxes, ...others.flatMap((m) => boxesOf(m, before.get(m.id) as Spot))];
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
    if (done.has(n.id) || bunched.has(n.id)) continue;
    const p = held.get(n.id);
    if (p && !p.hidden && p.anchored && !p.arrives && p.draw && p.w === n.w) {
      // In the deck's column or gliding to it last tick, and no longer named there: it glides
      // from where it is to a spot beside its owner. With no column this tick it is laid afresh.
      if (!deck) continue;
      const a = [p.draw[2], p.draw[3]] as const;
      fromDeck.set(n.id, a);
      const g = p.goal;
      if (p.gliding && g.slot === undefined && holds(n, g) && !onHead(n, g))
        anchoredGlide(n, a, g, p.since + 1);
      else from.set(n.id, [deck.x + a[0] - n.x, deck.y + a[1] - n.y]);
      continue;
    }
    const goal = before.get(n.id);
    if (!p || !goal || p.w !== n.w) continue;
    const since = p.since + 1;
    const settled = !p.gliding && p.since + 1 >= BACK;
    // From where it is drawn now: a glide from where it was drawn as the last tick ended (its
    // step, or for a last step into a column, where the column took it), a resting plate from its
    // spot as followed.
    const drawnEnd = drawnAt(p, 1);
    const move = () => from.set(n.id, p.gliding ? drawnEnd : [goal.dx, goal.dy]);
    // A column's plate whose owner steps off the deck goes with its owner, not the column, and
    // one whose owner has left a bunch goes back beside it.
    if (
      (goal.leader && length(goal.leader) > REACH + STRETCH) ||
      (goal.col && relocates(n)) ||
      goal.col?.bunch
    ) {
      move();
      continue;
    }
    if (p.gliding) {
      // Goes on toward its goal while the goal is still clear of plates. A figure walking over
      // the goal doesn't turn it; one still there when it arrives moves it on after OVER.
      if (holds(n, goal)) glide(n, drawnEnd, goal, since);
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
    // A citizen walking past a plate doesn't move it; one that stands under it moves it off, and so
    // does one whose figure it hides a quarter of.
    const over = onHead(n, goal) || buries(n, goal.dx, goal.dy, goal.w) ? (p.over ?? 0) + 1 : 0;
    // One hiding a quarter of a figure goes sooner, though no sooner than half a second after its
    // last move.
    const buried = over >= BURIED && since >= HOLD / 2 && buries(n, goal.dx, goal.dy, goal.w);
    if (over >= OVER || buried) move();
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
    // One coming out of the deck's column is far from every spot, so it takes the first that
    // fits, as a new plate does, rather than the one nearest the column.
    const was = fromDeck.has(n.id) ? undefined : from.get(n.id);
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

  // Where each plate that has to move is now stays its own while the rest are laid, so a new
  // plate can't take it and push the mover further off, under other names.
  for (const [id, f] of from) {
    const n = now.get(id);
    if (n) leaving.push([id, stillAt(n, f[0], f[1])]);
  }

  // Beside its own figure next, for everyone else: a plate there needs nothing to say whose it
  // is (#826). Called citizens go first, then those needing help, then those moving from a spot,
  // then new ones. The bunches' columns are laid after those needing help (#978), so a column
  // doesn't take the one spot a tag that needs help had.
  const turn = (n: Named): number => (n.first ? 0 : n.urgent ? 1 : from.has(n.id) ? 2 : 3);
  const left: Named[] = [];
  const tried = new Set<number>();
  const queue = (): Named[] =>
    [...order]
      .filter((n) => !done.has(n.id) && !tried.has(n.id) && !waiting(n) && !bunched.has(n.id))
      .sort((a, b) => turn(a) - turn(b) || a.id - b.id);
  const beside = (n: Named): void => {
    tried.add(n.id);
    const s = pick(n, spots(n.w), (dx, dy) => leaderOf(dx, dy, n.w));
    // A plate moving off a spot would rather take a spot further out, with a leader, than glide
    // under another plate's name to get beside its figure.
    if (s && s.cost >= UNDER) {
      const f = pick(n, farSpots(n.w), (dx, dy) => leaderOf(dx, dy, n.w));
      if (f && f.cost + FAR_PX < s.cost) {
        set(n, f, { far: true });
        return;
      }
    }
    if (s) {
      set(n, s, {});
      return;
    }
    // One needing help takes a spot of the wider set now, before the rest are laid beside
    // their figures, rather than what is left of it once they have been.
    const f = n.urgent ? pick(n, farSpots(n.w), (dx, dy) => leaderOf(dx, dy, n.w)) : null;
    if (f) set(n, f, { far: true });
    else left.push(n);
  };
  for (const n of queue()) if (turn(n) <= 1) beside(n);
  layBunches(false);
  // A bunch whose column found no place has its names laid here, among the rest.
  for (const n of queue()) beside(n);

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
        offLeaving(m.id, b) &&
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
        // A plate gliding to its line under another's name hides part of it on the way: a
        // column that needs one is taken only when every column does.
        for (let k = 0; k < members.length && cost < most; k++) {
          const m = members[k] as Named;
          const f = from.get(m.id);
          if (f && !open(m, f, columnX(m, at, side, wide) - m.x, top + k * ROW - m.y))
            cost += UNDER_COST;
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
      Number(b.some((i) => pack[i]?.urgent)) - Number(a.some((i) => pack[i]?.urgent)) ||
      b.length - a.length ||
      (a[0] as number) - (b[0] as number),
  );
  for (const g of groups) column(g.map((i) => pack[i] as Named));

  // Anyone still without a plate takes the nearest free spot of a wider set, with a leader. Failing
  // that, the first of the set clear of every plate and every figure, its leader crossing plates if
  // it must: a name with a leader under a plate is better than none. A new plate is never laid over
  // a citizen (#889). One shown last tick may lie over others' figures, though not over the walls,
  // rather than blink out; it counts as covering one from the start, so it moves off within OVER
  // layouts. With no room even there, it is left out.
  for (const n of left) {
    if (done.has(n.id)) continue;
    const tries = farSpots(n.w);
    const strict = pick(n, tries, (dx, dy) => leaderOf(dx, dy, n.w));
    if (strict) {
      set(n, strict, { far: true });
      continue;
    }
    const own = figureOf(n.x, n.y);
    const free = (dx: number, dy: number, rough: boolean): boolean => {
      const l = leaderOf(dx, dy, n.w);
      if (l && length(l) > REACH) return false;
      const clear = (s: Box): boolean =>
        rough ? !overlaps(s, own) && walls.every((w) => !overlaps(s, w)) : offHeads(s);
      // Even a rough spot hides no more than a corner of a figure.
      if (rough && buries(n, dx, dy)) return false;
      return (
        stillAt(n, dx, dy).every(clear) &&
        sweptBoxes(n, dx, dy).every((b) => onFrame(b) && offTaken(b, rough ? 0 : MARGIN))
      );
    };
    // A plate already shown tries finer steps too, clear of every figure, before a rough spot.
    const loose =
      tries.find(([dx, dy]) => free(dx, dy, false)) ??
      (shown(n.id) ? fineSpots(n.w).find(([dx, dy]) => free(dx, dy, false)) : undefined);
    const rough =
      loose || !shown(n.id)
        ? undefined
        : (tries.find(([dx, dy]) => free(dx, dy, true)) ??
          fineSpots(n.w).find(([dx, dy]) => free(dx, dy, true)));
    const spot = loose ?? rough;
    if (!spot) continue;
    const [dx, dy] = spot;
    const leader = leaderOf(dx, dy, n.w);
    const was = from.get(n.id);
    const goal: Spot = { id: n.id, dx, dy, w: n.w, leader, far: true };
    if (was) glide(n, was, goal, 0);
    else rest(n, goal, shown(n.id) ? 0 : HOLD, rough ? 1 : 0);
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

  // A lifted plate that another plate is drawn over where it was is taken away there at once
  // rather than faded out under it, so no part of it shows past the other's ends (#917). At a
  // turn of the deck's column a name moving up is lifted while a new name is set whole on the
  // line it leaves; ashore, a plate pushed off its spot by a neighbour's walk is lifted while the
  // neighbour moves onto it.
  if (!out.some((p) => p.lifted && !p.hidden)) return out;
  const drawn = out.flatMap((p) => {
    const n = now.get(p.id);
    return n && !p.hidden && !p.lifted ? halfBoxes(n, p, deck).map((b) => [p.id, b] as const) : [];
  });
  return out.map((p) => {
    const n = now.get(p.id);
    const f = n && !p.hidden ? fadeBox(n, p, deck) : null;
    if (!f || !drawn.some(([id, b]) => id !== p.id && overlaps(b, f))) return p;
    return { ...p, gone: true };
  });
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

/** Whether two segments cross, each passing strictly through the other. */
export function segmentsCross(a: Segment, b: Segment): boolean {
  const turn = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number =>
    Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
  const d1 = turn(b[0], b[1], b[2], b[3], a[0], a[1]);
  const d2 = turn(b[0], b[1], b[2], b[3], a[2], a[3]);
  const d3 = turn(a[0], a[1], a[2], a[3], b[0], b[1]);
  const d4 = turn(a[0], a[1], a[2], a[3], b[2], b[3]);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/**
 * The leader on screen at the start of the tick from line `k` of the deck's column to the head of
 * `n`, a called citizen aboard: from the middle of the plate's near edge, which is the anchor's x
 * on either side, to the side of the head toward the column.
 */
export const deckLeader = (deck: Deck, k: number, n: Named): Segment => [
  deck.x,
  deck.y + k * ROW + PLATE_H / 2,
  n.x + (deck.side > 0 ? 6 : -6),
  n.y - 34,
];

/**
 * The column's one leader to the hull's rim, from the middle of `count` uncalled lines starting
 * at line `from`, or null when there are none or the rim isn't known.
 */
export const rimLeader = (deck: Deck, from: number, count: number): Segment | null => {
  if (!deck.rim || count === 0) return null;
  const mid = from + ((count - 1) >> 1);
  return [deck.x, deck.y + mid * ROW + PLATE_H / 2, deck.rim[0], deck.rim[1]];
};

/** Every order of `xs`, for up to MOST_CALLED of them (720 orders). */
function orders<T>(xs: readonly T[]): T[][] {
  if (xs.length <= 1) return [[...xs]];
  const out: T[][] = [];
  xs.forEach((x, i) => {
    for (const rest of orders([...xs.slice(0, i), ...xs.slice(i + 1)])) out.push([x, ...rest]);
  });
  return out;
}

/**
 * The order of the names in the deck's column this tick, line by line from the top (art.md,
 * section 11). See `deckOrder`.
 */
export function deckLines(
  aboard: readonly Named[],
  held: ReadonlyMap<number, Plate>,
  deck: Deck,
): Named[] {
  return deckOrder(aboard, held, deck);
}

/**
 * Whether `p`, a plate resting on a line of the deck's column last tick, is drawn off that line
 * now: the column has moved to a new place since, which moves its plates' drawn offsets with the
 * old anchor (`LiveLanding.deckAt`). A plate gliding is off its line for its own reason.
 */
function movedWith(p: Plate | undefined, deck: Deck): boolean {
  if (!p?.draw || p.hidden || !p.anchored || p.slot === undefined || p.gliding) return false;
  const [x, y] = lineAt(deck, p.slot, p.w);
  return Math.abs(p.draw[2] - x) > 1 || Math.abs(p.draw[3] - y) > 1;
}

/**
 * The order of the deck's column's names (`deckLines`). Uncalled names keep the order they had,
 * new ones at the bottom. The called take a block of lines, on top of the rest or under the
 * uncalled names that stood there, and within it the order with the least total leader length,
 * which leaves no two of their leaders crossing. The block goes on top unless it crosses the
 * rim's leader, which leaves from the uncalled lines over the block, fewer times under them. The
 * order is worked out again only once each called name has held its place for HOLD layouts, or
 * when the column has moved, so a figure walking about the deck doesn't reshuffle it. Until
 * then a name joining the called takes the place among them whose leader crosses least, and
 * where leaders cross, those that have held their place that long swap to uncross them.
 */
function deckOrder(
  aboard: readonly Named[],
  held: ReadonlyMap<number, Plate>,
  deck: Deck,
): Named[] {
  const slotOf = (n: Named): number => {
    const p = held.get(n.id);
    return p && !p.hidden && p.anchored && p.slot !== undefined ? p.slot : Number.POSITIVE_INFINITY;
  };
  // Called in the column last tick: a column plate with a leader of its own.
  const wasCalled = (n: Named): boolean => {
    const p = held.get(n.id);
    return !!p && !p.hidden && !!p.anchored && p.slot !== undefined && p.goal.leader !== null;
  };
  const byLine = (a: Named, b: Named): number => slotOf(a) - slotOf(b) || a.id - b.id;
  const called = aboard.filter((n) => n.first).sort(byLine);
  const plain = aboard.filter((n) => !n.first).sort(byLine);
  if (!called.length) return plain;
  const u = plain.length;
  // The lines are filled from the top, so a block of those called last tick that didn't start on
  // the first line stood under the uncalled names. A name whose call has just ended counts with
  // the block it stood in, and so does one called waiting for its line to clear.
  const wasFirst = aboard.flatMap((n) => {
    const p = held.get(n.id);
    return p?.slot !== undefined && p.goal.leader !== null ? [p.slot] : [];
  });
  const heldBelow = u > 0 && wasFirst.length > 0 && Math.min(...wasFirst) > 0;
  // Under the uncalled lines, the block keeps the names that stood over it there; new ones and
  // those that stood under it go under it, so a name coming into the column doesn't move it.
  const over = plain;
  const after: Named[] = [];
  const arranged = (order: Named[], below: boolean): Named[] =>
    below ? [...over, ...order, ...after] : [...order, ...plain];
  const score = (order: Named[], below: boolean): { cross: number; len: number } => {
    const top = below ? over.length : 0;
    const lines = order.map((n, k) => deckLeader(deck, top + k, n));
    let cross = 0;
    let len = 0;
    for (let i = 0; i < lines.length; i++) {
      const s = lines[i] as Segment;
      len += Math.hypot(s[2] - s[0], s[3] - s[1]);
      for (let j = i + 1; j < lines.length; j++) if (segmentsCross(s, lines[j] as Segment)) cross++;
    }
    const rim = rimLeader(deck, below ? 0 : called.length, below ? over.length : u);
    if (rim) for (const s of lines) if (segmentsCross(rim, s)) cross++;
    return { cross, len };
  };
  const better = (a: { cross: number; len: number }, b: { cross: number; len: number }) =>
    a.cross < b.cross || (a.cross === b.cross && a.len < b.len - 1e-6);
  // Those called in the column last tick, in the order they stood, and those joining them.
  const kept = called.filter(wasCalled);
  const joined = called.filter((n) => !wasCalled(n));
  // The order held was set for where the column stood before it moved.
  const moved = kept.some((n) => movedWith(held.get(n.id), deck));
  // Each called plate keeps its place in the column for HOLD layouts after it last changed
  // (`order`), and no plate is lifted twice within HOLD layouts (`still`).
  const settled = (n: Named): boolean => (held.get(n.id)?.still ?? HOLD) >= HOLD;
  const ripe = (n: Named): boolean => (held.get(n.id)?.order?.[1] ?? 0) >= HOLD && settled(n);
  if (kept.length && !kept.every(ripe) && !moved) {
    // Within a second of a change, the block keeps its side, and those that changed place keep
    // it. A name joining takes the place among them whose leader crosses least.
    let order = kept;
    for (const n of joined) {
      let pick = { order: [...order, n], ...score([...order, n], heldBelow) };
      for (let i = 0; i < order.length; i++) {
        const o = [...order.slice(0, i), n, ...order.slice(i)];
        const s = score(o, heldBelow);
        if (better(s, pick)) pick = { order: o, ...s };
      }
      order = pick.order;
    }
    // Where leaders cross, those that have held their place for HOLD layouts swap among their
    // own places to the order crossing least, then moving fewest. None passes one that hasn't,
    // which would change that one's place among the called.
    const now = score(order, heldBelow);
    const free = order.flatMap((n, i) => (kept.includes(n) && ripe(n) ? [i] : []));
    const run = (i: number): number =>
      order.slice(0, i).filter((_n, k) => !free.includes(k)).length;
    if (now.cross > 0 && free.length > 1) {
      let pick = { order, cross: now.cross, moved: 0, len: now.len };
      for (const o of orders(free.map((i) => order[i] as Named))) {
        const next = [...order];
        for (const [k, i] of free.entries()) next[i] = o[k] as Named;
        if (free.some((i) => run(i) !== run(order.indexOf(next[i] as Named)))) continue;
        const s = score(next, heldBelow);
        const m = free.filter((i) => next[i] !== order[i]).length;
        if (
          s.cross < pick.cross ||
          (s.cross === pick.cross &&
            (m < pick.moved || (m === pick.moved && s.len < pick.len - 1e-6)))
        )
          pick = { order: next, cross: s.cross, moved: m, len: s.len };
      }
      order = pick.order;
    }
    return arranged(order, heldBelow);
  }
  // Past MOST_CALLED (which the page doesn't call), top to bottom as the heads stand.
  const tries =
    called.length <= MOST_CALLED ? orders(called) : [[...called].sort((a, b) => a.y - b.y)];
  const best = (below: boolean): { order: Named[]; cross: number; len: number } => {
    let pick = { order: called, cross: 0, len: Number.POSITIVE_INFINITY };
    for (const order of tries) {
      const s = score(order, below);
      if (s.len < pick.len - 1e-6 || (Math.abs(s.len - pick.len) <= 1e-6 && s.cross < pick.cross))
        pick = { order, ...s };
    }
    return pick;
  };
  const top = best(false);
  // The same names as last tick, crossing nowhere: they stay where they are, unless the block
  // stands under the uncalled lines and could go back on top with no crossing either.
  if (!joined.length && kept.length && score(kept, heldBelow).cross === 0) {
    if (!heldBelow || top.cross > 0) return arranged(kept, heldBelow);
  }
  if (u === 0) return top.order;
  // On top, where new uncalled names come in under it without moving it, unless putting it under
  // them removes a crossing with the rim's leader.
  const under = best(true);
  // Changing side lifts every name in the column, so it waits until none has been lifted
  // within the last HOLD layouts.
  const below = aboard.every(settled) ? under.cross < top.cross : heldBelow;
  return arranged(below ? under.order : top.order, below);
}

/**
 * The boxes a monster must keep clear of for the deck's column with its anchor at (x, y) and its
 * plates `widths` wide on their lines: each plate with its shadow, grown by MONSTER_CLEAR.
 */
export function columnBoxes(x: number, y: number, side: 1 | -1, widths: readonly number[]): Box[] {
  return widths.map((w, k) => {
    const left = side > 0 ? x : x - w;
    const top = y + k * ROW;
    return grow([left, top, left + w + SHADOW_DX, top + PLATE_H + SHADOW_DY], MONSTER_CLEAR);
  });
}

/** How much of `plates` the monsters' boxes cover, in px², counting each overlap. */
export function monsterCover(plates: readonly Box[], monsters: readonly Box[]): number {
  let area = 0;
  for (const p of plates)
    for (const m of monsters) {
      const w = Math.min(p[2], m[2]) - Math.max(p[0], m[0]);
      const h = Math.min(p[3], m[3]) - Math.max(p[1], m[1]);
      if (w > 0 && h > 0) area += w * h;
    }
  return area;
}

/** A plate's corners are clipped this far, and its ink contour is this wide (art.md, section 11). */
export const PLATE_CUT = 3;
export const PLATE_EDGE_W = 2;

/** The gap between a called tag's two counts and around them, and between an icon and its number. */
export const COUNT_GAP = 10;
export const ICON_GAP = 4;

/** Where the parts of a plate go across it, each as its left edge from the plate's (`plateLayout`). */
export interface PlateParts {
  readonly w: number;
  readonly tab: number;
  readonly tabW: number;
  /** The line between the tab and the plate. */
  readonly rule: number;
  readonly text: number;
  /** The line before the gauge, and the gauge's channel. */
  readonly line: number;
  readonly gauge: number;
  /** The line before the cap, and the cap's block, when there is one. */
  readonly capLine: number | null;
  readonly cap: number | null;
  /** A called tag's counts: the flask's icon and number, the sack's icon and number. */
  readonly counts: {
    readonly flask: number;
    readonly flaskNum: number;
    readonly sack: number;
    readonly sackNum: number;
  } | null;
}

/**
 * Where the parts of a plate go across it, for lettering `textW` px wide (art.md, section 11):
 * contour, tab, line, 6 px, the letters, 6 px, line, gauge, contour. At 20 px a tab 10 px wide;
 * called, at 24 px, a tab 14 px wide inside a keyline as wide as the contour. With `cap`, a line
 * and the cap's block come after the gauge, at the far end. A called tag with `counts`, the
 * widths of its two numbers, has the flask and the haul between its letters and the gauge. With
 * the tab at the right end the parts run the other way, but for the counts, which still follow
 * the letters so the name is read first; the width is the same.
 */
export function plateLayout(
  textW: number,
  called: boolean,
  tabLeft: boolean,
  cap = false,
  counts: readonly [number, number] | null = null,
): PlateParts {
  const e = called ? 2 * PLATE_EDGE_W : PLATE_EDGE_W;
  const tabW = called ? 14 : 10;
  const L = PLATE_EDGE_W;
  const capW = cap ? L + CAP_W : 0;
  const countW = counts
    ? COUNT_GAP +
      ICONS.flask.w +
      ICON_GAP +
      counts[0] +
      COUNT_GAP +
      ICONS.sack.w +
      ICON_GAP +
      counts[1]
    : 0;
  const w = e + tabW + L + 6 + textW + countW + 6 + L + GAUGE_W + capW + e;
  /** The counts laid from `x` rightwards. */
  const countsFrom = (x: number): PlateParts["counts"] => {
    if (!counts) return null;
    const flask = x;
    const flaskNum = flask + ICONS.flask.w + ICON_GAP;
    const sack = flaskNum + counts[0] + COUNT_GAP;
    return { flask, flaskNum, sack, sackNum: sack + ICONS.sack.w + ICON_GAP };
  };
  if (tabLeft) {
    const text = e + tabW + L + 6;
    const line = text + textW + countW + 6;
    const gauge = line + L;
    return {
      w,
      tab: e,
      tabW,
      rule: e + tabW,
      text,
      line,
      gauge,
      capLine: cap ? gauge + GAUGE_W : null,
      cap: cap ? gauge + GAUGE_W + L : null,
      counts: countsFrom(text + textW + COUNT_GAP),
    };
  }
  const gauge = e + capW;
  const line = gauge + GAUGE_W;
  const text = line + L + 6;
  const rule = text + textW + countW + 6;
  return {
    w,
    tab: rule + L,
    tabW,
    rule,
    text,
    line,
    gauge,
    capLine: cap ? e + CAP_W : null,
    cap: cap ? e : null,
    // After the letters, as with the tab on the left, so the name is read first either way.
    counts: countsFrom(text + textW + COUNT_GAP),
  };
}

/**
 * Which end of a laid plate its tab is drawn at: toward the city in the deck's column (left when
 * the column stands east of it), and otherwise toward its owner, left when the plate sits right
 * of the feet.
 */
export const tabOnLeft = (p: Plate, deck: { readonly side: 1 | -1 } | null): boolean =>
  p.anchored && p.slot !== undefined && deck ? deck.side > 0 : p.dx >= 0;

/**
 * `farSpots` in finer steps, 10 px across and half a line up and down, for a plate already shown
 * that the coarse steps found no room for, so it moves rather than blinks out.
 */
function fineSpots(w: number): [number, number][] {
  const out: [number, number, number][] = [];
  for (let out_ = 0; out_ <= 150; out_ += 10)
    for (let k = -10; k <= 8; k++) {
      const dy = -TOP + (k * ROW) / 2;
      for (const dx of [GAP + 4 + out_, -GAP - 4 - out_ - w])
        out.push([dx, dy, Math.hypot(out_ + 4, (k * ROW) / 2)]);
    }
  out.sort((a, b) => a[2] - b[2]);
  return out.map(([dx, dy]) => [dx, dy]);
}
