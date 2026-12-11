// The city's walk between landings (docs/art.md, sections 7 and 12): each
// leg's foot pad against the hull, the hull's ride, and the land under it, as
// functions of the sim's tick plus how far through the tick a frame is. On
// each tick they are where section 12 puts them, and between ticks they ease,
// so the walk moves on every frame.
//
// The tick here is counted from the next plant (`Walk`), so the last step of
// every leg before the plant lands on it: the land slows to a stop over the
// last three footfalls, each leg's last step comes down on the spot the rest
// of the land's travel carries onto its parked mark, and the last one is down
// on the plant's own tick. After a lift-off the city stands on its marks
// until the walk's first step, the hull sinks and rises before it, and the
// land comes up to speed over the first gait cycle.

import type { CitySize } from "@idlin/sim";

/** How far the city walks in a tick at speed, in tiles: the land moves the other way by as much. */
export const WALK_SPEED = 0.044;
/** How far the belly rides higher walking than parked, in tiles. */
export const WALK_RISE = 0.4;
/** How high a foot pad is lifted in the air, in tiles, and how much higher at the carry's middle. */
export const LIFT = 0.8;
const ARC = 0.3;
/** Ticks a pad rises from its mark, is carried, and is held over its new mark. */
const UP = 3;
const CARRY = 11;
const HELD = 2;
/** Ticks the hull takes to settle between its knees after the plant (art.md, section 7). */
export const SETTLE = 20;
/** Before the first step of a lift-off the hull sinks this far for SINK_TICKS, then rises as long. */
const SINK = 0.15;
export const SINK_TICKS = 5;

/** One city size's gait. */
export interface Gait {
  /** Ticks in one leg's cycle, and how many of them its pad is planted. */
  readonly cycle: number;
  readonly planted: number;
  /** Ticks between one footfall and the next, of any leg. */
  readonly spacing: number;
  /**
   * Each leg's place in the order the feet come down, by its index in `legsOf` (the far legs
   * stern to prow, then the near legs stern to prow).
   */
  readonly order: readonly number[];
}

/**
 * The first city's six legs: 54 ticks, 37 planted, footfalls 9 ticks apart in the order near
 * stern, far middle, near prow, far stern, near middle, far prow (section 12). The second city's
 * eight: 56 ticks, 39 planted, 7 apart; a leg and the one across the hull from it half a cycle
 * apart, and two legs next to each other on one side never in the air together.
 */
export const GAITS: Readonly<Record<CitySize, Gait>> = {
  // legsOf(1): far stern, far middle, far prow, near stern, near middle, near prow.
  1: { cycle: 54, planted: 37, spacing: 9, order: [3, 1, 5, 0, 4, 2] },
  // legsOf(2): far stern, m1, m2, prow, then near stern, m1, m2, prow.
  2: { cycle: 56, planted: 39, spacing: 7, order: [4, 7, 2, 5, 0, 3, 6, 1] },
};

/** Ticks a pad is in the air: up, carried, held, and the tick it comes down on. */
export const AIR = UP + CARRY + HELD + 1;

/**
 * One walk: the city's size, and the walk tick (ticks from the next plant) of its first step
 * after a lift-off, or null for a city that was already walking when the page first saw it.
 * The first step is always a leg's lift on its slot in the gait (`firstStep`).
 */
export interface Walk {
  readonly size: CitySize;
  readonly start: number | null;
}

const smooth = (u: number): number => {
  const k = Math.max(0, Math.min(1, u));
  return k * k * (3 - 2 * k);
};
const mod = (a: number, n: number): number => ((a % n) + n) % n;
/** The travel of a speed eased up from nought over `u` (0 to 1) of the ease, in its length: ∫ smooth. */
const eased = (u: number): number => {
  const k = Math.max(0, Math.min(1, u));
  return k * k * k - (k * k * k * k) / 2;
};

/** Ticks the land takes to stop before the plant: the last three footfalls. */
export const stopTicks = (size: CitySize): number => 3 * GAITS[size].spacing;
/** Ticks the land takes to come up to speed after the first step: one gait cycle. */
export const goTicks = (size: CitySize): number => GAITS[size].cycle;

