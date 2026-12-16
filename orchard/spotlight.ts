// The owner records only public facts. A spectator's pointer and Follow
// selection never participate in the schedule.
export const callTicks = 60;
export const callLimit = 4;
type Call = { name: string; at: number; start: number };
const ranks = {
  danger: 0,
  target: 1,
  fight: 2,
  rare: 3,
  jewel: 3,
  flood: 4,
  fitting: 5,
  delivery: 6,
} as const;
type Reason = keyof typeof ranks;
type Event = { name: string; reason: Reason; at: number };
type Town = {
  tick: number;
  crew: { name: string }[];
  calls?: Call[];
  highlights?: Event[];
  news?: Event[];
};
function compare(a: Call, b: Call) {
  return a.at - b.at || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
}
// Reassign only calls made this tick. Older calls keep their place even
// when the same account sends another order while waiting.
export function call(town: Town, name: string) {
  if (town.crew.length <= 20 || !town.crew.some((m) => m.name === name)) return false;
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
  }
  return true;
}
export function active(town: Town) {
  return (town.calls ?? []).filter((c) => c.start <= town.tick && town.tick < c.start + callTicks);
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
  // Equal priorities keep their slot for six seconds. Rotate the start
  // of the scan to let a long queue of endangered citizens take turns.
  const start = (Math.floor(now / 60) * 3) % town.crew.length;
  const next: Event[] = old.filter((e) => now - e.at < 60);
  for (const [name, reason] of candidates) {
    const held = next.find((e) => e.name === name);
    if (held && now - held.at >= 30 && ranks[reason] < ranks[held.reason])
      Object.assign(held, { at: now, reason });
  }
  for (let i = 0; i < town.crew.length; i++) {
    const name = town.crew[(start + i) % town.crew.length]!.name;
    const reason = candidates.get(name);
    if (!reason || next.some((e) => e.name === name)) continue;
    const event = { name, reason, at: now };
    if (next.length < 3) next.push(event);
    else {
      let last = -1;
      for (let j = 0; j < next.length; j++) {
        const e = next[j]!;
        if (e.at !== now && now - e.at < 30) continue;
        if (last < 0 || ranks[e.reason] >= ranks[next[last]!.reason]) last = j;
      }
      if (last >= 0 && ranks[reason] < ranks[next[last]!.reason]) next[last] = event;
    }
  }
  town.highlights = next;
}
export function validate(town: Town) {
  const names = new Set(town.crew.map((m) => m.name));
  for (const list of [town.calls, town.highlights, town.news]) {
    if (list === undefined) continue;
    if (
      town.crew.length <= 20 ||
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
        typeof e.reason !== "string" || !Object.hasOwn(ranks, e.reason) || town.tick - e.at >= 70,
    )
  )
    throw Error("Invalid crowd event");
  if (town.news?.some((e) => !["jewel", "rare", "delivery", "fitting"].includes(e.reason)))
    throw Error("Invalid crowd news");
  const calls = town.calls ?? [];
  for (const [i, c] of calls.entries()) {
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
