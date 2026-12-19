import { sites } from "./destinations.ts";
import { type Point, position, type Route } from "./routes.ts";

// The first clear ground is past the wheels on Tin and beyond the fork
// on Pears and Flax. Other destinations share one of these five approaches.
const starts = { pears: 92, flax: 114, reeds: 35, silver: 39, tin: 80 };
type Road = keyof typeof starts;
const approaches = new Map<string, Road>();
for (const id of Object.keys(starts) as Road[]) {
  const [first, second] = sites.find((site) => site.id === id)!.points;
  for (const site of sites) {
    if (
      site.points[0]![0] === first![0] &&
      site.points[0]![1] === first![1] &&
      site.points[1]![0] === second![0] &&
      site.points[1]![1] === second![1]
    )
      approaches.set(site.id, id);
  }
}

export type Place = {
  road: Road;
  side: -1 | 1;
  rank: number;
  // A step to the next place takes six ticks. Store whole ticks so the
  // last footfall always lands on the same point after a restart.
  remaining: number;
  previous: number;
  entering?: number;
};
type Approach = Pick<Place, "road" | "side"> & {
  distance: number;
  ticks: number;
  left: number;
  paused?: true;
};
type Scout = {
  site: { id: string; road: Route };
  index: number;
  run: number;
  recall: boolean;
  bundle: number;
  quay?: Place;
  approach?: Approach;
  delay: number;
  state: string;
  deckAt: number;
};
const stride = 6;
const spacing = 13;

export function join(crew: Scout[], member: Scout) {
  if (crew.length <= 20 || member.quay) return;
  const road = approaches.get(member.site.id);
  if (!road) return;
  let left = 0;
  let right = 0;
  for (const { quay } of crew) {
    if (quay?.road !== road) continue;
    if (quay.side === -1) left++;
    else right++;
  }
  const side = left <= right ? -1 : 1;
  const rank = Math.min(left, right);
  const tail = crew.find(
    ({ quay }) => quay?.road === road && quay.side === side && quay.rank === rank - 1,
  )?.quay;
  const remaining = tail?.remaining ?? 0;
  member.quay = { road, side, rank, remaining, previous: remaining };
}

// A cancellation can open a second gap before the first step has finished.
// Preserve the distance still to walk rather than snapping to the new rank.
export function leave(crew: Scout[], member: Scout) {
  const place = member.quay;
  if (!place) return;
  delete member.quay;
  for (const { quay } of crew) {
    if (quay?.road !== place.road || quay.side !== place.side || quay.rank <= place.rank) continue;
    quay.rank--;
    quay.remaining += stride;
    quay.previous += stride;
  }
}

export function step(place: Place) {
  place.previous = place.remaining;
  if (place.remaining) place.remaining--;
}

export function valid(crew: Scout[]) {
  if (!Array.isArray(crew)) return false;
  const files = new Map<string, Set<number>>();
  for (const { quay, approach, deckAt } of crew) {
    if (approach !== undefined) {
      if (
        crew.length <= 20 ||
        quay !== undefined ||
        deckAt ||
        !approach ||
        typeof approach.road !== "string" ||
        !Object.hasOwn(starts, approach.road) ||
        (approach.side !== -1 && approach.side !== 1) ||
        !Number.isSafeInteger(approach.distance) ||
        approach.distance < 1 ||
        approach.distance > (114 + spacing * crew.length) * 6 ||
        approach.ticks !== duration(approach.distance) ||
        !Number.isSafeInteger(approach.left) ||
        approach.left < 0 ||
        (approach.paused !== undefined && (approach.paused !== true || approach.left < 4)) ||
        approach.left >= approach.ticks
      )
        return false;
    }
    if (quay === undefined) continue;
    if (
      crew.length <= 20 ||
      deckAt ||
      !quay ||
      typeof quay.road !== "string" ||
      !Object.hasOwn(starts, quay.road) ||
      (quay.side !== 1 && quay.side !== -1) ||
      !Number.isSafeInteger(quay.rank) ||
      quay.rank < 0 ||
      !Number.isSafeInteger(quay.remaining) ||
      !Number.isSafeInteger(quay.previous) ||
      quay.remaining < 0 ||
      quay.previous < quay.remaining ||
      quay.previous > quay.remaining + 1 ||
      quay.previous + stride * quay.rank >= stride * crew.length ||
      (quay.entering !== undefined &&
        (!Number.isSafeInteger(quay.entering) || quay.entering < 0 || quay.entering >= entryTicks))
    )
      return false;
    const key = quay.road + quay.side;
    const ranks = files.get(key) ?? new Set<number>();
    if (ranks.has(quay.rank)) return false;
    ranks.add(quay.rank);
    files.set(key, ranks);
  }
  for (const ranks of files.values())
    for (const rank of ranks) if (rank >= ranks.size) return false;
  return true;
}

