import { quayCapacity, quayFile, quayPlace, quayRows } from "./deck.ts";
import { position, type Route } from "./routes.ts";

type Assignment = {
  role: number;
  wave: number;
  flank: number;
  lane: number;
  partySize?: number;
  quaySlot?: number;
};

// Older landings numbered waves across all trails. Keep those assignments
// until the next allocation, including in a recording with a large crew.
export function validate({ crew, dispatchGap }: { crew: Scout[]; dispatchGap: number }) {
  if (!crew.length) return;
  const inRange = (n: number, end: number) => Number.isInteger(n) && n >= 0 && n < end;
  if (!inRange(dispatchGap, 10) || !dispatchGap) throw Error("Invalid dispatch gap");
  const places = new Set<number>();
  for (const m of crew)
    if (m.quaySlot !== undefined) {
      if (
        crew.length <= 20 ||
        !inRange(m.quaySlot, quayCapacity(crew.length)) ||
        places.has(m.quaySlot)
      )
        throw Error("Invalid quay place");
      places.add(m.quaySlot);
    }
  const parties = new Map<number, Set<number>>();
  for (const m of crew) {
    if (
      !inRange(m.role, 8) ||
      !inRange(m.wave, crew.length) ||
      !inRange(m.flank, Math.ceil(crew.length / 4)) ||
      !Number.isFinite(m.lane) ||
      Math.abs(m.lane) > 78
    )
      throw Error("Invalid landing assignment");
    if (
      m.sidestep !== undefined &&
      (!m.partySize ||
        !Array.isArray(m.sidestep) ||
        m.sidestep.length !== 4 ||
        m.sidestep.some((n) => !Number.isInteger(n) || Math.abs(n) > 200))
    )
      throw Error("Invalid sidestep");
    if (m.partySize === undefined) continue;
    const waves = parties.get(m.role) ?? new Set<number>();
    if (
      crew.length <= 20 ||
      m.role < 5 ||
      m.quaySlot === undefined ||
      !inRange(m.partySize, crew.length + 1) ||
      m.wave >= m.partySize ||
      waves.has(m.wave) ||
      m.flank !== Math.floor(m.wave / 4)
    )
      throw Error("Invalid hunting party");
    waves.add(m.wave);
    parties.set(m.role, waves);
  }
  if (places.size) {
    for (const m of crew) {
      if ((m.role < 2 || m.role >= 5) !== (m.quaySlot !== undefined))
        throw Error("Incomplete quay places");
      if (m.role >= 5 && (!m.partySize || m.partySize !== parties.get(m.role)?.size))
        throw Error("Incomplete hunting party");
    }
  }
}

type Walker = Assignment & {
  direction: number;
  recall?: boolean;
  progress: number;
  road: Route;
  rescue?: unknown;
  returnRoad?: unknown;
};

function millFile(m: Walker) {
  return m.role === 6 && (m.partySize ?? 0) > 22 && m.road.ice && !m.returnRoad;
}

// The western file starts partway along the sled track. Merge at the turn
// below the mine so the back row keeps walking, then spread across the snow.
export function denPoint(m: Walker, travel: number): [number, number] {
  const road = m.road;
  const [x, y] = position(road, travel);
  const [start, level] = road.points[0]!;
  const [qx, qy] =
    m.quaySlot !== undefined
      ? quayPlace(m.quaySlot)
      : start === 985 && level === 602
        ? [start - 82, level + m.lane]
        : [start, level];
  const join = Math.max(0, 1 - travel / road.stops[road.stops.length - 5]!);
  const spread = Math.min(1, Math.max(0, 1 - (road.length - travel) / 135));
  const file = m.partySize ? ((m.wave % 2) - 0.5) * 22 : m.lane;
  const lane = Math.max(-33, Math.min(33, m.lane));
  return [
    x + (qx - start) * join + (lane * 1.1 + Math.min(m.flank, 5) * 17) * spread,
    y + (qy - level) * join + file * (1 - join) * (1 - spread) + lane * spread,
  ];
}