/** A leg's offset in ticks: the walk tick its pad comes down on, modulo the cycle. */
function landsAt(size: CitySize, leg: number): number {
  const g = GAITS[size];
  const k = g.order.indexOf(leg);
  if (k < 0) throw new Error(`city ${size} has no leg ${leg}`);
  // The last in the order comes down on 0, the plant's tick.
  return mod((k - (g.order.length - 1)) * g.spacing, g.cycle);
}

/** How many ticks since leg `leg`'s pad last had a slot to come down, at walk tick `t`. */
export function sinceDown(size: CitySize, leg: number, t: number): number {
  return mod(t - landsAt(size, leg), GAITS[size].cycle);
}

/** The walk tick of leg `leg`'s last footfall before the plant: on the plant, or the slot before. */
function lastFall(size: CitySize, leg: number): number {
  const o = landsAt(size, leg);
  return o === 0 ? 0 : o - GAITS[size].cycle;
}

/**
 * The first step of a walk that may not start before walk tick `ready`: the first slot at or
 * after it on which some leg lifts.
 */
export function firstStep(size: CitySize, ready: number): number {
  const g = GAITS[size];
  // Every leg lifts `planted` ticks after its footfall, and footfalls are `spacing` apart.
  const lifts = mod(g.planted, g.spacing);
  return ready + mod(lifts - ready, g.spacing);
}

/**
 * Until a lift-off's first step is known the walk stands on its marks: its start is past every
 * tick, which `startOf` clamps, so the land stands where it would that late.
 */
export const standing = (size: CitySize): Walk => ({ size, start: Number.POSITIVE_INFINITY });

/**
 * The walk once its first step is known, settled on walk tick `t`, and how far the land drawn
 * against the hull has to be moved from then on so it doesn't move on that tick. The land
 * stands still before the first step, but where it stands depends on that step: the earlier it
 * is, the further the land has to go to the plant.
 */
export function settleWalk(w: Walk, start: number, t: number): { walk: Walk; jump: number } {
  const walk = { size: w.size, start };
  return { walk, jump: landAt(w, t) - landAt(walk, t) };
}

/** The walk's first step, clamped so the run up to speed ends before the stop begins. */
function startOf(w: Walk): number | null {
  if (w.start === null) return null;
  return Math.min(w.start, -(goTicks(w.size) + stopTicks(w.size)));
}

/**
 * How far the land has still to move west before the plant at walk tick `t`, in tiles: nought
 * from the plant on, eased to a stop over `stopTicks`, at WALK_SPEED before that, eased up to
 * it over `goTicks` from the first step, and still before it.
 */
export function landLeft(w: Walk, t: number): number {
  const v = WALK_SPEED;
  const stop = stopTicks(w.size);
  if (t >= 0) return 0;
  const a = startOf(w);
  const tt = a === null ? t : Math.max(t, a);
  if (tt >= -stop) return v * stop * eased(-tt / stop);
  const steady = (u: number): number => (v * stop) / 2 + v * (-stop - u);
  if (a === null) return steady(tt);
  const go = goTicks(w.size);
  if (tt >= a + go) return steady(tt);
  return steady(a + go) + v * go * (0.5 - eased((tt - a) / go));
}

/** How far the land has moved west at walk tick `t`, in tiles: nought on the plant. */
export const landAt = (w: Walk, t: number): number => -landLeft(w, t);

/** Where a pad is: tiles east of its parked mark against the hull, and tiles up. */
export interface Foot {
  readonly dx: number;
  readonly z: number;
}

/** How far a pad's mark is east of its parked mark against the hull when it comes down walking. */
export function reachOf(size: CitySize): number {
  const g = GAITS[size];
  // The pad is on the ground from its footfall until it has risen (`planted + UP` ticks) and
  // again once carried (from `planted + UP + CARRY`), and the two ends of that are centred.
  return (WALK_SPEED * (2 * g.planted + 2 * UP + CARRY - g.cycle)) / 2;
}

/** Whether the footfall on walk tick `at` happened: its leg lifted on or after the walk's start. */
function stepped(w: Walk, at: number): boolean {
  const a = startOf(w);
  const g = GAITS[w.size];
  return a === null || at - (g.cycle - g.planted) >= a;
}

