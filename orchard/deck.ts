import { type Point, position, type Route, route, scale, units } from "./routes.ts";

export type Seat = { index: number; seat?: number | undefined };
export type Trip = { path: Route; at: number; previous: number; wait?: number | undefined };
export type Walker = Seat & { transfer?: Trip | null | undefined; walk: number; face: number };
export type Crossing = Walker & { transfer: Trip };
export type Direction = 1 | -1;
export const pace = 4.6;

type Clock = {
  tick?: number;
  winchDrum?: string;
  journeys?: number;
  raises?: number;
  duration?: number;
  drive?: number;
  phase?: string;
  crew?: readonly {
    role: number;
    school?: string;
    progress: number;
    fighting?: boolean;
    winding?: boolean;
    returnRoad?: unknown;
    rescue?: unknown;
    load?: number;
    work?: unknown;
  }[];
  expedition?: unknown;
  ferry?: unknown;
  open?: number;
  earlyIce?: number | null;
  packs?: { waiting?: boolean }[];
  boar?: { group: { work?: { engaged?: boolean } | null }[] } | null;
};

export function liftTicks(world: Clock) {
  return world.winchDrum === "installed" ? 20 : 30;
}

// The first lift takes 30 steps. At 5.2 units per step the next 70
// still land on the 385-unit common bridge, before any pack can strike.
const crossingMillis = 40;
function crossingSteps(world: Clock) {
  if (
    world.phase !== "landing" ||
    world.journeys === undefined ||
    world.journeys % 2 !== 0 ||
    !world.duration ||
    !world.open ||
    world.expedition ||
    world.ferry
  )
    return 0;
  const steps = world.journeys === 0 && world.raises === 1 ? 100 : liftTicks(world);
  return Math.max(0, steps - (world.duration - world.open));
}

export const dispatchCutoff = 360;

// After dispatch closes, scouts who have unloaded cannot go out again.
// Keep the flood clock while anyone can still fight or lose cargo.
export function safeAtQuay(world: Clock) {
  return !!(
    world.phase === "landing" &&
    !world.expedition &&
    !world.ferry &&
    !world.earlyIce &&
    world.drive &&
    world.open &&
    world.open < dispatchCutoff &&
    world.crew &&
    world.crew.length >= 6 &&
    world.crew.some((m) => m.role >= 5) &&
    !world.crew.some(
      (m) =>
        m.role >= 5 &&
        (m.progress || m.fighting || m.winding || m.returnRoad || m.rescue || m.load || m.work),
    ) &&
    !world.boar?.group.some((m) => m.work?.engaged)
  );
}

export function floodMillis(world: Clock) {
  return (world.open ?? 0) * 100 - crossingSteps(world) * (100 - crossingMillis);
}

// A Basin expedition can leave the parked city in a transfer phase.
export function stepMillis(world: Clock) {
  if (world.expedition) return 100;
  if (world.crew?.some((m) => m.school)) {
    if (world.phase === "travel") return 14;
    if (world.phase === "boarding" || world.phase === "unloading") return 14;
    if (
      world.phase === "landing" &&
      !world.ferry &&
      !world.crew.some((m) => m.fighting || m.winding)
    ) {
      return world.crew.some((m) => m.progress) ? 45 : 14;
    }
  }
  if (world.phase === "travel") return 24;
  if (world.phase === "boarding") {
    if (world.ferry) return 32;
    // Keep pickup and delivery on the same simulation ticks as saved voyages.
    return world.crew?.some((m) => m.role < 2 && m.progress > 0) ? 18 : 24;
  }
  if (world.phase === "unloading") return 24;
  if (crossingSteps(world)) return crossingMillis;
  if (safeAtQuay(world)) return 32;
  // The first file is still approaching the ice while the lift crew works.
  if (
    world.phase === "landing" &&
    !world.open &&
    !world.ferry &&
    world.earlyIce != null &&
    world.tick !== undefined &&
    world.tick - world.earlyIce < 60 &&
    !world.crew?.some((m) => m.fighting) &&
    !world.boar?.group.some((m) => m.work?.engaged)
  )
    return crossingMillis;
  if (
    world.phase === "landing" &&
    !world.open &&
    !world.ferry &&
    !world.earlyIce &&
    (world.packs?.[0]?.waiting ||
      (world.duration &&
        world.crew?.some((m) => m.role >= 5) &&
        !world.crew.some((m) => m.role >= 5 && (m.progress > 0 || m.fighting || m.winding)))) &&
    !world.boar?.group.some((m) => m.work?.engaged)
  )
    return 20;
  return 100;
}

