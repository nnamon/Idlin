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
export function atDeparture(member: Walker) {
  return (
    member.state === "out" &&
    (member.deckAt === member.deckPath.length || (!member.deckAt && member.priorDeck > 0))
  );
}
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
      const lower = (high ? other : member).deckPath.points.at(-1)!;
      const crosses =
        high !== upper(other.index) &&
        (wide(crew.length) ? lower[0] < 870 && lower[1] < 436 : lower[1] === 405);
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

const wardStations: [number, number][] = [
  [660, 432],
  [720, 425],
  [780, 426],
  [851, 430],
  [920, 427],
  [690, 429],
  [750, 429],
  [812, 429],
  [756, 458],
  [796, 458],
  [724, 384],
  [748, 377],
  [772, 374],
  [796, 377],
  [820, 383],
  [726, 450],
  [826, 450],
  [886, 428],
  [948, 422],
  [974, 411],
];

// Fill gaps in the painted rails, leaving the ramp mouth at (922, 436) clear.
// The original twenty keep their stations and paths as the roster grows.
const wardRails: [number, number, number][] = [
  [636, 878, 405],
  [641, 866, 447],
  [697, 855, 469],
  [638, 846, 384],
  [942, 988, 395],
  [636, 845, 365],
];
const railStations = wardStations.slice();
for (const [start, end, y] of wardRails) {
  for (let x = start; x <= end; x++) {
    if (railStations.every(([u, v]) => (x - u) ** 2 + (y - v) ** 2 >= 18 ** 2))
      railStations.push([x, y]);
  }
}

