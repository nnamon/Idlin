// All routes share the ramp. The upper ones continue over a single flight.
// The last step is already part of the owner's checkpoint. While in motion it
// tells us which way a worker was travelling before a new order arrived.
type Walker = {
  index: number;
  delay: number;
  priorRun: number;
  state: string;
  deckAt: number;
  priorDeck: number;
  deckPath: { length: number; stops: number[]; points: [number, number][] };
};

type Field = {
  crew: Walker[];
  tick: number;
  holdSince?: number;
  boardUntil?: number;
  leaveUntil?: number;
};

// Allow the longest walk (147 ticks at 64) to clear before ending an
// unused reservation. The quay can then send up to 18 workers through
// at one every five ticks.
const clearanceTicks = 160;
const boardingTicks = 90;
const departureTicks = 30;
export function traffic(field: Field) {
  const { crew, tick } = field;
  const waiting = crew.some((m) => m.state === "home" && !m.deckAt && !m.delay);
  const descending = crew.some((m) => m.deckAt > 0 && m.deckAt < m.priorDeck);
  const leaving = crew.some((m) => m.state === "out" && m.deckAt > 0);
  const cleared = crew.some((m) => !m.deckAt && m.priorDeck > 0);
  if (field.boardUntil !== undefined && field.boardUntil <= tick) delete field.boardUntil;
  // A request reserves the ramp before the first step down. If the
  // request goes away, honour the turn owed to the waiting file.
  if (field.holdSince !== undefined && (!leaving || tick - field.holdSince >= clearanceTicks)) {
    field.boardUntil ??= tick + boardingTicks;
  }
  if (cleared && !descending) field.boardUntil ??= tick + boardingTicks;
  if (descending || field.boardUntil !== undefined || !waiting) delete field.holdSince;
  else if (leaving) field.holdSince ??= tick;
  if (!descending) delete field.leaveUntil;
  else field.leaveUntil ??= tick + departureTicks;
  // A pre-column save can contain moving walkers behind a stopped
  // ramp head. Retreat together before the descent reaches them.
  const clearRamp =
    descending &&
    crew.some(
      (m) =>
        m.deckAt > 0 &&
        m.deckAt <= m.deckPath.stops[2]! &&
        m.deckAt === m.priorDeck &&
        crew.some((a) => a.deckAt > m.deckAt && a.deckAt < a.priorDeck),
    );
  const board =
    waiting &&
    ((field.leaveUntil !== undefined && tick >= field.leaveUntil) ||
      field.boardUntil !== undefined);
  return { waiting, clearRamp, holdQuay: clearRamp || (leaving && !board), holdWinch: board };
}
export function validTraffic(field: Field) {
  return (
    (field.holdSince === undefined ||
      (Number.isSafeInteger(field.holdSince) &&
        field.holdSince > 0 &&
        field.holdSince <= field.tick &&
        field.tick - field.holdSince < clearanceTicks)) &&
    (field.leaveUntil === undefined ||
      (Number.isSafeInteger(field.leaveUntil) &&
        field.leaveUntil > 0 &&
        field.leaveUntil <= field.tick + departureTicks)) &&
    (field.boardUntil === undefined ||
      (Number.isSafeInteger(field.boardUntil) &&
        field.boardUntil > field.tick &&
        field.boardUntil <= field.tick + boardingTicks))
  );
}