// Fill the widest remaining gaps between ranks. Later arrivals never move
// an occupied rank. All offsets are binary fractions in deck coordinates.
export function rankOffset(rank: number) {
  let width = 1;
  while (width * 2 <= rank + 1) width *= 2;
  return (rank + 1 - width + 0.5) / width;
}

// New arrivals join on the quay as the old crew walks down the gangway.
// Unloading runs backwards from the last point to the work road.
const quayTop = 522;
export function quayArrival(destination: Point) {
  const [x, y] = destination;
  return route([destination, [x - 16, y]]);
}

// Keep the original six files and their saved indices. Larger crews extend
// them west, away from the lift and the bridge.
export const quayRows = 6;
const columns = 11;
const extension = 6;
const original = quayRows * columns;
export function quayCapacity(size: number) {
  return size <= original ? original : original + extension * quayRows;
}
export function quayFile(row: number, size: number) {
  const slots = Array.from({ length: columns }, (_, i) => (row + 1) * columns - 1 - i);
  if (size > original)
    for (let i = 0; i < extension; i++) slots.push(original + row * extension + i);
  return slots;
}

// The landing and both directions of the gangway share the same waiting place.
export function quayPlace(index: number): Point {
  const extra = index - original;
  const row = extra < 0 ? Math.floor(index / columns) : Math.floor(extra / extension);
  const column = extra < 0 ? index % columns : -1 - (extra % extension);
  return [685 + column * 30 + (row % 2) * 15, 540 + row * 31];
}

function rampHead(trip: Trip) {
  return trip.path.points.findIndex(([x, y]) => x === 785 && y === 402);
}

// A person on the planks belongs to the side they left until they reach
// the other end. A berth transfer can also stay entirely inside the hull.
export function gangway(trip: Trip, boarding: boolean) {
  const head = rampHead(trip);
  if (head < 2) return { aboard: trip.path.points.at(-1)![1] < quayTop, anchor: null };
  const aboard = boarding
    ? trip.at >= trip.path.stops[head]!
    : trip.at > trip.path.stops[head - 2]!;
  return { aboard, anchor: trip.path.points[head - 1]! };
}

function rampOffset(trip: Trip, at: number) {
  const head = rampHead(trip);
  if (head < 2 || at < units(trip.path.stops[head - 2]!) - stride) return null;
  return at - units(trip.path.stops[head]!);
}