// Blend from the quay into the local normal, then fan into four firing positions.
export function openGround(m: Walker, travel: number, uphill = false): [number, number] {
  const road = m.road;
  const remaining = road.length - travel;
  const fan = Math.min(1, Math.max(0, 1 - remaining / 210));
  const rank = Math.min(6, m.flank);
  const at = Math.max(0, travel - rank * 21 * fan);
  const [x, y] = position(road, at);
  const [a, b] = position(road, Math.max(0, at - 34));
  const [c, d] = position(road, Math.min(road.length, at + 34));
  const span = Math.hypot(c - a, d - b) || 1;
  const lane = m.partySize ? ((m.wave % 2) - 0.5) * 22 : m.lane;
  const width =
    road.stairStart === undefined
      ? 1
      : 0.54 + 0.46 * Math.min(1, Math.max(0, road.stairStart - at, at - road.stairEnd!) / 60);
  // The mill party winds in arrival order. Leave its laden file outside
  // both incoming lines and merge gradually at the turning point.
  const returning = millFile(m) && !m.recall ? 42 : 10;
  const side = width * ((lane + (m.direction < 0 ? returning : 0)) * (1 - fan) + m.lane * fan);
  const [start, level] = road.points[0]!;
  const [qx, qy] =
    m.quaySlot !== undefined
      ? quayPlace(m.quaySlot)
      : start === 985 && level === 602
        ? [start - (m.role - 5) * 41, level + m.lane]
        : [start, level];
  // A back-row scout has up to 350 extra units to walk to the fork.
  // Spread that approach over the same interval as the quay pace adjustment.
  // An uphill party rounds the prow before turning north. A straight blend
  // from the back row would carry the last waves over the tracks.
  if (uphill && m.quaySlot !== undefined && travel < approach) {
    const first = Math.hypot(start - qx, level - qy);
    const along = (travel * (first + approach)) / approach;
    if (along < first)
      return [qx + ((start - qx) * along) / first, qy + ((level - qy) * along) / first];
    const [px, py] = position(road, along - first);
    const blend = (along - first) / approach;
    return [px - ((d - b) / span) * side * blend, py + ((c - a) / span) * side * blend];
  }
  const join = Math.max(0, 1 - travel / (m.quaySlot === undefined ? 150 : approach));
  return [
    x + (qx - road.points[0]![0]) * join - ((d - b) / span) * side * (1 - join),
    y + (qy - road.points[0]![1]) * join + ((c - a) / span) * side * (1 - join),
  ];
}

