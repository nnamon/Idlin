import type { createDeck, Seat } from "./deck.ts";
import { position, type Route, route } from "./routes.ts";

type Booking = { index: number; path: Route; face: number; begin: number };
type Client = Seat & {
  name: string;
  reserved?: boolean;
  garden?: boolean;
  embroidery?: unknown;
  settingTrip?: boolean;
  tailoring?: boolean;
  booking?: Booking | null;
  walk: number;
  face: number;
  action: string;
};
type Work = {
  left: number;
  level: number;
  prior: number;
  previous: number;
  setting: boolean;
  beat: number;
};
type Town = {
  crew: Client[];
  phase: string;
  travel: number;
  tick: number;
  expedition?: unknown;
  hawk?: { keeper: Client };
  commission?: { maker: Client; client: Client };
  kiln?: { maker: Client };
  freight?: { driver: Client; porter?: Client; smith?: Client };
  lastBasin?: { at: number; missing: string[]; fallen: string[] };
};
const ids = ["gallery-west", "gallery-east", "lower-west", "lower-centre", "lower-east"];
export function createBenches(
  { berths, deckAccess }: ReturnType<typeof createDeck>,
  journeyTicks: number,
  fitGlass: (town: { travel: number }, member: Client) => void,
) {
  const shops: [number, number, number][] = [
    [381, 256, 1],
    [495, 250, -1],
    [185, 384, 1],
    [433, 433, -1],
    [568, 387, 1],
  ];

  function approach(seat: number): Booking {
    if (!Number.isSafeInteger(seat) || !berths[seat]) throw Error("Invalid bench berth");
    const [home, level] = berths[seat]!;
    const index = level < 310 ? (home < 330 ? 0 : 1) : home < 320 ? 2 : home < 575 ? 3 : 4;
    const [left, base, face] = shops[index]!,
      stop = left - 20 * face;
    const path =
      index === 3
        ? route([
            [home, level],
            [home < left ? 397 : 497, 410],
            [stop, base],
          ])
        : route([
            [home, level],
            ...deckAccess([home, level]),
            [home + (stop - home) * 0.74, level < 310 ? 284 : 401],
            [stop, base],
          ]);

    return { index, path, face, begin: 82 + index * 5 };
  }
  // Leave the last client forty ticks to fit the piece and time to return.
  function schedule(queue: Booking[]) {
    if (queue.length < 2) return;
    const first = queue[0]!.begin;
    const gap = Math.min(
      106,
      ...queue
        .slice(1)
        .map((booking, i) =>
          Math.floor((journeyTicks - 41 - first - Math.ceil(booking.path.length / 4.8)) / (i + 1)),
        ),
    );
    for (const [i, b] of queue.entries()) b.begin = first + i * gap;
  }
  function bookShops(town: Town) {
    const queues = shops.map((): Booking[] => []);
    for (const m of town.crew) {
      m.booking = m.settingTrip ? approach(m.seat ?? m.index) : null;
      if (m.booking) queues[m.booking.index]!.push(m.booking);
    }
    for (const queue of queues) schedule(queue);
  }
  function origin(b: Booking) {
    const start = b.path?.points?.[0];
    return berths.findIndex(([x, y]) => start?.[0] === x && start[1] === y);
  }
  function bookingRecord(b: Booking) {
    return { shop: ids[b.index], berth: origin(b), begin: b.begin };
  }
  function restoreBookings(town: Town) {
    const active = town.phase === "travel";
    const occupied = (m: Client) =>
      m.reserved ||
      m.garden ||
      m.embroidery ||
      m === town.hawk?.keeper ||
      m === town.commission?.maker ||
      m === town.commission?.client ||
      m === town.kiln?.maker ||
      m === town.freight?.driver ||
      m === town.freight?.porter ||
      m === town.freight?.smith;
    const used = new Set<number>();
    for (const m of town.crew) {
      const raw = m.booking as Booking | { shop: string; berth: number; begin: number } | null;
      if (!!m.settingTrip !== (raw != null)) throw Error("Invalid bench assignment");
      if (raw == null) continue;
      if (typeof raw !== "object" || Array.isArray(raw)) throw Error("Invalid bench record");
      const plain = "shop" in raw;
      const seat = plain ? raw.berth : origin(raw);
      const job = approach(seat);
      if (used.has(seat) || (active && (occupied(m) || seat !== (m.seat ?? m.index))))
        throw Error("Invalid bench assignment");
      used.add(seat);
      if (
        !Number.isSafeInteger(raw.begin) ||
        raw.begin < job.begin ||
        raw.begin + 40 >= journeyTicks
      )
        throw Error("Invalid bench time");
      job.begin = raw.begin;
      if (plain) {
        if (raw.shop !== ids[job.index] || Object.keys(raw).sort().join() !== "begin,berth,shop")
          throw Error("Invalid bench record");
      } else {
        const path = raw.path;
        if (
          raw.face !== job.face ||
          raw.index !== job.index ||
          Object.keys(raw).sort().join() !== "begin,face,index,path" ||
          Object.keys(path).sort().join() !== "length,points,stops" ||
          path.length !== job.path.length ||
          !Array.isArray(path.points) ||
          path.points.length !== job.path.points.length ||
          !Array.isArray(path.stops) ||
          path.stops.length !== path.points.length ||
          job.path.points.some(([x, y], i) => {
            const pt = path.points[i];
            return (
              !Array.isArray(pt) ||
              pt.length !== 2 ||
              pt[0] !== x ||
              pt[1] !== y ||
              path.stops[i] !== job.path.stops[i]
            );
          })
        )
          throw Error("Invalid legacy bench route");
      }
      m.booking = job;
    }
    if (!active) return;
    if (!Number.isSafeInteger(town.travel) || town.travel < 0 || town.travel >= journeyTicks)
      throw Error("Invalid bench travel");
    const seats = new Set(town.crew.map((m) => m.seat ?? m.index));
    if (seats.size !== town.crew.length) throw Error("Invalid bench seating");
    const basin = town.lastBasin;
    // A lost trade-in cancels a fitting without moving anyone else's start time.
    const lost =
      !town.expedition &&
      basin?.at === town.tick - town.travel &&
      Array.isArray(basin.fallen) &&
      Array.isArray(basin.missing)
        ? new Set([...basin.fallen, ...basin.missing])
        : new Set<string>();
    for (const index of shops.keys()) {
      if (!town.crew.some((m) => m.booking?.index === index)) continue;
      const cancelled = town.crew.filter(
        (m) =>
          !m.booking &&
          !occupied(m) &&
          lost.has(m.name) &&
          approach(m.seat ?? m.index).index === index,
      );
      // At most five distinct berths serve one shop. Try only the possible
      // cancellations there, keeping each original place in crew order.
      let valid = false;
      for (let mask = 0; mask < 2 ** cancelled.length && !valid; mask++) {
        const clients = town.crew.filter(
          (m) =>
            m.booking?.index === index ||
            (cancelled.includes(m) && mask & (1 << cancelled.indexOf(m))),
        );
        const queue = clients.map((m) => approach(m.seat ?? m.index));
        schedule(queue);
        valid = clients.every((m, i) => !m.booking || m.booking.begin === queue[i]!.begin);
      }
      if (!valid) throw Error("Invalid bench queue");
    }
  }
  function benchWork(town: { travel: number }, member: Client & { booking: Booking }, work: Work) {
    const { path, face, begin } = member.booking,
      age = town.travel - begin;
    const along = Math.max(0, path.length - 4.8 * Math.max(0, -age, age - 40));
    [work.left, work.level] = position(path, along);
    member.walk += Math.hypot(work.left - work.prior, work.level - work.previous);
    work.setting = age >= 1 && age <= 39;
    work.beat = age - 1;
    member.face = age >= 0 && age <= 40 ? face : Math.sign(work.left - work.prior) || member.face;
    member.action = work.setting
      ? member.tailoring
        ? "Clasping the mantle"
        : "Setting glass"
      : along
        ? age < 0
          ? "Taking glass to the bench"
          : "Returning from the bench"
        : "Aboard";
    if (age === 34) fitGlass(town, member);
  }

  return { shops, bookShops, benchWork, bookingRecord, restoreBookings };
}