// On Tin the wheel is beside the inside file. Put its first place half
// a stride farther up the road by starting the opposite file first.
function offset(road: Road, side: number) {
  return (road === "tin" ? -9 : 9) * side;
}

export function point(roads: Map<string, Route>, place: Place, fraction: number): Point {
  const { road, side, rank, previous, remaining } = place;
  const progress = previous + (remaining - previous) * fraction;
  const units = rank + Math.floor(progress / stride) + (side === 1 ? 0.5 : 0);
  const at = starts[road] + spacing * units;
  const path = roads.get(road)!;
  // Walk a straight step between marks. Sampling a new normal on every
  // frame made the outer file lurch around the bend on Tin.
  const first = lane(path, at, offset(road, side));
  const part = (progress % stride) / stride;
  if (!part) return first;
  const [x, y] = lane(path, at + spacing, offset(road, side));
  return [first[0] + (x - first[0]) * part, first[1] + (y - first[1]) * part];
}

function lane(path: Route, at: number, offset: number): Point {
  const [x, y] = position(path, at);
  if (!offset) return [x, y];
  const [a, b] = position(path, at - 1);
  const [c, d] = position(path, at + 1);
  const normal = offset / Math.hypot(c - a, d - b);
  return [x - (d - b) * normal, y + (c - a) * normal];
}

export function arrange(crew: Scout[]) {
  if (crew.length <= 20) return;
  const next = new Map<Road, number>();
  for (const m of crew) {
    if (!m.delay) continue;
    join(crew, m);
    if (!m.quay) continue;
    // Let the first walkers cross the outer files before releasing the four
    // independent approaches. Pears and Flax share the last bend.
    const lane = channel(m.quay.road, 0)!;
    m.delay = Math.min(m.delay, Math.max(60, next.get(lane) ?? 0));
    next.set(lane, m.delay + 5);
  }
}

// Distances are in sixths of a road unit. Allow four ticks to leave
// the outside lane before walking down the centre to the ramp.
function distance(p: Place) {
  return (
    stride * starts[p.road] + spacing * (stride * p.rank + p.remaining + (p.side === 1 ? 3 : 0))
  );
}
function duration(units: number) {
  return 4 + Math.ceil(units / 15);
}

const entryTicks = 14;
// The longest opening file ends 198 units out on Reeds. Allow room
// for a returning walker to turn into the tail before lanes fan out.
const clearRoad = 220;
export function laneWidth(size: number, travel: number) {
  return Math.min(1, Math.max(0, travel - (size > 20 ? clearRoad : 0)) / 35);
}
// Only divert an empty-handed recall in a crowd. Deliveries, short
// returns and the last dash before the siege keep their direct route.
function returning(crew: Scout[]) {
  const near = crew.filter(
    (m) =>
      m.state === "back" && m.recall && !m.bundle && !m.quay && !m.approach && m.run <= clearRoad,
  );
  if (near.length < 6 && !crew.some((m) => m.quay && m.state === "home")) return;
  // While a departure column owns the ramp, keep taking the normal route
  // to unload. Only assemble files for a wave of recalls coming back together.
  if (crew.some((m) => m.deckAt && m.state === "out")) return;
  for (const m of near) {
    join(crew, m);
    const p = m.quay;
    if (!p) continue;
    const gap = m.run - distance(p) / stride;
    if (gap < 18 || gap > 22 || p.remaining) delete m.quay;
    else p.entering = entryTicks;
  }
}

// Pears and Flax share the final bend into the gate.
function channel(road: Road | undefined, run: number) {
  return road === "flax" && run < 90 ? "pears" : road;
}