// Beyond 64 workers, refit the winches in pairs of rows. The stair cuts
// diagonally across the middle pair. Leave the ramp mouth and its approach
// open on both of the nearer rails.
const wideStations: [number, number][] = [];
for (const [start, end, y] of [
  [636, 834, 365],
  [636, 816, 383],
  [636, 978, 405],
  [637, 979, 425],
  [637, 979, 449],
  [637, 979, 469],
] as const) {
  for (let x: number = start; x <= end; x += 18) {
    if ((y === 425 && x === 871) || ((y === 425 || y === 449) && x === 925)) continue;
    wideStations.push([x >= 943 && y >= 449 ? x + 9 : x, y]);
  }
}
// Assign the longer walks first so the tail of a recall clears the ramp.
wideStations.sort(([x], [u]) => Math.abs(u - 922) - Math.abs(x - 922));
export function wide(count: number) {
  return count > railStations.length;
}
export function station(index: number, count: number) {
  const point = (wide(count) ? wideStations : railStations)[index];
  if (!point) throw Error("No shield winch");
  return point;
}
const rows = new Map<number, number[]>();
wideStations.forEach(([, y], i) => {
  if (!rows.has(y)) rows.set(y, []);
  rows.get(y)!.push(i);
});
export const wideRails = Array.from(rows.values(), (row) =>
  row.sort((i, j) => wideStations[i]![0] - wideStations[j]![0]),
);
export function wideAisle(x: number, y: number): [number, number][] {
  if (y === 365) {
    const turn = x === 834 ? 825 : x + 9;
    return [
      [turn, 392],
      [turn, 371],
    ];
  }
  if (y < 400) return [[x, 392]];
  if (y >= 449 && x > 940)
    return [
      [951, 431],
      [961, 442],
      [961, 459],
      [x, 459],
    ];
  const lane = y < 436 ? 415 : 459;
  return [
    [y < 436 ? 922 : 916, lane],
    [x, lane],
  ];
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

// The first wheel was saved as a flag. Keep existing checkpoints byte-identical.
type City = {
  flywheel?: boolean | 2 | 3 | 4 | 5;
  stores?: Record<string, number>;
  expedition?: { tick: number; siege: { ordered?: boolean; fitted?: number; reserve?: number } };
};
export const wardStart = 1930;
export function tendingWard(
  member: { state: string; delay: number; deckAt: number; deckPath: { length: number } },
  tick: number,
) {
  return (
    tick >= wardStart &&
    tick < 2620 &&
    member.state === "home" &&
    !member.delay &&
    member.deckAt === member.deckPath.length
  );
}
export function wheelSlots(city: City) {
  return city.flywheel ? 3 + 3 * Math.min(3, Number(city.flywheel)) : 0;
}
export const windingThreshold = 12;
export const windingEffect = "1 per heavy at " + windingThreshold + "+ shield";
const wheels = [
  { name: "Flywheel", tier: true, cost: { Tin: 6, Quartz: 5, "Bog oak": 4 } },
  { name: "Flywheel II", tier: 2, cost: { Tin: 12, Quartz: 10, "Bog oak": 8 } },
  { name: "Flywheel III", tier: 3, cost: { Tin: 6, Quartz: 18, "Bog oak": 12 } },
  { name: "Flywheel IV", tier: 4, cost: { Silver: 24, Amber: 12, "Bog oak": 32 } },
  { name: "Flywheel V", tier: 5, cost: { Copper: 28, Quartz: 10, Hemp: 32 } },
] as const;
export function nextWheel(city: City) {
  return wheels[Number(city.flywheel || 0)];
}
export function wheelAvailable(city: City) {
  const next = nextWheel(city);
  const { expedition, stores } = city;
  return !!(
    next &&
    expedition &&
    expedition.tick < wardStart &&
    stores &&
    Object.entries(next.cost).every(
      ([key, count]) => Number.isSafeInteger(stores[key]) && (stores[key] ?? 0) >= count,
    )
  );
}
export const lensCost = { Amber: 1, Silver: 2 };
type Basin = { tick: number; sites: { name: string; banked: number }[] };
function delivered(field: Basin, name: string) {
  return field.sites.find((site) => site.name === name)?.banked ?? 0;
}
export function lensAvailable(field: Basin) {
  return (
    field.tick < wardStart &&
    Object.entries(lensCost).every(([name, n]) => delivered(field, name) >= n)
  );
}

export function cityHelp(
  city: City & { expedition?: Basin & { siege: { lens?: boolean } } },
  order?: string,
  accepted = false,
) {
  const field = city.expedition;
  const open = field && field.tick < wardStart;
  if (accepted && field && order) {
    const lens = order === "!lens";
    const name = lens ? "Shield lens" : nextWheel(city)?.name;
    const queued = lens ? field.siege.lens : field.siege.ordered;
    return queued ? name + " queued. Repeat " + order + " to cancel." : name + " cancelled.";
  }
  const timing = !field
    ? "City orders open in the Basin."
    : !open
      ? "City orders closed for this visit."
      : "Streamer orders · " +
        Math.ceil((wardStart - field.tick) / 10) +
        "s left. Repeat to cancel.";
  const wheel = nextWheel(city);
  const stock = (cost: Record<string, number>, get: (name: string) => number) =>
    Object.entries(cost)
      .map(([name, n]) => name + " " + get(name) + "/" + n)
      .join(", ");
  const lines = [timing];
  if (order !== "!lens") {
    if (!wheel) lines.push("Flywheel V fitted · split clutch, " + windingEffect + ".");
    else {
      const effect =
        wheel.tier === 5
          ? windingEffect
          : wheel.tier === 4
            ? "1 stroke per heavy"
            : wheelSlots({ flywheel: wheel.tier }) + " slots";
      const status = field?.siege.ordered ? " queued" : wheelAvailable(city) ? " ready" : "";
      lines.push(
        "!flywheel" +
          status +
          (wheel.tier === true ? "" : " · " + wheel.name) +
          " · " +
          effect +
          ". Hold · " +
          stock(wheel.cost, (name) => city.stores?.[name] ?? 0) +
          ".",
      );
    }
  }
  if (order !== "!flywheel") {
    const status = field?.siege.lens
      ? open
        ? " queued"
        : " fitted"
      : field && lensAvailable(field)
        ? " ready"
        : "";
    lines.push(
      "!lens" +
        status +
        " · +4 shield. Engineering 35 doubles shield strokes. Deliveries · " +
        stock(lensCost, (name) => (field ? delivered(field, name) : 0)) +
        ".",
    );
  }
  return lines.join("\n");
}

export function orderWheel(city: City) {
  if (!city.expedition || !wheelAvailable(city)) return false;
  const { siege } = city.expedition;
  siege.ordered = !siege.ordered;
  return true;
}
export function fitWheel(city: City) {
  const { expedition, stores } = city;
  if (!expedition || expedition.tick !== wardStart - 1 || !expedition.siege.ordered) return;
  expedition.siege.ordered = false;
  const next = nextWheel(city);
  if (!next || !stores || !wheelAvailable(city)) return;
  for (const [key, count] of Object.entries(next.cost)) stores[key] = (stores[key] ?? 0) - count;
  city.flywheel = next.tier;
  expedition.siege.reserve = 0;
  expedition.siege.fitted = wardStart;
}

const waves = [2120, 2310, 2500] as const;
const wingSize = 60;

export function nightwings(journeys: number, crew = 0) {
  const visit = Math.floor(journeys / 6) + 1;
  const rush = visit < 6 ? -1 : visit >= 9 && visit % 3 === 0 ? 0 : visit % 2 ? 1 : 2;
  // Bring part of the west flight into the middle of the opening rush.
  // Keep at least four west moths on the second pass.
  const flank = rush === 0 ? Math.max(0, Math.min(wingSize - 4, crew, 3 * (crew - 20))) : 0;
  return waves.flatMap((first, wave) =>
    Array.from({ length: wingSize }, (_, index) => {
      const size = index % 7 === 0 ? 2 : 1;
      const offset = wave === rush ? Math.floor((index * 50) / wingSize) : Math.floor(index * 1.72);
      const arrival =
        wave === 1 && index < flank
          ? waves[0] + 15 + Math.floor((index * 20) / flank)
          : first + offset;
      const contact = arrival + ((index * 23) % 11);
      const span = 325 + ((index * 19) % 96);
      return { wave, index, size, contact, span, start: contact - span };
    }),
  );
}

// Read the saved schedule. An older expedition may still have three ordinary flights.
export function rushWave(flight: { wave: number; contact: number }[], tick: number) {
  for (const [wave, first] of waves.entries()) {
    const last = flight[(wave + 1) * wingSize - 1];
    if (last?.wave === wave && last.contact < first + 60 && tick <= first + 59) return wave + 1;
  }
  return 0;
}

export function rushWarning(flight: { wave: number; contact: number }[], tick: number) {
  const wave = rushWave(flight, tick);
  if (!wave) return "";
  const west = flight[wingSize];
  if (wave === 1 && west?.wave === 1 && west.contact < waves[0] + 60) return "Wave 1 · both banks";
  return "Wave " + wave + " rush";
}

type Shield = {
  charge: number;
  reserve?: number;
  released?: number;
  turned: number;
  breaches: number;
  spoiled: number;
};

export function impact(
  siege: Shield,
  moth: { size: number; turned?: boolean },
  tick: number,
  stock: number,
  tier: City["flywheel"],
) {
  const cost = tier === 5 && moth.size === 2 && siege.charge >= windingThreshold ? 1 : moth.size;
  const missing = cost - siege.charge;
  // The split clutch turns a heavy moth with one stored stroke at an empty shield.
  const draw = (tier === 4 || tier === 5) && missing === 2 ? 1 : missing;
  if (draw > 0 && siege.reserve && siege.reserve >= draw) {
    siege.reserve -= draw;
    siege.charge += missing;
    siege.released = tick;
  }
  moth.turned = siege.charge >= cost;
  siege.charge = Math.max(0, siege.charge - cost);
  if (moth.turned) siege.turned++;
  else {
    siege.breaches++;
    siege.spoiled += Math.min(moth.size, stock);
  }
}