/**
 * Leg `leg`'s pad at walk tick `t`. Planted and while it rises it stays on its mark, which
 * moves west with the land; it is carried east over CARRY ticks, slow at both ends and fast in
 * the middle; held over its new mark, which moves with the land; and down on the next tick.
 * Walking, it comes down `reachOf` east of its parked mark; its last step before the plant
 * comes down where the rest of the land's travel carries it onto its parked mark. Until a leg's
 * first lift after a lift-off its pad stands on its parked mark.
 */
export function footAt(w: Walk, leg: number, t: number): Foot {
  const { size } = w;
  const g = GAITS[size];
  const last = lastFall(size, leg);
  if (t >= last) return { dx: landLeft(w, t), z: 0 };
  const a = startOf(w);
  const s = sinceDown(size, leg, t);
  // The footfall's whole tick, which `last` and the walk's start are compared with.
  const down = Math.round(t - s);
  const lifts = down + g.planted;
  const next = down + g.cycle;
  // A mark a pad came down on, as it moves with the land: the parked mark before the walk began.
  const L = (u: number): number => landAt(w, u);
  const markOf = (at: number): number => {
    if (!stepped(w, at)) return L(a as number) - L(t);
    const p = at === last ? landLeft(w, at) : reachOf(size);
    return p - (L(t) - L(at));
  };
  const old = markOf(down);
  if (s < g.planted || (a !== null && lifts < a)) return { dx: old, z: 0 };
  const carried = g.planted + UP;
  if (s < carried) return { dx: old, z: LIFT * smooth((s - g.planted) / UP) };
  // The mark it is carried to, as it moves with the land until the pad comes down on it.
  const p = next === last ? landLeft(w, next) : reachOf(size);
  const fresh = p + (L(next) - L(t));
  const held = carried + CARRY;
  if (s < held) {
    const u = (s - carried) / CARRY;
    return { dx: old + (fresh - old) * smooth(u), z: LIFT + ARC * Math.sin(Math.PI * u) };
  }
  const drops = held + HELD;
  if (s < drops) return { dx: fresh, z: LIFT };
  return { dx: fresh, z: LIFT * (1 - smooth(s - drops)) };
}

/** The leg whose pad comes down on whole walk tick `tick`, or -1 for none. */
export function footfall(w: Walk, tick: number): number {
  const g = GAITS[w.size];
  if (tick > 0 || !stepped(w, tick)) return -1;
  for (const leg of g.order) if (sinceDown(w.size, leg, tick) === 0) return leg;
  return -1;
}

/** How far the hull is off its walking line, in tiles, by ticks since the last footfall. */
const DROP: readonly number[] = [0, -0.06, -0.02, 0.02, 0];

/** The footfall's drop at walk tick `t`: nought before the walk's first footfall. */
function dropAt(w: Walk, t: number): number {
  const g = GAITS[w.size];
  const d = mod(t, g.spacing);
  // Whole: `t - d` can come out a hair either side of the footfall's tick.
  const fell = Math.round(t - d);
  if (fell > 0 || !stepped(w, fell)) return 0;
  const i = Math.floor(d);
  const a = DROP[i] ?? 0;
  const b = DROP[i + 1] ?? 0;
  return a + (b - a) * (d - i);
}

/**
 * How far the belly rides above its parked height at walk tick `t`, in tiles. Walking, it is
 * WALK_RISE less the footfall's drop: on the tick after a footfall the hull is 0.06 of a tile
 * lower, on the next 0.02 low, then 0.02 high, then back on its line, eased between ticks. It
 * does not dip toward a leg in the air. From the plant it settles to nought over SETTLE ticks.
 * After a lift-off it stands parked until SINK_TICKS twice over before the first step, sinks,
 * and rises to WALK_RISE on the step.
 */
export function rideAt(w: Walk, t: number): number {
  const a = startOf(w);
  if (t >= 0) return WALK_RISE * (1 - smooth(t / SETTLE)) + dropAt(w, t);
  if (a !== null && t < a) {
    const sink = a - 2 * SINK_TICKS;
    if (t < sink) return 0;
    if (t < a - SINK_TICKS) return -SINK * smooth((t - sink) / SINK_TICKS);
    return -SINK + (WALK_RISE + SINK) * smooth((t - (a - SINK_TICKS)) / SINK_TICKS);
  }
  return WALK_RISE + dropAt(w, t);
}

/** The walk tick leg `leg`'s last step before the plant comes down on: its cracks start there. */
export const lastStep = (w: Walk, leg: number): number => lastFall(w.size, leg);