function approachAt(a: Approach, left: number) {
  return (a.distance / stride) * Math.min(1, left / (a.ticks - 4));
}
export function advance(crew: Scout[], held: boolean, beforeSiege: boolean) {
  if (beforeSiege) returning(crew);
  for (const m of crew) if (m.approach?.left === 0) delete m.approach;
  let head: Scout | undefined;
  // Leave room for deliveries already on their way to the gate. The
  // ramp takes one worker every five ticks, including direct arrivals.
  const direct = crew.filter(
    (m) =>
      !m.quay &&
      !m.approach &&
      !m.deckAt &&
      (m.state === "home" || (m.state === "back" && m.recall && m.run < 150)),
  );
  const pause = new Set<Scout>();
  const gate = direct.filter((m) => m.state === "home").length;
  // A recall can also catch people in the centre lane, inside the
  // first file places. Move the whole lane in order, closest first.
  const arrivals: number[] = [];
  const walks = crew.filter((m) => m.approach);
  const near =
    beforeSiege && !held && direct.length >= 3 && !crew.some((m) => m.state === "out" && m.deckAt)
      ? direct.filter((m) => m.state === "back" && !m.bundle)
      : [];
  const front = new Map<Road, number>();
  const stopped = new Set<Road>();
  const along = (m: Scout) => (m.approach ? approachAt(m.approach, m.approach.left) : m.run);
  let crossing = false;
  for (const m of walks.concat(near).sort((a, b) => along(a) - along(b) || a.index - b.index)) {
    const a = m.approach;
    const run = along(m);
    const lane = channel(a?.road ?? approaches.get(m.site.id), run);
    const next = a ? approachAt(a, a.left - 1) : Math.max(0, run - 3.3);
    const ahead = lane && front.get(lane);
    const close = ahead !== undefined && next - ahead < 6;
    const busy = gate + arrivals.filter((t) => t < 4).length;
    if (a) {
      if (
        !held &&
        m.state !== "out" &&
        a.left >= 4 &&
        ((a.left === 4 && busy >= 3) || (close && (near.length || (lane && stopped.has(lane)))))
      ) {
        a.paused = true;
      } else {
        delete a.paused;
        a.left--;
      }
      arrivals.push(a.left);
    } else if (close || (run <= 20 && (busy >= 2 || crossing))) pause.add(m);
    else if (run <= 20) crossing = true;
    if (lane) {
      if (a?.paused || pause.has(m)) stopped.add(lane);
      front.set(lane, stopped.has(lane) ? run : next);
    }
  }
  for (const m of crew) {
    const p = m.quay;
    if (!p) continue;
    if (p.entering !== undefined) {
      if (p.entering > 0) {
        p.entering--;
        continue;
      }
      delete p.entering;
    }
    const ticks = duration(distance(p));
    if (m.state === "home" || (m.state === "back" && m.recall)) {
      if (
        held ||
        p.rank ||
        p.remaining ||
        gate >= 2 ||
        arrivals.some((at) => (m.state === "home" ? ticks < at + 5 : Math.abs(ticks - 1 - at) < 5))
      )
        continue;
      if (
        crew.some(
          (a) => a.quay?.road === p.road && a.quay.side === p.side && a.quay.entering !== undefined,
        )
      )
        continue;
      if (m.state === "back" || direct.length > gate) {
        const due = direct.filter((a) => a.state === "home" || a.run <= ticks * 3.3).length;
        if (ticks < 5 * (1 + due + arrivals.filter((at) => at < ticks).length)) continue;
      }
      if (!head || ticks < duration(distance(head.quay!))) head = m;
    } else if (m.delay <= ticks && !p.remaining) depart(crew, m);
  }
  if (head) depart(crew, head);
  for (const m of crew) if (m.quay) step(m.quay);
  return pause;
}

function depart(crew: Scout[], member: Scout) {
  const p = member.quay!;
  const units = distance(p);
  const ticks = duration(units);
  member.approach = { road: p.road, side: p.side, distance: units, ticks, left: ticks - 1 };
  leave(crew, member);
}

export function pose(roads: Map<string, Route>, m: Scout, fraction: number) {
  const place = m.quay;
  const path = m.approach;
  if (!place && !path) return;
  function sample(f: number): Point {
    if (place) {
      const end = point(roads, place, f);
      if (place.entering === undefined) return end;
      const [x, y] = position(m.site.road, m.run);
      const left = (place.entering + 1 - f) / entryTicks;
      return [end[0] + (x - end[0]) * left, end[1] + (y - end[1]) * left];
    }
    const { road, side, distance, ticks, left } = path!;
    const elapsed = ticks - left - (path!.paused ? 0 : 1 - f);
    const at = (distance / stride) * Math.min(1, (ticks - elapsed) / (ticks - 4));
    return lane(roads.get(road)!, at, offset(road, side) * Math.max(0, 1 - elapsed / 4));
  }
  const [x, y] = sample(fraction);
  const [a, b] = sample(0);
  const [c, d] = sample(1);
  const phase = place
    ? (place.rank * stride + place.previous - fraction) / 12
    : (path!.left + 1 - fraction) / 12;
  return { x, y, dx: c - a, dy: d - b, phase };
}