export function createDeck() {
  const berths: Point[] = [
    [513, 405],
    [732, 398],
    [225, 292],
    [460, 288],
    [375, 298],
    [295, 281],
    [136, 399],
    [617, 410],
    [235, 390],
    [296, 408],
    [354, 395],
    [427, 410],
    [154, 284],
    [533, 286],
    [672, 392],
    [496, 296],
    [323, 427],
    [548, 425],
    [842, 376],
    [902, 346],
  ];
  const stairs: [Point, Point] = [
    [565, 292],
    [697, 402],
  ];
  // These two flights descend to the right. Keep the existing route points
  // independent so a saved visit keeps the same shared references.
  const deckFlights = (
    [
      [stairs[0], stairs[1], 20],
      [[785, 402], [827, 447], 8],
    ] as [Point, Point, number][]
  ).map(([[topX, top], [x, y], count]) => {
    const run = (x - topX) / count,
      rise = (y - top) / count;
    return {
      x,
      y,
      run,
      rise,
      count,
      edge: 0,
      pitch: Math.hypot(run, rise),
      depth: 0.7 + (y + top) * 0.00017,
      deck: true,
    };
  });
  function berth(member: Seat) {
    const seat = member.seat ?? member.index;
    if (!Number.isSafeInteger(seat) || seat < 0) throw Error("Invalid deck berth");
    if (seat < berths.length) return berths[seat]!;
    const offset = seat - berths.length;
    const rank = Math.floor(offset / 20);
    // The middle rank fills first. The next two flank it on either side,
    // so both need the same offset to expose the heads behind them.
    const stagger = rank === 0 ? 0 : rank === 1 ? 16 : 14;
    return [145 + (offset % 20) * 32 + stagger, 310 + 88 * rankOffset(rank)] as Point;
  }
  // The freight planks meet the workshop floor at the head of the gangway.
  function deckAccess(home: Point): Point[] {
    if (home[1] > 411) return [[home[0] < 433 ? 397 : 497, 410]];
    return home[0] > 785 ? [[785, 402]] : [];
  }
  function approachBerth(member: Seat, start: Point, left: number) {
    const ashore = left > 840;
    const seat = berth(member),
      upper = seat[1] < 310;
    const approach: Point[] = ashore
      ? [
          [844, 521],
          [827, 447],
          [785, 402],
        ]
      : left > 750 || seat[0] > 785
        ? [[785, 402]]
        : [];
    return route([
      start,
      ...approach,
      ...(upper ? [...stairs].reverse() : seat[1] > 411 ? deckAccess(seat) : []),
      seat,
    ]);
  }
  function transfer(member: Crossing, sign: Direction, crew: Walker[]) {
    const trip = member.transfer;
    trip.previous = trip.at;
    if (trip.wait && trip.wait > 0) {
      trip.wait--;
      return;
    }
    const start = units(trip.previous);
    const end = units(trip.path.length);
    let next = Math.min(end, Math.max(0, start + sign * stride));
    if (sign > 0 && berth(member)[1] < 310) {
      // Routes converge from both ends of the deck. Compare distance from
      // the bottom step, using the same start-of-tick positions for everyone.
      const foot = units(trip.path.stops.at(-3)!);
      const offset = start - foot;
      if (offset >= -units(120) && start < units(trip.path.stops.at(-2)!)) {
        for (const other of crew) {
          const leader = other.transfer;
          if (!leader || other === member || berth(other)[1] >= 310) continue;
          const at = other.index < member.index ? leader.previous : leader.at;
          const ahead = units(at) - units(leader.path.stops.at(-3)!);
          if (ahead < offset || (ahead === offset && other.index > member.index)) continue;
          next = Math.max(start, Math.min(next, foot + ahead - units(22)));
        }
      }
    }
    // A queue at the upper flight can back up onto the gangway after
    // booking. Everyone on the common ramp observes that queue.
    if (sign > 0 && crew.length > 20) {
      const offset = rampOffset(trip, start);
      if (offset !== null && offset < 0) {
        for (const other of crew) {
          const leader = other.transfer;
          if (!leader || other === member) continue;
          const prior = other.index < member.index ? leader.previous : leader.at;
          const ahead = rampOffset(leader, units(prior));
          if (ahead === null || ahead < offset || (ahead === offset && other.index > member.index))
            continue;
          const separate = rampFile(trip, crew.length) * rampFile(leader, crew.length) === -1;
          const gap = separate ? rampGap / 2 : rampGap;
          next = Math.max(start, Math.min(next, start + ahead - offset - gap));
        }
      }
    }
    // World phase transitions compare against the original route endpoint.
    if (sign > 0 && next === end) trip.at = trip.path.length;
    else if (sign < 0 && next === 0) trip.at = 0;
    else if (next !== start) trip.at = next / scale;
    const dx = position(trip.path, trip.at)[0] - position(trip.path, trip.previous)[0];
    member.walk += Math.abs(trip.at - trip.previous);
    if (dx) member.face = Math.sign(dx);
  }
  return { berths, stairs, deckFlights, berth, deckAccess, transfer, approachBerth };
}
// Berths line the front rail. Walk behind them, then turn in to stop.
// Keep the distance parameter on the original path for saved transfers.
export function deckPoint(path: Route, at: number): Point {
  const point = position(path, at);
  const segment = path.stops.findIndex((stop) => stop > at);
  if (segment <= 0) return point;
  const from = path.points[segment - 1]!,
    to = path.points[segment]!;
  if (
    Math.min(from[1], to[1]) < 380 ||
    Math.max(from[1], to[1]) > 411 ||
    Math.abs(from[0] - to[0]) < 78
  )
    return point;
  const near = Math.min(at - path.stops[segment - 1]!, path.stops[segment]! - at);
  const short = Math.abs(from[0] - to[0]) < 125;
  const t = Math.min(near / (short ? 42 : 66), 1);
  // Stay in front of the winch and the wheels under the staircase.
  const clearance = Math.max(0, Math.min(1, (point[0] - 510) / 65));
  const aisle = 376 + 13 * clearance * clearance * (3 - 2 * clearance);
  return [point[0], point[1] + (aisle - point[1]) * t * t * (3 - 2 * t)];
}
// Reserve the flight in millionths of a drawing unit. Fractional tick
// subtraction can round a six-tick gap up to seven when two slots coincide.
const stride = units(pace);
const rampGap = units(16);