// Keep two files for each destination on the common approach. The first
// and third trails share the upper turn after the waterworks fork.
export function point(
  m: Walker,
  travel: number,
  x: number,
  y: number,
  drake: boolean,
  ridge = false,
): [number, number] {
  const file = m.wave % 2;
  const line =
    2 * file + (m.role === 6 ? 1 - Math.floor((m.wave % 4) / 2) : Math.floor((m.wave % 4) / 2));
  const road = m.road.trail ?? m.road;
  // The shelf and the winter trail meet at the same pack. Stagger both
  // approaches alike so an arriving hunter never jumps between ranks.
  const winter =
    m.role !== 6 &&
    (m.returnRoad || road.stops[1] !== approach) &&
    (m.partySize ?? 0) >= 10 &&
    (m.partySize ?? 0) <= 22;
  const stagger = winter ? (line % 2) * 8 : 0;
  if (m.returnRoad || ridge) {
    // The shelf starts at the assigned waiting place. Its route meets
    // the ordinary trail again at the pack, with the same four stances.
    const far = Math.max(0, Math.min(1, 1 - ((m.road.trail ?? m.road).length - travel) / 210));
    const spread = Math.max(0, Math.min(1, (travel - m.road.stops[1]!) / 48));
    if (ridge) {
      const [left, base] = openGround(m, travel);
      return [
        left + (x - 24 * m.flank - stagger - left) * far,
        base + (y + (line - 1.5) * (winter ? 21 : 18) - base) * far,
      ];
    }
    return [
      x - (24 * m.flank + stagger) * far,
      y + (line - 1.5) * (16 + (winter ? 5 : 2) * far) * spread,
    ];
  }
  // The three routes share one bridge. Their centre lines can be a full
  // lane apart in winter, so keep the files level until the far bank.
  const level = road.points[0]![1];
  if (travel <= approach) y = level;
  else if (travel < approach + 140)
    y += (level - road.points[1]![1]) * (1 - (travel - approach) / 140);

  // Separate the files perpendicular to their first turn off the bridge.
  const fork = Math.max(0, Math.min(1, (travel - 350) / 100, (665 - travel) / 120));
  if (m.role === 6) y += fork * (4 + 9 * file);
  if (m.role === 5 && road.stops[1] !== approach) x += fork * 6 * (2 * file - 1);
  const turn = 490;
  const rounding = drake && travel > turn;
  if (rounding) {
    // Round the furnace in four files. The last straight drops almost
    // vertically into the clearing and used to run through the front rank.
    const u = (travel - turn) / (road.length - turn);
    const [left, base] = position(road, turn);
    const [right, end] = road.points.at(-1)!;
    x = left + (right - left) * u;
    y = base + (end - base) * u - 58 * 4 * u * (1 - u);
  }
  const path = m.role === 5 ? 0 : m.role === 7 ? 1 : 2;
  const lane = (path * 2 + file - 2.5) * 16;
  const side = m.role === 5 ? -1 : m.role === 7 ? 1 : 0;
  const bend = Math.max(0, Math.min(1, (travel - 315) / 185));
  const sideStep = (side * 25 + (file - 0.5) * (m.role === 6 ? -15 : 17)) * bend;
  // The wide clearings beyond a level bridge have room for staggered ranks.
  const spread = room(m);
  const setback = approachSetback(m);
  const row = path * 2 + file;
  const deck = 566 + row * 14;
  if (travel < approach) {
    const [left, base] = quayPlace(m.quaySlot!);
    const w = travel / approach;
    // Pass beside the waiting row, then fit all six files between the rails.
    // The corner place needs a shorter first stride to turn onto the planks.
    const bendAtEdge =
      left === 1000 && row === 5 ? Math.min(travel / 72, 1, (approach - travel) / 240) * 13 : 0;
    const leftAt = left - bendAtEdge + (x - travel + approach - setback - left) * w + sideStep;

    const clearance = left === 1000 ? 0 : quayClearance[row]!;
    const quay = base + Math.min(1, travel / 28) * clearance;
    const entry = Math.max(0, Math.min(1, (leftAt - 1000) / 60));
    const exit = bankExit(leftAt);

    return [leftAt, quay + (deck - quay) * entry + (y + lane - deck) * exit];
  }
  const open = Math.max(
    0,
    Math.min(
      1,
      (travel - (m.role === 6 ? 510 : 520)) /
        (m.role === 6 ? 160 : Math.min(190, road.length - 520)),
    ),
  );

  const stance = (line - 1.5) * ((rounding ? 19 : winter ? 21 : 18) + 8 * spread);
  const rank =
    stagger + m.flank * (m.role === 6 ? 30 : 24) + spread * (m.flank * 20 + (line % 2) * 21);
  const fan = rounding ? Math.min(1, (travel - turn) / 90) : open;
  const point: [number, number] = [
    x + (sideStep - setback) * (1 - open) - rank * open,
    y + lane * (1 - fan) + stance * fan,
  ];
  if (
    road.stairStart == null ||
    !road.stairEnd ||
    road.stops[1] !== approach ||
    travel <= approach + 5
  )
    return onBank(point, deck);
  // On the sun stair, measure each rank back along the path. Keeping
  // the file perpendicular to the bend stops a rear rank cutting the hedge.
  const w = Math.min(
    1,
    (travel - approach - 5) / (road.stairStart - approach - 5 + spread * m.flank * 20),
  );
  const at = stairTravel(m, travel);
  const [left, base] = position(m.road, at);
  const split = Math.min(
    1,
    Math.max(0, (travel - approach) / 55),
    Math.max(0, (610 - travel) / 90),
  );
  const [x1, y1] = position(m.road, at - 55),
    [x2, y2] = position(m.road, at + 55);
  const width = ((line - 1.5) * (18 + spread * 3)) / Math.hypot(x2 - x1, y1 - y2);
  return onBank(
    [
      point[0] * (1 - w) + (left + width * (y1 - y2)) * w,
      point[1] * (1 - w) + (base + width * (x2 - x1)) * w + side * split * 16,
    ],
    deck,
  );
}

// A rear rank can still be on the planks when its route starts turning.
function bankExit(left: number) {
  return Math.max(0, Math.min(1, (left - 1300) / 52));
}

function onBank(point: [number, number], deck: number): [number, number] {
  const exit = bankExit(point[0]);
  if (exit === 1) return point;
  return [point[0], deck + (point[1] - deck) * exit];
}

export function stairTravel(m: Walker, travel: number) {
  const lead = room(m) * (20 * m.flank + (m.wave % 4 >= 2 ? 21 : 0));
  return travel - lead - 24 * m.flank * Math.min(1, Math.max(0, (travel - approach - 5) / 220));
}

