import type { createDeck, Seat } from "./deck.ts";
import { find as glassKit } from "./glass.ts";
import { fitted } from "./kiln.ts";
import type { Piece } from "./loot.ts";
import { position, type Route, route } from "./routes.ts";
import { available } from "./shifts.ts";

type Booking = { index: number; path: Route; face: number; begin: number };
type Commission = { maker: Client; client: Client; begin: number; paths: Route[] };
type Client = Seat & {
  loot?: Piece[];
  name: string;
  stash: number;
  inlay: number;
  grip: boolean;
  harness?: boolean;
  bootsFirst: boolean;
  client?: string | null;
  creditor?: string | null;
  lend?: boolean;
  requestFit?: boolean;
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
  lacing: boolean;
  laceAge: number;
  beat: number;
};
type Town = {
  crew: Client[];
  phase: string;
  travel: number;
  tick: number;
  expedition?: unknown;
  hawk?: { keeper: Client };
  commission?: Commission | null;
  notice: string[];
  kiln?: { maker: Client };
  freight?: { driver: Client; porter?: Client; smith?: Client };
  lastBasin?: { at: number; missing: string[]; fallen: string[] };
};
function sameRoute(path: Route | undefined, expected: Route) {
  return (
    !!path &&
    !(
      Object.keys(path).sort().join() !== "length,points,stops" ||
      path.length !== expected.length ||
      !Array.isArray(path.points) ||
      path.points.length !== expected.points.length ||
      !Array.isArray(path.stops) ||
      path.stops.length !== path.points.length ||
      expected.points.some(([x, y], i) => {
        const pt = path.points[i];
        return (
          !Array.isArray(pt) ||
          pt.length !== 2 ||
          pt[0] !== x ||
          pt[1] !== y ||
          path.stops[i] !== expected.stops[i]
        );
      })
    )
  );
}
const ids = ["gallery-west", "gallery-east", "lower-west", "lower-centre", "lower-east"];
export function createBenches(
  { berths, berth, deckAccess }: ReturnType<typeof createDeck>,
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

  function shopId(index: number) {
    return ids[index] ?? "rank-" + (index - shops.length);
  }
  function approach(seat: number): Booking {
    const [home, level] = berth({ index: seat });
    if (seat >= berths.length) {
      // Each group of five shares a worktop at the centre of its row.
      const offset = seat - berths.length;
      const index = shops.length + Math.floor(offset / 5);
      const stop = home + (2 - (offset % 5)) * 32;
      return {
        index,
        path: route([
          [home, level],
          [stop, level + 4],
        ]),
        face: 1,
        begin: 82,
      };
    }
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
    const queues: Booking[][] = [];
    for (const m of town.crew) {
      m.booking = m.settingTrip ? approach(m.seat ?? m.index) : null;
      if (m.booking) {
        queues[m.booking.index] ??= [];
        queues[m.booking.index]!.push(m.booking);
      }
    }
    for (const queue of queues) if (queue) schedule(queue);
  }
  function origin(b: Booking) {
    const start = b.path?.points?.[0];
    if (b.index >= shops.length) {
      const first = berths.length + (b.index - shops.length) * 5;
      for (let index = first; index < first + 5; index++) {
        const [x, y] = berth({ index });
        if (start?.[0] === x && start[1] === y) return index;
      }
      return -1;
    }
    return berths.findIndex(([x, y]) => start?.[0] === x && start[1] === y);
  }
  function bookingRecord(b: Booking) {
    return { shop: shopId(b.index), berth: origin(b), begin: b.begin };
  }
  function loanStart(queue: Booking[]) {
    return Math.max(100, ...queue.map((booking) => booking.begin + 106));
  }

  function loanJob(maker: Client, client: Client, begin: number) {
    const [left, floor] = shops[3]!;
    const paths = [maker, client].map((member, index) => {
      const [home, base] = berth(member),
        side = index ? 1 : -1;
      return route([
        [home, base],
        ...deckAccess([home, base]),
        [left + side * 58, 404],
        [left + side * 20, floor],
      ]);
    });
    const walk = Math.ceil(Math.max(...paths.map((path) => path.length)) / 4);
    if (begin + 61 + walk >= journeyTicks || begin < walk) return null;
    return { maker, client, begin, paths };
  }

  function bookCommission(town: Town) {
    const free = town.crew.filter((m) => berth(m)[1] > 310 && available(town, m, "loan"));
    const maker = free.find((m) => m.lend && m.stash > 0 && fitted(m) === 3 && !m.client);
    const client = free.find((m) => m.requestFit && !m.stash && !fitted(m) && !m.creditor);
    const queue = town.crew.flatMap((m) => (m.booking?.index === 3 ? [m.booking] : []));
    town.commission = maker && client ? loanJob(maker, client, loanStart(queue)) : null;
  }

  function commissionRecord(job: Commission) {
    const key = (m: Client) => ({ name: m.name, berth: m.seat ?? m.index });
    return { maker: key(job.maker), client: key(job.client), begin: job.begin };
  }

  function restoreCommission(town: Town, plain: boolean) {
    const raw = town.commission;
    if (raw == null) return;
    if (
      town.phase !== "travel" ||
      !Number.isSafeInteger(raw.begin) ||
      Object.keys(raw).sort().join() !== (plain ? "begin,client,maker" : "begin,client,maker,paths")
    )
      throw Error("Invalid glass commission");
    function worker(value: unknown) {
      const key = value as { name: string; berth: number };
      const m = town.crew.find((c) => c.name === key?.name);
      if (
        !m ||
        (plain
          ? Object.keys(key).sort().join() !== "berth,name" || key.berth !== (m.seat ?? m.index)
          : value !== m) ||
        !Number.isSafeInteger(m.seat ?? m.index) ||
        !berth(m) ||
        berth(m)[1] <= 310 ||
        m.reserved ||
        m.booking ||
        m.garden ||
        m.embroidery ||
        m.tailoring ||
        m === town.kiln?.maker ||
        m === town.hawk?.keeper ||
        m === town.freight?.driver ||
        m === town.freight?.porter ||
        m === town.freight?.smith
      )
        throw Error("Invalid commission worker");
      return m;
    }
    const maker = worker(raw.maker),
      client = worker(raw.client);
    const job = loanJob(maker, client, raw.begin);
    if (maker === client || !job) throw Error("Invalid commission schedule");
    if (
      !plain &&
      (!Array.isArray(raw.paths) ||
        raw.paths.length !== 2 ||
        job.paths.some((path, i) => !sameRoute(raw.paths[i], path)))
    )
      throw Error("Invalid legacy commission route");
    // Work runs before the travel counter advances. The loan is still
    // outstanding on the next landing until the client banks glass.
    const handed = town.travel > job.begin + 60;
    if (
      !Number.isSafeInteger(maker.stash) ||
      maker.stash < (handed ? 0 : 1) ||
      glassKit(client)?.state === "stored" ||
      client.stash !== 0 ||
      maker.lend !== !handed ||
      client.requestFit !== !handed ||
      typeof client.grip !== "boolean" ||
      client.harness ||
      client.inlay !== Number(handed) - Number(client.grip) ||
      client.inlay < 0 ||
      (handed
        ? maker.client !== client.name || client.creditor !== maker.name
        : maker.client != null || client.creditor != null)
    )
      throw Error("Invalid commission handoff");
    town.commission = job;
  }
  function commissionWork(town: Town & { commission: Commission }, member: Client, work: Work) {
    const { maker, client, begin, paths } = town.commission,
      craft = member === maker,
      age = town.travel - begin;
    const path = paths[Number(!craft)]!,
      along = Math.max(0, path.length - 4 * Math.max(0, -age, age - 61));
    [work.left, work.level] = position(path, along);
    member.walk += Math.hypot(work.left - work.prior, work.level - work.previous);
    member.face =
      along === path.length ? (craft ? 1 : -1) : Math.sign(work.left - work.prior) || member.face;
    work.beat = age;
    work.setting = craft && age >= 0 && age < 39;
    work.lacing = !craft && age >= 39 && age < 61;
    work.laceAge = age - 39;
    member.action = !along
      ? "Aboard"
      : age < 0
        ? "Going to the glass bench"
        : age > 61
          ? "Leaving the glass bench"
          : craft
            ? `Fitting ${client.name}`
            : `First fitting by ${maker.name}`;
    if (craft && age === 60) {
      maker.stash--;
      client.stash++;
      fitGlass(town, client);
      client.creditor = maker.name;
      maker.client = client.name;
      client.requestFit = false;
      maker.lend = false;
      town.notice = [
        maker.name,
        `Made ${client.bootsFirst ? "cleats" : "an inlay"} for ${client.name}`,
      ];
    }
  }

  function restoreBookings(town: Town, plainCommission = false) {
    if (plainCommission) restoreCommission(town, true);
    for (const m of town.crew) {
      if (
        (m.creditor != null &&
          (m.creditor === m.name ||
            town.crew.find((c) => c.name === m.creditor)?.client !== m.name)) ||
        (m.client != null &&
          (m.client === m.name || town.crew.find((c) => c.name === m.client)?.creditor !== m.name))
      )
        throw Error("Invalid glass debt");
    }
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
      if (
        !plain &&
        (!Number.isSafeInteger(raw.index) || raw.index < 0 || raw.index >= shops.length)
      )
        throw Error("Invalid legacy shop");
      const seat = plain ? raw.berth : origin(raw);
      if (
        !Number.isSafeInteger(seat) ||
        seat < 0 ||
        seat >= Math.max(berths.length, town.crew.length)
      )
        throw Error("Invalid bench berth");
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
        if (raw.shop !== shopId(job.index) || Object.keys(raw).sort().join() !== "begin,berth,shop")
          throw Error("Invalid bench record");
      } else {
        const path = raw.path;
        if (
          raw.face !== job.face ||
          raw.index !== job.index ||
          Object.keys(raw).sort().join() !== "begin,face,index,path" ||
          !sameRoute(path, job.path)
        )
          throw Error("Invalid legacy bench route");
      }
      m.booking = job;
    }
    if (!active) {
      if (town.commission != null) throw Error("Invalid commission phase");
      return;
    }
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
    // The maker qualified before the Basin detour. A lost kit can leave
    // the loan booked even though the maker no longer wears three fittings.
    const maker = town.commission?.maker;
    if (maker && fitted(maker) !== 3 && !(lost.has(maker.name) && fitted(maker) === 0))
      throw Error("Invalid commission fittings");
    const stations = new Set(town.crew.flatMap((m) => (m.booking ? [m.booking.index] : [])));
    if (town.commission) stations.add(3);
    for (const index of stations) {
      const loan = index === 3 ? town.commission : null;
      if (!loan && !town.crew.some((m) => m.booking?.index === index)) continue;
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
        valid =
          (!loan || loan.begin === loanStart(queue)) &&
          clients.every((m, i) => !m.booking || m.booking.begin === queue[i]!.begin);
      }
      if (!valid) throw Error("Invalid bench queue");
    }
    if (!plainCommission) restoreCommission(town, false);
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
        ? age > 34
          ? "Finishing at the bench"
          : "Clasping the mantle"
        : "Setting glass"
      : along
        ? age < 0
          ? "Taking glass to the bench"
          : "Returning from the bench"
        : "Aboard";
    if (age === 34) fitGlass(town, member);
  }

  return {
    shops,
    bookShops,
    benchWork,
    bookingRecord,
    restoreBookings,
    bookCommission,
    commissionWork,
    commissionRecord,
  };
}
