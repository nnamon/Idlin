import type { Seat } from "./deck.ts";
import type { Point } from "./routes.ts";
import { available } from "./shifts.ts";

type Grower = Seat &
  Parameters<typeof available>[1] & {
    name: string;
    face: number;
    action: string;
    rosin?: boolean;
    garden?: boolean;
    distill?: boolean;
    reserved: boolean;
    picked?: boolean;
    harvests?: number;
    stash?: unknown;
    bottling?: { name: string; cordial?: string } | null;
  };
type Crossing = Parameters<typeof available>[0] & {
  crew: Grower[];
  travel: number;
  phase: string;
  journeys: number;
  tick: number;
  expedition?: unknown;
  lastBasin?: { at: number; fallen?: string[]; missing?: string[] } | null;
  balm: string[];
  extraOil: boolean;
  seedWheel?: string;
  meter?: string;
  parts: number;
  oil: number;
  notice: [string, string];
};
type Work = {
  left: number;
  level: number;
  prior: number;
  lacing: boolean;
  laceAge: number;
  tendingResin: boolean;
  resinAge: number;
  carrying: boolean;
  bottled?: boolean;
  secondDraw?: boolean;
};

export function createPress(berth: (member: Seat) => Point) {
  function gardenShift(town: Crossing, member: Grower) {
    const [home, level] = berth(member);
    return level < 300 && home < 250 && available(town, member, "garden");
  }
  function bookGarden(town: Crossing) {
    town.balm = [];
    town.extraOil = false;
    for (const member of town.crew) {
      member.rosin = false;
      member.garden = gardenShift(town, member);
      member.distill = member.garden && member.reserved;
      member.picked = false;
    }
  }
  function pressTime(town: { travel: number }, member: Seat) {
    return town.travel - (berth(member)[0] < 200 ? 73 : 171);
  }
  function pressFruit(town: Crossing, member: Grower, work: Work) {
    const home = berth(member),
      west = home[0] < 200,
      sign = west ? 1 : -1;
    const fruit = west ? 165 : 306,
      still = west ? 205 : 259;
    const time = pressTime(town, member);
    const finish = member.bottling ? 149 : 127;
    const stages: [number, number, number][] = [
      [0, ...home],
      [26, fruit, 288],
      [48, fruit, 288],
      [66, still, 286],
      [finish, still, 286],
      [finish + 30, ...home],
    ];
    const next = stages.findIndex((stage) => stage[0] > time);
    if (next > 0) {
      const [start, left, level] = stages[next - 1]!,
        [end, right, floor] = stages[next]!;
      const part = (time - start) / (end - start);
      work.left = left + (right - left) * part;
      work.level = level + (floor - level) * part;
    } else [work.left, work.level] = home;
    member.face =
      time >= 26 && time < 48
        ? -sign
        : time >= 48 && time < finish
          ? sign
          : Math.sign(work.left - work.prior) || member.face;
    work.lacing = (time >= 26 && time < 48) || (time >= 105 && time < finish);
    work.laceAge = time - (time < 48 ? 26 : time < 127 ? 105 : 127);
    work.tendingResin = time >= 66 && time < 105;
    work.resinAge = time - 66;
    work.carrying = time >= 48 && time < 66;
    member.action =
      time < 0 || time >= finish + 30
        ? "Aboard"
        : time < 26
          ? "Going to the citrus trees"
          : time < 48
            ? "Picking bitter oranges"
            : time < 66
              ? "Carrying the harvest"
              : time < 105
                ? "Turning the citrus press"
                : time < 127
                  ? member.distill
                    ? "Bottling boot resin"
                    : "Drawing oil to the still"
                  : time < finish
                    ? "Bottling pear cordial"
                    : "Leaving the glasshouse";
    if (member.bottling && time === 148) {
      work.bottled = true;
      member.bottling.cordial = member.name;
      town.notice = [member.name, "Bottled pear cordial for " + member.bottling.name];
    }
    // Keep the extended shift until the walk back to berth is over.
    if (member.bottling && time === 179) member.bottling = null;
    if (time === 39) member.picked = true;
    if (time === 66 && town.seedWheel === "stored") {
      town.seedWheel = "installed";
      town.notice = [member.name, "Fitted the seed wheel to the citrus press"];
    }
    if (time === 66 && town.meter === "pattern" && member.distill && town.parts > 1) {
      town.parts--;
      town.meter = "installed";
      town.notice = [member.name, "Fitted the metering gear to the resin still"];
    }
    work.secondDraw =
      town.seedWheel === "installed" &&
      !member.distill &&
      !town.extraOil &&
      time >= 66 &&
      time <= 119;
    if (time === 119) {
      if (member.distill) {
        member.harvests = (member.harvests || 0) + 1;
        town.balm.push(member.name);
        const paired = town.meter === "installed";
        if (paired) town.balm.push(member.name);
        town.notice = [
          member.name,
          paired ? "Bottled two measures of boot resin" : "Pressed boot resin for the ice",
        ];
      } else {
        town.oil += work.secondDraw ? 2 : 1;
        if (work.secondDraw) town.extraOil = true;
        town.notice = [
          member.name,
          work.secondDraw
            ? "Sent two flasks of oil to the still"
            : "Sent one flask of oil to the still",
        ];
      }
    }
  }
  function validateGarden(world: Crossing) {
    const active = world.phase === "travel";
    const stock = world.balm;
    // Before the first crossing the press has never been booked.
    if (stock === undefined && !active && !world.journeys) return;
    if (!Array.isArray(stock) || stock.length > 4) throw Error("Invalid resin stock");
    const measures = world.meter === "installed" ? 2 : 1;
    const makers = world.crew.filter((m) => m.distill);
    if (
      makers.length > 2 ||
      stock.some(
        (name) =>
          !makers.some((m) => m.name === name) ||
          stock.filter((entry) => entry === name).length > measures,
      )
    )
      throw Error("Invalid resin stock");
    // The next boarding can already have moved the makers to new berths.
    if (!active) return;
    const basin = world.lastBasin;
    for (const m of world.crew) {
      // The garden was booked before the detour. Losing a trade-in can
      // clear a booking without assigning the vacant berth to the press.
      const cancelled =
        !world.expedition &&
        basin?.at === world.tick - world.travel &&
        !m.garden &&
        !m.reserved &&
        !m.stash &&
        [basin.fallen, basin.missing].some((list) => Array.isArray(list) && list.includes(m.name));
      if (
        typeof m.reserved !== "boolean" ||
        (m.reserved && (world.journeys % 2 || !m.garden)) ||
        m.garden !== (gardenShift(world, m) && !cancelled) ||
        m.distill !== (m.garden && m.reserved) ||
        m.picked !== (m.garden && pressTime(world, m) > 39)
      )
        throw Error("Invalid garden shift");
    }
    // The west press starts first. Stock cannot be consumed until landing.
    const drawn = makers
      .filter((m) => pressTime(world, m) > 119)
      .sort((a, b) => pressTime(world, b) - pressTime(world, a));
    // The east maker can fit the meter after the west press has drawn one measure.
    const single =
      measures === 2 &&
      makers.length === 2 &&
      makers.every((m) => pressTime(world, m) > 66) &&
      stock.length === 2 * drawn.length - 1;
    const expected = drawn.flatMap((m, i) => Array(single && !i ? 1 : measures).fill(m.name));
    if (stock.length !== expected.length || expected.some((name, i) => stock[i] !== name))
      throw Error("Invalid resin stock");
  }

  return { gardenShift, bookGarden, pressTime, pressFruit, validateGarden };
}