// A pack can fall for several citizens on one tick. Let the rear rank
// (nearest the quay) start back first when their road distances coincide.
export function returnStep(crew: Walker[], member: Walker, step: number) {
  // A finished mill worker can pass the hands still winding. Waiting for
  // every later wave to turn first would strand the whole file.
  if (millFile(member) && !member.recall) return step;
  // A recalled hunter turns alone. Take short steps between the ranks in
  // the clearing instead of waiting for the whole file to turn.
  if (member.recall) {
    const crowded =
      member.progress > 490 &&
      crew.some(
        (m) =>
          m !== member && m.role === member.role && Math.abs(m.progress - member.progress) < 125,
      );
    return crowded ? Math.min(step, 3) : step;
  }
  for (const other of crew) {
    // Clear one rank before cutting across the normal return to the arch.
    if (
      member.road.refuge &&
      member.progress === member.road.length &&
      other.role === member.role &&
      !other.returnRoad &&
      !other.rescue &&
      other.direction < 0 &&
      other.wave > member.wave &&
      other.progress > other.road.length - 24
    )
      return 0;
    if (
      other === member ||
      other.role !== member.role ||
      other.rescue ||
      !!other.returnRoad !== !!member.returnRoad ||
      other.progress <= 0 ||
      !!other.road.refuge !== !!member.road.refuge
    )
      continue;
    const gap = member.progress - other.progress;
    if (member.road.refuge) {
      // Each path ends at a different waiting place. Compare distance to
      // the last common stone while the carriers share the abbey road.
      const spacing = gap + other.road.stops[2]! - member.road.stops[2]!;
      if (other.direction === -1 && (spacing > 0 || (spacing === 0 && other.wave > member.wave)))
        step = Math.min(step, Math.max(0, spacing - 42));
    } else if (other.wave > member.wave || (member.progress < approach && other.direction < 0)) {
      const files = member.returnRoad ? 4 : 2;
      if (other.wave % files !== member.wave % files) continue;
      const spacing = member.returnRoad ? gap + other.road.stops[2]! - member.road.stops[2]! : gap;
      // The row behind us stands across the exit from this stance.
      // Walkers still on the approach can pass in the opposite direction.
      if (other.direction > 0) {
        if (
          other.wave === member.wave + 4 &&
          spacing >= 0 &&
          spacing < 44 &&
          member.progress > member.road.length - 45
        )
          return 0;
        continue;
      }
      if (!member.returnRoad && member.progress < approach && other.progress < approach) {
        const distance = approachLeft(member) - approachLeft(other);
        if (distance > 0) step = Math.min(step, Math.max(0, distance - 32));
      } else if (spacing >= 0)
        step = Math.min(step, Math.max(0, spacing - (member.returnRoad ? 35 : 44)));
    }
  }
  return step;
}
// Two files per trail. Fill the next pair of files when a party has
// more requests than fit in its own rows. Keep the gangway endpoints.
export function arrange(crew: Assignment[]) {
  const capacity = quayCapacity(crew.length);
  const free = new Set(Array.from({ length: capacity }, (_, i) => i));
  const files = Array.from({ length: quayRows }, (_, row) => quayFile(row, crew.length));
  const scouts = crew.filter((m) => m.partySize).sort((a, b) => a.wave - b.wave);
  for (const m of scouts) {
    const row = (m.role === 5 ? 0 : m.role === 7 ? 2 : 4) + (m.wave % 2);
    for (let k = 0; k < quayRows; k++) {
      for (const i of files[(row + k) % quayRows]!)
        if (free.delete(i)) {
          m.quaySlot = i;
          break;
        }
      if (m.quaySlot !== undefined) break;
    }
    if (m.quaySlot === undefined) throw Error("Quay full");
  }
  for (const m of crew)
    if (!m.partySize && m.role < 2) {
      const next = free.values().next().value;
      if (next === undefined) throw Error("Quay full");
      m.quaySlot = next;
      free.delete(next);
    }
}

const approach = 385;
const quayClearance = [14, 11, 11, 9, -9, -9];