// Each tick an approaching walker covers 4.6 units. Delay at the origin
// so the gangway and treads remain clear of anyone waiting their turn.
function deckSlot(trip: Trip, sign: Direction) {
  const head = rampHead(trip);
  // A worker arriving from the west joins at the upper flight.
  // Reserve the equivalent time 88 units before that merge.
  const upper = trip.path.points.at(-1)![1] < 310;
  const [start, base] = trip.path.points[0]!;
  if (head < 0 && !upper && (base < 380 || base > 411 || start < 697)) return null;
  const stop =
    head >= 0 ? trip.path.stops[head]! : upper ? trip.path.stops.at(-3)! - 88 : start - 785;
  return (units(stop) - units(trip.at)) * sign + (trip.wait ?? 0) * stride;
}
function bookFlight(
  trip: Trip,
  sign: Direction,
  others: Trip[],
  slack: number,
  population: number,
) {
  const due = deckSlot(trip, sign);
  if (due === null) return;
  const crowded = population > 20;
  const file = sign > 0 ? rampFile(trip, population) : 0;
  const booked = others.flatMap((other) => {
    const time = deckSlot(other, sign);
    if (time === null) return [];
    const separate = file !== 0 && file * rampFile(other, population) === -1;
    return [{ time, separate }];
  });
  for (const spacing of crowded ? [4] : [6, 5, 4]) {
    // Opposite files need only half the interval. Reserve the upper stair
    // and any approach without a file against both sides of the ramp.
    const intervals = booked
      .map(({ time, separate }) => {
        const gap = (separate ? 2 : spacing) * stride;
        return { start: time - gap, end: time + gap };
      })
      .sort((a, b) => a.start - b.start);
    let wait = 0;
    for (const { start, end } of intervals) {
      const arrival = due + wait * stride;
      if (arrival > start && arrival < end) wait = Math.ceil((end - due) / stride);
    }
    if (crowded || wait <= slack) {
      trip.wait = wait;
      return;
    }
  }
}
// Upper berths share the stair. Alternate the lower berth columns so both
// files draw from the full length of the deck, even on a partial rank.
export function rampFile(trip: Trip, population: number) {
  if (population <= 40 || rampHead(trip) < 2) return 0;
  const [x, y] = trip.path.points.at(-1)!;
  return y < 310 || Math.floor((x - 145) / 32) % 2 === 0 ? -1 : 1;
}

