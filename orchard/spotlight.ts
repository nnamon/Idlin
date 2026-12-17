// The owner records only public facts. A spectator's pointer and Follow
// selection never participate in the schedule.
export const callTicks = 60;
export const callLimit = 4;
type Call = { name: string; at: number; start: number; slot?: number };
const ranks = {
  danger: 0,
  target: 1,
  fight: 2,
  rare: 3,
  jewel: 3,
  flood: 4,
  fitting: 5,
  delivery: 6,
  quiet: 7,
} as const;
type Reason = keyof typeof ranks;
type Event = { name: string; reason: Reason; at: number; slot?: number };
type Town = {
  tick: number;
  crew: { name: string }[];
  calls?: Call[];
  highlights?: Event[];
  news?: Event[];
  rotation?: string[];
};
function compare(a: Call, b: Call) {
  return a.at - b.at || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
}
// Reassign only calls made this tick. Older calls keep their place even
// when the same account sends another order while waiting.
export function call(town: Town, name: string) {
  if (!town.crew.some((m) => m.name === name)) return false;
  town.calls ??= [];
  const calls = town.calls;
  if (calls.some((c) => c.name === name)) return true;
  calls.push({ name, at: town.tick, start: town.tick });
  calls.sort(compare);
  const lanes = Array<number>(callLimit).fill(town.tick);
  for (const c of calls) {
    const lane = lanes.indexOf(Math.min(...lanes));
    if (c.at === town.tick) c.start = lanes[lane]!;
    lanes[lane] = c.start + callTicks;
    if (c.at === town.tick) delete c.slot;
  }
  reserve(town);
  return true;
}
export function active(town: Town) {
  return (town.calls ?? []).filter((c) => c.start <= town.tick && town.tick < c.start + callTicks);
}
function pair(town: Town) {
  const calls = active(town);
  const offset = calls.length > 2 ? (Math.floor(town.tick / 30) % 2) * 2 : 0;
  return calls.slice(offset, offset + 2);
}
// A call can arrive between samples. Keep its own highlight's row if it
// has one, then leave the highest priority highlights in their places.
export function rows(town: Town) {
  const shown = pair(town);
  const events = (town.highlights ?? []).filter((e) => !shown.some((c) => c.name === e.name));
  const result: (Call | Event | undefined)[] = [undefined, undefined, undefined];
  const pending = [];
  for (const entry of [...shown, ...events.slice(0, 3 - shown.length)]) {
    const slot = entry.slot ?? town.highlights?.find((e) => e.name === entry.name)?.slot;
    if (slot !== undefined && !result[slot]) result[slot] = entry;
    else pending.push(entry);
  }
  for (const entry of pending) result[result.indexOf(undefined)] = entry;
  return result;
}
function reserve(town: Town) {
  const slots = rows(town);
  for (const c of active(town)) {
    const slot = slots.indexOf(c);
    if (slot < 0) delete c.slot;
    else c.slot = slot;
  }
}
export function note(town: Town, name: string, reason: "rare" | "jewel" | "fitting" | "delivery") {
  if (town.crew.length <= 20) return;
  town.news ??= [];
  const news = town.news;
  const prior = news.find((e) => e.name === name);
  if (!prior) news.push({ name, at: town.tick, reason });
  else if (ranks[prior.reason] >= ranks[reason]) Object.assign(prior, { reason, at: town.tick });
}
export function advance(town: Town, condition: (index: number) => Reason | undefined) {
  if (town.calls) town.calls = town.calls.filter((c) => town.tick < c.start + callTicks);
  if (town.calls?.length) reserve(town);
  if (town.crew.length <= 20) return;
  // Arrivals can board between samples. Include them before the next save.
  if (town.rotation && town.rotation.length < town.crew.length)
    town.rotation.push(...town.crew.slice(town.rotation.length).map((m) => m.name));
  if (town.tick % 10) return;
  const now = town.tick;
  const candidates = new Map<string, Reason>();
  function offer(name: string, reason: Reason) {
    const prior = candidates.get(name);
    if (!prior || ranks[reason] < ranks[prior]) candidates.set(name, reason);
  }
  for (const [i, m] of town.crew.entries()) {
    const reason = condition(i);
    if (reason) offer(m.name, reason);
  }
  if (town.news) {
    town.news = town.news.filter((e) => now - e.at < 60);
    for (const e of town.news) offer(e.name, e.reason);
  }

  const old = town.highlights ?? [];

  // A turn belongs to a citizen, independent of gaps between eligible seats.
  const queue = new Set(town.rotation);
  for (const m of town.crew) queue.add(m.name);
  const calls = active(town);
  const visible = pair(town);
  for (const c of calls) {
    if (visible.includes(c) || candidates.get(c.name) === "quiet") candidates.delete(c.name);
    queue.delete(c.name);
    queue.add(c.name);
  }
  const limit = 3 - visible.length;
  const held = new Map(old.map((e) => [e.name, e]));
  // Keep short event holds when a contact ends. Quiet work must still
  // be happening, and a live event can take its place immediately.
  for (const e of old)
    if (e.reason !== "quiet" && now - e.at < 30 && !calls.some((c) => c.name === e.name))
      offer(e.name, e.reason);
  const pool = [];
  for (const name of queue) {
    const reason = candidates.get(name);
    if (!reason) continue;
    const prior = held.get(name);
    const age = prior ? now - prior.at : 0;
    const rank = ranks[reason];
    const keep = prior && age < 60 && (reason === "quiet") === (prior.reason === "quiet");
    pool.push({ name, reason, prior, age, rank, keep });
  }
  // After a simultaneous start, replace the longest serving citizen first.
  // A tie among those waiting follows queue order.
  pool.sort(
    (a, b) =>
      a.rank - b.rank ||
      Number(!!b.keep) - Number(!!a.keep) ||
      Number(!!a.prior) - Number(!!b.prior) ||
      a.age - b.age,
  );
  const next: Event[] = [];
  let quietStart = now % 20 === 10;
  for (const { name, reason, prior, age } of pool) {
    if (next.length === limit) break;
    const quiet = reason === "quiet";
    const continuing = prior && (prior.reason === "quiet") === quiet;
    if (quiet && continuing && age >= 60) continue;
    if (quiet && !continuing) {
      if (!quietStart) continue;
      quietStart = false;
    }
    // An uncontested stay must yield immediately when a peer arrives.
    const at = continuing ? Math.max(prior.at, now - 80) : now;
    const entry: Event = { name, reason, at };
    if (prior?.slot !== undefined && !visible.some((c) => c.slot === prior.slot))
      entry.slot = prior.slot;
    next.push(entry);
  }
  const interrupted = [];
  for (const e of old) {
    if (next.some((n) => n.name === e.name)) continue;
    queue.delete(e.name);
    if (e.reason === "quiet" && now - e.at < 20 && !calls.some((c) => c.name === e.name))
      interrupted.push(e.name);
    else queue.add(e.name);
  }
  for (const e of next) {
    if (e.slot !== undefined) continue;
    e.slot = [0, 1, 2].find(
      (i) => !visible.some((c) => c.slot === i) && !next.some((n) => n.slot === i),
    )!;
  }
  town.rotation = [...interrupted, ...queue];
  town.highlights = next;
}
export function validate(town: Town, frame = false) {
  const names = new Set(town.crew.map((m) => m.name));
  for (const list of [town.calls, town.highlights, town.news]) {
    if (list === undefined) continue;
    if (
      (town.crew.length <= 20 && list !== town.calls) ||
      !Array.isArray(list) ||
      list.length > names.size ||
      list.some(
        (e) =>
          !e || !names.has(e.name) || !Number.isSafeInteger(e.at) || e.at < 1 || e.at > town.tick,
      ) ||
      new Set(list.map((e) => e.name)).size !== list.length
    )
      throw Error("Invalid crowd records");
  }
  if (
    (town.highlights?.length ?? 0) > 3 ||
    [...(town.highlights ?? []), ...(town.news ?? [])].some(
      (e) =>
        typeof e.reason !== "string" || !Object.hasOwn(ranks, e.reason) || town.tick - e.at >= 90,
    )
  )
    throw Error("Invalid crowd event");
  const slots = new Set<number>();
  for (const e of town.highlights ?? []) {
    if (e.reason === "quiet" && town.tick - e.at >= 60) throw Error("Expired quiet turn");
    if (e.slot === undefined && !town.rotation && e.reason !== "quiet") continue;
    if (
      (!town.rotation && !frame) ||
      e.slot === undefined ||
      !Number.isInteger(e.slot) ||
      e.slot < 0 ||
      e.slot > 2 ||
      slots.has(e.slot)
    )
      throw Error("Invalid crowd slot");
    slots.add(e.slot);
  }
  const queue = town.rotation;
  if (
    queue !== undefined &&
    (names.size <= 20 ||
      !Array.isArray(queue) ||
      queue.length !== names.size ||
      queue.some((name) => !names.has(name)) ||
      new Set(queue).size !== queue.length)
  )
    throw Error("Invalid crowd rotation");
  if (
    town.news?.some(
      (e) => e.slot !== undefined || !["jewel", "rare", "delivery", "fitting"].includes(e.reason),
    )
  )
    throw Error("Invalid crowd news");
  const calls = town.calls ?? [];
  const reserved = new Set<number>();
  for (const [i, c] of calls.entries()) {
    if (c.slot !== undefined) {
      if (
        !Number.isInteger(c.slot) ||
        c.slot < 0 ||
        c.slot > 2 ||
        reserved.has(c.slot) ||
        !pair(town).includes(c)
      )
        throw Error("Invalid crowd call slot");
      reserved.add(c.slot);
    }
    if (
      !Number.isSafeInteger(c.start) ||
      c.start < c.at ||
      c.start + callTicks <= town.tick ||
      c.start > town.tick + callTicks * Math.ceil(names.size / callLimit) ||
      (i > 0 && (compare(calls[i - 1]!, c) >= 0 || c.start < calls[i - 1]!.start)) ||
      (i >= callLimit && calls[i - callLimit]!.start + callTicks > c.start)
    )
      throw Error("Invalid crowd call");
  }
}