// Spread ordinary hunting parties across the clearing. Very large single-trail
// parties need the compact ranks to leave the back row on the path.
function room(m: Walker) {
  const size = m.partySize ?? 0;
  const road = m.road.trail ?? m.road;
  if (road.stops[1] !== approach || size < 10 || size > 22) return 0;
  return Math.min(1, (size - 8) / 6);
}
function approachSetback(m: Walker) {
  const gap = m.role === 6 ? 22 : m.role === 7 ? 14 : 0;
  // Glass carriers already leave one tick farther apart. Keep the rear
  // ranks closer to their file so they can turn back past a stopped load.
  const stride = m.role === 6 ? 16 : 24;
  return gap + room(m) * (m.flank * stride + (m.role === 7 ? 20 : 0));
}
// Returning files converge from different starts. Compare the distance
// along the bridge axis before the bends at the ends of the planks.
function approachLeft(m: Walker) {
  const left = quayPlace(m.quaySlot!)[0];
  const setback = approachSetback(m);
  return left + ((1370 - setback - left) * m.progress) / approach;
}
function delay(m: Walker) {
  // With a two-tick gap a rank starts together. Walking from its place accounts
  // for the rest of the interval before the bridge.
  if (m.direction > 0 && m.partySize && m.partySize <= 22) return 2 * m.wave - m.flank;
  const [x] = quayPlace(m.quaySlot!);
  return Math.max(0, Math.round((985 - x) / 6));
}
export function iceRelease(m: Walker, gap: number) {
  if (!m.partySize) return m.wave * gap;
  // Keep a single party on the narrow shortcut before the lift opens.
  if (m.partySize > 22) {
    const trip = Math.ceil((2 * (m.road.trail ?? m.road).length) / 5.2);
    return m.wave * 7 + Math.floor(m.wave / 16) * trip;
  }
  return m.wave * Math.max(7, gap);
}

// Calder has three exits. Only hunters taking the same path queue together.
export function yardWait(m: Walker, gap: number, crew: readonly Assignment[]) {
  if (m.partySize) {
    // More than a full file on one trail needs the return lane clear.
    if (m.partySize > 30) return wait(m, gap);
    return Math.min(wait(m, gap), 2 * m.wave);
  }
  // Smaller crews number departures across all three paths.
  const ahead = crew.filter((other) => other.role === m.role && other.wave < m.wave).length;
  return Math.min(m.wave * gap, ahead * gap + m.role - 5);
}

export function wait(m: Walker, gap: number, firstLift = false) {
  if (!m.partySize) return m.wave * gap;
  if (m.partySize > 22) {
    // Allow six ticks between arrivals at the fork. Rear ranks spend
    // part of that interval walking from their places. Keep at least
    // seven ticks between pairs even when the quay files wrap around.
    const release = Math.max(Math.floor((7 * m.wave) / 2), 6 * m.wave - 2 - delay(m));
    // Beyond a full 30-hand mill crew, allow another three ticks per turn.
    const winding = m.role === 6 ? Math.max(0, m.wave - 30) * 3 : 0;
    return release + winding;
  }
  const order = m.wave * Math.max(gap, m.role === 6 ? 3 : 2);
  // Give the upper hunt 36 ticks (18 hunters at two ticks each). The
  // slower glass file follows 16 ticks later, leaving 28 of the initial
  // 80 dispatch ticks for the back row to leave.
  const start = m.partySize < 10 || m.role === 5 ? 0 : m.role === 7 ? 36 : 52;
  // Beyond five ranks, the front carriers otherwise meet the flood on
  // their return. Overlap the opening files by one 16-tick interval.
  const overlap = firstLift && m.partySize > 20 && start ? 16 : 0;
  return start - overlap + Math.max(0, order - delay(m));
}
export function pace(m: Walker, step: number) {
  if (m.road.refuge || m.returnRoad) return step;
  if (m.progress >= approach) {
    if (m.direction > 0 || m.progress - step >= approach) return step;
    const straight = m.progress - approach;
    return straight + ((step - straight) * approach) / (approach + 5.2 * delay(m));
  }
  return (step * approach) / (approach + 5.2 * delay(m));
}

// A turn on the shelf can cut across a rank still fighting. Keep the
// longitudinal distance and strike clock intact. Record both ends of a
// sidestep in tenths of a pixel, so a viewer joining mid-step can draw it.
type Scout = Walker & {
  prior: number;
  fighting?: boolean;
  transfer?: unknown;
  sidestep?: [number, number, number, number];
};
type Location = (m: Scout, travel: number) => [number, number];

export function offset(m: Scout, travel: number, [x, y]: [number, number]): [number, number] {
  if (!m.sidestep || !travel) return [x, y];
  const [left, top, right, bottom] = m.sidestep;
  const span = m.progress - m.prior;
  const w = span ? Math.max(0, Math.min(1, (travel - m.prior) / span)) : 1;
  return [x + (left + (right - left) * w) / 10, y + (top + (bottom - top) * w) / 10];
}