// The planks widen at the hinge. Ease out of the rank on deck and
// back onto each work road without changing the saved distance.
export function rampShift(trip: Trip, at: number, population: number) {
  const file = rampFile(trip, population);
  if (!file) return 0;
  const head = rampHead(trip);
  const { stops, length } = trip.path;
  const top = stops[head]!,
    bend = stops[head - 1]!,
    foot = stops[head - 2]!;
  if (at >= length || at <= 0) return 0;
  const high = file * 12;
  const middle = file * 13 - 9;
  const low = file * 9 + 2;
  if (at > top) return high * Math.max(0, 1 - (at - top) / Math.min(44, length - top));
  if (at > bend) return middle + ((high - middle) * (at - bend)) / (top - bend);
  if (at > foot) return low + ((middle - low) * (at - foot)) / (bend - foot);
  return low * Math.max(0, 1 - (foot - at) / Math.min(40, foot));
}

// Everyone going ashore starts together. The first free slot at the ramp
// head can be a fraction of a stride away, so compare actual arrival
// distances after rounding each walker's delay up to whole ticks.
function shortenDescent(trips: Trip[], ticks: (trip: Trip) => number) {
  const finish = Math.max(...trips.map((t) => ticks(t) + (t.wait ?? 0)));
  const pending = trips.flatMap((trip) => {
    const due = deckSlot({ ...trip, wait: 0 }, -1);
    return due === null ? [] : [{ trip, due, file: rampFile(trip, trips.length) }];
  });
  const free = [0, 0, 0];
  const plan = new Map<Trip, number>();
  while (pending.length) {
    let earliest = Infinity;
    let index = 0;
    let wait = 0;
    for (const [i, { due, file }] of pending.entries()) {
      const delay = Math.max(0, Math.ceil((free[file + 1]! - due) / stride));
      const arrival = due + delay * stride;
      if (arrival >= earliest) continue;
      earliest = arrival;
      index = i;
      wait = delay;
    }
    const { trip, file } = pending.splice(index, 1)[0]!;
    plan.set(trip, wait);
    // Stagger neighbours across the planks. A single-file approach
    // reserves both sides until the walker clears the merge.
    for (const lane of [-1, 0, 1]) {
      const gap = file * lane === -1 ? rampGap / 2 : rampGap;
      free[lane + 1] = Math.max(free[lane + 1]!, earliest + gap);
    }
  }
  if (trips.every((t) => ticks(t) + (plan.get(t) ?? 0) < finish))
    for (const [trip, wait] of plan) trip.wait = wait;
}

export function scheduleDeck(
  crew: readonly { transfer: Trip }[],
  sign: Direction,
  population = crew.length,
) {
  // A late arrival can change the queue only for people still at the origin.
  const started = (t: Trip) => t.at !== (sign > 0 ? 0 : t.path.length);
  const remaining = (t: Trip) => (sign > 0 ? units(t.path.length) - units(t.at) : units(t.at));
  const trips = crew.map((m) => m.transfer).sort((a, b) => remaining(b) - remaining(a));
  if (!trips.length) return;
  const ticks = (t: Trip) => Math.ceil(remaining(t) / stride);
  const duration = ticks(trips[0]!);
  const ready = trips.filter(started);
  const freshDescent = sign === -1 && population > 20 && !ready.length;
  for (const trip of trips) {
    if (started(trip)) continue;
    trip.wait = 0;
    // A larger crew can need longer than the longest walk to clear the
    // gangway. Keep four ticks between walkers in the same file.
    bookFlight(trip, sign, ready, duration - ticks(trip), population);
    ready.push(trip);
  }
  if (freshDescent) shortenDescent(trips, ticks);
}
