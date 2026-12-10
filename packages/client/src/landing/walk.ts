// The city's walk in transit (docs/art.md, section 12): each leg's foot pad
// against the hull, the hull's ride, and the land under it, as functions of
// the sim's tick plus how far through the tick a frame is. On each tick they
// are where section 12 puts them, and between ticks they ease, so the walk
// moves on every frame.
//
// The tick here is counted from the next plant (`walkTick`), so the last
// step of every leg before the plant lands on it: the feet come down in
// order over the last gait cycle and the last one is down on the plant's
// own tick.

import type { CitySize } from "@idlin/sim";

/** How far the city walks in a tick, in tiles: the land moves the other way by as much. */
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

const smooth = (u: number): number => {
  const k = Math.max(0, Math.min(1, u));
  return k * k * (3 - 2 * k);
};
const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** A leg's offset in ticks: the walk tick its pad comes down on, modulo the cycle. */
function landsAt(size: CitySize, leg: number): number {
  const g = GAITS[size];
  const k = g.order.indexOf(leg);
  if (k < 0) throw new Error(`city ${size} has no leg ${leg}`);
  // The last in the order comes down on 0, the plant's tick.
  return mod((k - (g.order.length - 1)) * g.spacing, g.cycle);
}

/** How many ticks since leg `leg`'s pad last came down, at walk tick `t` (fractions allowed). */
export function sinceDown(size: CitySize, leg: number, t: number): number {
  return mod(t - landsAt(size, leg), GAITS[size].cycle);
}

/** Where a pad is: tiles east of its parked mark against the hull, and tiles up. */
export interface Foot {
  readonly dx: number;
  readonly z: number;
}

/** How far a pad's mark is east of its parked mark against the hull when it comes down. */
export function reachOf(size: CitySize): number {
  const g = GAITS[size];
  // The pad is on the ground from its footfall until it has risen (`planted + UP` ticks) and
  // again once carried (from `planted + UP + CARRY`), and the two ends of that are centred.
  return (WALK_SPEED * (2 * g.planted + 2 * UP + CARRY - g.cycle)) / 2;
}

/**
 * Leg `leg`'s pad at walk tick `t`. Planted and while it rises it stays on its mark, which
 * moves west with the land; it is carried a stride east over CARRY ticks, slow at both ends
 * and fast in the middle; held over its new mark, which moves with the land; and down on the
 * next tick. The stride is centred on the parked mark.
 */
export function footAt(size: CitySize, leg: number, t: number): Foot {
  const g = GAITS[size];
  const s = sinceDown(size, leg, t);
  const stride = WALK_SPEED * g.cycle;
  const lifts = g.planted;
  const carried = lifts + UP;
  const held = carried + CARRY;
  const drops = held + HELD;
  const base = reachOf(size) - WALK_SPEED * s;
  if (s < carried) {
    const z = s < lifts ? 0 : LIFT * smooth((s - lifts) / UP);
    return { dx: base, z };
  }
  if (s < held) {
    const u = (s - carried) / CARRY;
    return { dx: base + stride * smooth(u), z: LIFT + ARC * Math.sin(Math.PI * u) };
  }
  if (s < drops) return { dx: base + stride, z: LIFT };
  return { dx: base + stride, z: LIFT * (1 - smooth(s - drops)) };
}

/** The leg whose pad comes down on whole walk tick `tick`, or -1 for none. */
export function footfall(size: CitySize, tick: number): number {
  const g = GAITS[size];
  for (const leg of g.order) if (sinceDown(size, leg, tick) === 0) return leg;
  return -1;
}

/** How far the hull is off its walking line, in tiles, by ticks since the last footfall. */
const DROP: readonly number[] = [0, -0.06, -0.02, 0.02, 0];

/**
 * How far the belly rides above its parked height at walk tick `t`, in tiles: WALK_RISE, less
 * the footfall's drop. On the tick after a footfall the hull is 0.06 of a tile lower, on the
 * next 0.02 low, then 0.02 high, then back on its line, eased between ticks. The hull does not
 * dip toward a leg in the air.
 */
export function rideAt(size: CitySize, t: number): number {
  const d = mod(t, GAITS[size].spacing);
  const i = Math.floor(d);
  const a = DROP[i] ?? 0;
  const b = DROP[i + 1] ?? 0;
  return WALK_RISE + a + (b - a) * (d - i);
}

/** How far the land has moved west at walk tick `t`, in tiles. */
export const landAt = (t: number): number => WALK_SPEED * t;