function stride(m: Scout, locate: Location) {
  const [x, y] = locate(m, m.progress);
  const [px, py] = locate(m, m.prior);
  const dx = (m.sidestep?.[2] ?? 0) / 10,
    dy = (m.sidestep?.[3] ?? 0) / 10;
  const moving = m.progress !== m.prior;
  const length = Math.hypot(dx, dy);
  // Recover one pixel towards the original file per walking tick.
  const keep = moving ? (length > 1 ? 1 - 1 / length : 0) : 1;
  return {
    m,
    x,
    y,
    moving,
    vx: x - px,
    vy: y - py,
    fromX: px + dx,
    fromY: py + dy,
    left: x + dx * keep,
    base: y + dy * keep,
  };
}
type Stride = ReturnType<typeof stride>;

function giveRoom(a: Stride, b: Stride) {
  if (!a.moving && !b.moving) return;
  const x = a.left - b.left,
    y = a.base - b.base;
  const gap =
    a.m.recall || b.m.recall
      ? 12
      : a.m.fighting || b.m.fighting
        ? 20
        : a.moving && b.moving
          ? 16
          : 10;
  if (x * x + y * y >= gap * gap) return;
  const d = Math.hypot(x, y);
  let nx = d ? x / d : 1,
    ny = d ? y / d : 0;
  const vx = a.vx - b.vx,
    vy = a.vy - b.vy;
  // When closing, step to the nearer side of the oncoming file.
  // Backing up along the path would trap two walkers facing one another.
  if (vx * vx + vy * vy > 1 && x * vx + y * vy < 0) {
    const side = (x * vy - y * vx > 0 ? 1 : -1) / Math.hypot(vx, vy);
    nx = vy * side;
    ny = -vx * side;
  }
  const push = (gap - d) / (a.moving && b.moving ? 2 : 1);
  if (a.moving) {
    a.left += nx * push;
    a.base += ny * push;
  }
  if (b.moving) {
    b.left -= nx * push;
    b.base -= ny * push;
  }
}

export function separate(crew: Scout[], locate: Location, speeds: Map<Scout, number>) {
  const feet: Stride[] = [];
  for (const m of crew) {
    if (!m.partySize) continue;
    if (!m.progress || m.transfer || m.rescue) {
      delete m.sidestep;
      continue;
    }
    feet.push(stride(m, locate));
  }
  // Three bounded passes in crew order let an adjacent file yield too.
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < feet.length; i++) for (let j = 0; j < i; j++) giveRoom(feet[i]!, feet[j]!);
    for (const foot of feet) {
      if (!foot.moving) continue;
      const reach = Math.min(16, foot.m.progress * (foot.m.recall ? 0.25 : 0.14));
      const radius = Math.hypot(foot.left - foot.x, foot.base - foot.y);
      if (radius > reach) {
        foot.left = foot.x + ((foot.left - foot.x) * reach) / radius;
        foot.base = foot.y + ((foot.base - foot.y) * reach) / radius;
      }
      // A sidestep on the planks must also stay between the rails.
      if (
        !foot.m.returnRoad &&
        foot.m.road.stops[1] === approach &&
        foot.left >= 1055 &&
        foot.left <= 1305
      )
        foot.base = Math.min(643, Math.max(563, foot.base));
      const dx = foot.left - foot.fromX,
        dy = foot.base - foot.fromY;
      const limit = (speeds.get(foot.m) ?? 0) * 1.18;
      if (dx * dx + dy * dy > limit * limit) {
        const k = limit / Math.hypot(dx, dy);
        foot.left = foot.fromX + dx * k;
        foot.base = foot.fromY + dy * k;
      }
    }
  }
  for (const { m, x, y, left, base } of feet) {
    // Never leave the adjacent file or change the reserved quay place.
    const reach = 20;
    const dx = left - x,
      dy = base - y;
    const scale = 10 * Math.min(1, reach / (Math.hypot(dx, dy) || 1));
    const u = m.sidestep?.[2] ?? 0,
      v = m.sidestep?.[3] ?? 0;
    const nextX = Math.round(dx * scale),
      nextY = Math.round(dy * scale);
    if (u || v || nextX || nextY) m.sidestep = [u, v, nextX, nextY];
    else if (m.sidestep) delete m.sidestep;
  }
}