export function advance(
  crew: Walker[],
  member: Walker,
  previous: number,
  pace: number,
  upper: (index: number) => boolean,
  turn: ReturnType<typeof traffic>,
) {
  const path = member.deckPath;
  const at = member.deckAt;
  const inbound = member.state === "home";
  if (at === (inbound ? path.length : 0)) return at;
  const high = upper(member.index);
  const ramp = path.stops[2]!;
  const top = high ? path.stops[4]! : ramp;
  const gap = 13;
  let direction = inbound ? 1 : -1;
  if ((!at && turn.holdQuay) || (at === path.length && turn.holdWinch)) return at;
  const last = Math.sign(at - previous);
  if (turn.clearRamp && at > 0 && at <= ramp) return Math.max(0, at - pace);
  if (at > 0 && at < path.length && last && last !== direction) {
    // The tail can peel away down an empty ramp. Anyone with a
    // follower keeps moving to the end of the shared walk.
    const clearTail = !inbound && at <= ramp;
    if (
      (inbound && turn.waiting) ||
      crew.some(
        (m) =>
          m !== member &&
          m.deckAt > 0 &&
          m.deckAt < m.deckPath.length &&
          (!clearTail || m.deckAt <= at || m.deckAt < m.priorDeck),
      )
    )
      direction = last;
  }
  const entering = at === 0 || at === path.length;
  if (entering) {
    for (const other of crew) {
      if (other === member || other.deckAt === 0 || other.deckAt === other.deckPath.length)
        continue;
      const up =
        other.deckAt === other.priorDeck ? other.state === "home" : other.deckAt > other.priorDeck;
      const shared = high && upper(other.index) ? top : ramp;
      // The approach to the back rail crosses the projection of the
      // stair. Leave two strides of extra room when the routes differ.
      const crosses =
        high !== upper(other.index) && (high ? other : member).deckPath.points.at(-1)?.[1] === 405;
      const spacing = gap + pace + (crosses ? 2 * pace : 0);
      // A departure reserves a clear descent. After the last tread a
      // worker headed to a distant winch no longer holds the flight.
      const ascending = direction > 0;
      if (up !== ascending) {
        if (!up || other.deckAt < shared + gap || other.deckAt < at + gap) return at;
      } else if (direction > 0) {
        if (other.deckAt < spacing) return at;
      } else if (Math.abs(other.deckAt - at) < spacing) return at;
    }
  }
  return Math.max(0, Math.min(path.length, at + direction * pace));
}

// Form a single folded line on the apron. The next walker takes the gate
// as the preceding worker opens a full gap on the ramp.
function place(index: number) {
  if (index === 0) return [0, 0] as const;
  const row = Math.floor((index - 1) / 13);
  const across = (index - 1) % 13;
  const column = row % 2 ? 13 - across : across + 1;
  return [-14 * column + (row % 2 ? 6 : 0), row * 14 + Math.min(column, 6) * 2] as const;
}
export function waiting(crew: Walker[], fraction: number, pace: number) {
  const line = new Map<number, { x: number; y: number; dx: number; dy: number; phase: number }>();
  if (crew.length <= 20) return line;
  let gap = 1;
  for (const m of crew)
    if (m.deckAt > m.priorDeck && m.deckAt < 20)
      gap = Math.min(gap, (m.priorDeck + (m.deckAt - m.priorDeck) * fraction) / (5 * pace));
  for (const m of crew) {
    if (m.delay || m.priorRun || m.state !== "home" || m.deckAt || m.priorDeck) continue;
    const i = line.size;
    const [x, y] = place(i + 1),
      [u, v] = place(i);
    line.set(m.index, {
      x: x + (u - x) * gap,
      y: y + (v - y) * gap,
      dx: gap < 1 ? u - x : 0,
      dy: gap < 1 ? v - y : 0,
      phase: (i + 1 - gap) * 0.4,
    });
  }
  return line;
}

// Walk between the rails, then branch to the assigned winch. The far
// ranks approach through the gaps between the nearer stations.
export function aisle(x: number, y: number, upper: boolean): [number, number][] {
  if (upper) {
    if (x > 830) return [];
    if (y === 365) {
      const turn = x >= 810 ? x : x + 9;
      return [
        [turn, 392],
        [turn, 371],
      ];
    }
    return [[x, 392]];
  }
  if (x === 948)
    return [
      [932, 432],
      [x, 432],
    ];
  if (x >= 920)
    return x > 940
      ? [
          [932, 432],
          [932, y === 411 ? 412 : y + 9],
          [x, y === 411 ? 412 : y + 9],
        ]
      : [];
  if (y === 405) {
    // Stations on the middle rail sit between this aisle and the back row.
    const gaps: Record<number, number> = {
      654: 651,
      690: 681,
      726: 729,
      744: 740,
      780: 789,
      816: 822,
      852: 860,
    };
    const turn = gaps[x] ?? x;
    return [
      [turn, 439],
      [turn, 415],
    ];
  }
  if (y === 458) return [[x, 439]];
  if (y > 450) {
    return [
      [878, 438],
      [878, 476],
      [x, 476],
    ];
  }
  return [[x, 439]];
}
