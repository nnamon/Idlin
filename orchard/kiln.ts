import type { createDeck, Seat } from "./deck.ts";
import { position, route } from "./routes.ts";
import { available } from "./shifts.ts";

const glass = { id: "glass-v1", oil: 2, iron: 1, output: 1 } as const;
type Maker = Seat & {
  name: string;
  preference: number;
  reserved?: unknown;
  booking?: unknown;
  inlay: number;
  grip: boolean;
  harness?: unknown;
  walk: number;
  face: number;
  action: string;
  stash: number;
  castings?: number;
};
type Work = {
  left: number;
  level: number;
  prior: number;
  previous: number;
  carrying?: boolean;
  tending?: boolean;
};
type Town = {
  crew: Maker[];
  oil: number;
  iron: number;
  glass: number;
  travel: number;
  notice: string[];
  kiln: Job | null;
  freight?: { porter?: Maker; driver?: Maker; state?: string } | null;
};
type Deck = ReturnType<typeof createDeck>;
type Job = ReturnType<typeof schedule>;

export function fitted(member: Pick<Maker, "inlay" | "grip" | "harness">) {
  return member.inlay + Number(member.grip) + Number(!!member.harness);
}

function schedule(maker: Maker, { berth, stairs, deckAccess }: Deck, journeyTicks: number) {
  const home = berth(maker),
    access = home[1] < 310 ? stairs : deckAccess(home);
  const runs = [
    route([home, ...access, [271, 400], [246, 372]]),
    route([
      [246, 372],
      [321, 364],
      [409, 366],
    ]),
    route([
      [409, 366],
      [490, 381],
      [548, 370],
    ]),
    route([
      [548, 370],
      [473, 370],
    ]),
    route([[473, 370], [491, 402], ...[...access].reverse(), home]),
  ] as const;
  const speed = Math.max(4.5, runs.reduce((total, run) => total + run.length, 0) / 343);
  const lengths = runs.map((run) => Math.ceil(run.length / speed));
  const start = Math.max(
    0,
    Math.min(
      132 - lengths[0]! - lengths[1]!,
      journeyTicks - 79 - lengths.reduce((sum, value) => sum + value, 0),
    ),
  );
  const oil = start + lengths[0]! + 9,
    lit = oil + lengths[1]!,
    iron = lit + lengths[2]! + 9,
    turn = iron + lengths[3]!;
  return {
    maker,
    runs,
    lengths,
    start,
    oil,
    lit,
    iron,
    turn,
    cast: turn + 41,
    finish: turn + 54,
  };
}

export function createKiln(deck: Deck, journeyTicks: number) {
  function candidates(town: Town) {
    if (town.oil < glass.oil || town.iron < glass.iron + Number(!!town.freight?.porter)) return [];
    const makers = town.crew.filter(
      (member) =>
        member.preference < 0 &&
        !member.reserved &&
        available(town, member, "kiln") &&
        fitted(member) < 3,
    );
    makers.sort((first, second) => (first.castings || 0) - (second.castings || 0));
    return makers;
  }

  function planKiln(town: Town, maker: Maker | null | undefined = candidates(town)[0]) {
    town.kiln = maker ? schedule(maker, deck, journeyTicks) : null;
  }

  function restoreKiln(crew: Maker[], record: Record<string, unknown>) {
    const maker = crew.find((m) => m.name === record.maker);
    if (
      !maker ||
      record.recipe !== glass.id ||
      Object.keys(record).length !== 3 ||
      record.berth !== (maker.seat ?? maker.index) ||
      !Number.isSafeInteger(record.berth) ||
      !deck.berth(maker)
    )
      throw Error("Invalid kiln job");
    return schedule(maker, deck, journeyTicks);
  }
  return { planKiln, candidates, restoreKiln };
}
export function kilnRecord({ maker }: Job) {
  return { recipe: glass.id, maker: maker.name, berth: maker.seat ?? maker.index };
}
export function spareOil(town: Town) {
  return town.oil - (town.kiln && town.travel <= town.kiln.oil ? glass.oil : 0);
}
export function spareIron(town: Town) {
  return (
    town.iron -
    Number(town.freight?.state === "empty") -
    (town.kiln && town.travel <= town.kiln.iron ? glass.iron : 0)
  );
}
export function fireKiln(town: Town & { kiln: Job }, work: Work) {
  const { maker: member, runs, lengths, start, oil, lit, iron, turn, cast, finish } = town.kiln;
  const time = town.travel;
  const stage = time < oil ? 0 : time < lit ? 1 : time < iron ? 2 : time < finish ? 3 : 4;
  const age = time - [start, oil, lit, iron, finish][stage]!;
  const path = runs[stage],
    along = path.length * Math.min(1, Math.max(0, age / lengths[stage]!));
  [work.left, work.level] = position(path, along);
  member.walk += Math.hypot(work.left - work.prior, work.level - work.previous);
  member.face = Math.sign(work.left - work.prior) || (stage === 0 || stage === 3 ? -1 : 1);
  work.carrying = stage === 1 || (stage === 3 && time < turn);
  work.tending = time >= turn && time < finish;
  member.action =
    time < start || (stage === 4 && along === path.length)
      ? "Aboard"
      : [
          "Collecting lamp oil",
          "Fueling the furnace",
          "Fetching an iron mould",
          "Carrying the mould",
          "Bringing glass home",
        ][stage]!;
  if (work.tending) member.action = time < cast ? "Turning the glass drum" : "Cooling the glass";
  if (time === oil) town.oil -= glass.oil;
  if (time === iron) town.iron -= glass.iron;
  if (time === cast) {
    member.stash += glass.output;
    member.castings = (member.castings || 0) + 1;
    town.glass += glass.output;
    town.notice = [member.name, "Cast one glass for the next fitting"];
  }
}
