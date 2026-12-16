import type { createDeck, Walker } from "./deck.ts";
import { award } from "./progression.ts";
import { type Point, position, type Route, route } from "./routes.ts";

type Worker = Walker & {
  name: string;
  preference: number;
  xp?: { engineering?: number };
  action: string;
  delivered: number;
  booking?: unknown;
  settingTrip?: unknown;
  embroidery?: unknown;
  garden?: unknown;
  reserved?: unknown;
};
type Work = {
  prior: number;
  previous: number;
  left: number;
  level: number;
  beat?: number;
  setting?: boolean;
  carrying?: boolean;
  riveting?: boolean;
};
type Stage =
  | "empty"
  | "forging"
  | "forged"
  | "carried"
  | "loaded"
  | "lifting"
  | "seated"
  | "fitted";
type Common = { driver: Worker; upper: Route; ready: number; state: Stage };
type Weight = Common & {
  retrofit?: false;
  porter: Worker;
  lower: Route;
  pickup: number;
  unload: number;
  smith?: Worker;
  approach?: Route;
};
type Job = Weight | (Common & { retrofit: true; drum: boolean });
type Town = {
  crew: Worker[];
  freight: Job | null;
  iron: number;
  counterweight: boolean;
  governor?: string;
  winchDrum?: string;
  drumTick?: number;
  governorTick?: number;
  phase: string;
  travel: number;
  tick: number;
  notice: string[];
  kiln?: { maker: Worker } | null;
  hawk?: { keeper: Worker } | null;
  commission?: { maker: Worker; client: Worker } | null;
};
function workerKey(m: Worker) {
  return { name: m.name, berth: m.seat ?? m.index };
}
export function freightRecord(job: Job) {
  return {
    part: job.retrofit ? (job.drum ? "drum" : "governor") : "counterweight",
    state: job.state,
    driver: workerKey(job.driver),
    porter: job.retrofit ? null : workerKey(job.porter),
    smith: !job.retrofit && job.smith ? workerKey(job.smith) : null,
  };
}

export function createFreight(
  { berth, deckAccess }: ReturnType<typeof createDeck>,
  journeyTicks: number,
  anvil: Point,
) {
  const approach = (m: Worker) => route([berth(m), ...deckAccess(berth(m)), [...anvil]]);
  function schedule(driver: Worker, porter: Worker | undefined, drum: boolean): Job | null {
    const upper = drum
      ? route([berth(driver), ...deckAccess(berth(driver)), [780, 406], [875, 359], [927, 332]])
      : route([
          berth(driver),
          ...deckAccess(berth(driver)),
          [789, 398],
          [808, 389],
          [850, 288],
          [896, 265],
          [923, 252],
        ]);
    if (!porter) {
      const walk = Math.ceil(upper.length / 4);
      const ready = drum ? Math.ceil(upper.length / 2) + 10 - 95 : Math.max(65, walk * 2 - 95);
      if (ready + 132 + walk < journeyTicks)
        return { driver, upper, ready, retrofit: true, drum, state: "carried" };
      return null;
    }

    const lower = route([
      berth(porter),
      ...deckAccess(berth(porter)),
      [585, 393],
      [780, 406],
      [875, 359],
      [969, 315],
    ]);
    // Three legs follow the iron pickup, regardless of the approach from home.
    const pickup = Math.max(29, Math.ceil(lower.stops.at(-4)! / 4) + 10);
    const unload = pickup + Math.ceil((lower.length - lower.stops.at(-4)!) / 3.7);
    const ready = Math.max(unload + 22, Math.ceil(upper.length / 4) + 12);
    if (ready + 132 + Math.ceil(Math.max(upper.length, lower.length) / 4) > journeyTicks - 2)
      return null;
    return { driver, porter, upper, lower, pickup, unload, ready, state: "empty" };
  }
  function assignFreight(town: Town) {
    town.freight = null;
    const governor = town.counterweight && town.governor === "stored";
    const drum = !governor && town.winchDrum === "stored";
    const retrofit = governor || drum;
    if (!retrofit && (town.counterweight || !town.iron)) return;
    const free = town.crew.filter((member) => !member.settingTrip && berth(member)[1] > 380);
    function nearest(left: number) {
      return free
        .sort(
          (first, second) => Math.abs(berth(first)[0] - left) - Math.abs(berth(second)[0] - left),
        )
        .shift()!;
    }
    if (free.length < (retrofit ? 1 : 2)) return;
    const driver = nearest(780);
    town.freight = schedule(driver, retrofit ? undefined : nearest(565), drum);
  }
  function staffAnvil(town: Town) {
    const job = town.freight;
    if (!job || job.retrofit || job.pickup >= 102) return;

    const start = job.pickup - 13;
    const smith = town.crew
      .filter(
        (member) =>
          member.preference <= 0 &&
          !member.booking &&
          !member.embroidery &&
          !member.garden &&
          member !== job.driver &&
          member !== job.porter &&
          member !== town.kiln?.maker &&
          member !== town.hawk?.keeper &&
          member !== town.commission?.maker &&
          member !== town.commission?.client &&
          berth(member)[1] > 380 &&
          approach(member).length <= start * 4,
      )
      .sort(
        (first, second) =>
          first.preference - second.preference ||
          (first.xp?.engineering ?? 0) - (second.xp?.engineering ?? 0),
      )[0];
    if (!smith) return;
    job.smith = smith;
    job.approach = approach(smith);
  }
  // Work runs at the current travel tick, then the clock increments before saving.
  function stage(job: Job, time: number): Stage {
    if (time > job.ready + 125) return "fitted";
    if (job.retrofit) return time > job.ready + 95 ? "seated" : "carried";
    if (time > job.ready) return "lifting";
    if (time > job.unload + 10) return "loaded";
    if (time > job.pickup) return "carried";
    if (job.smith && time > job.pickup - 5) return "forged";
    if (job.smith && time > job.pickup - 13) return "forging";
    return "empty";
  }
  function restoreFreight(town: Town, raw: Record<string, unknown>, plain: boolean) {
    if (
      town.phase !== "travel" ||
      !Number.isSafeInteger(town.travel) ||
      town.travel < 0 ||
      town.travel >= journeyTicks
    )
      throw Error("Invalid freight time");
    function worker(value: unknown) {
      const key = value as { name?: unknown; berth?: unknown } | null;
      const m = town.crew.find((c) => c.name === key?.name);
      if (
        !m ||
        !key ||
        (plain ? Object.keys(key).length !== 2 || key.berth !== (m.seat ?? m.index) : m !== value)
      )
        throw Error("Invalid freight worker");
      if (m === town.kiln?.maker) throw Error("Invalid kiln assignment");
      const seat = m.seat ?? m.index;
      if (
        !Number.isSafeInteger(seat) ||
        !berth(m) ||
        berth(m)[1] <= 380 ||
        m.booking ||
        m.reserved ||
        m.garden ||
        m.embroidery ||
        m === town.hawk?.keeper ||
        m === town.commission?.maker ||
        m === town.commission?.client
      )
        throw Error("Invalid freight assignment");
      return m;
    }
    const part = plain
      ? raw.part
      : raw.retrofit
        ? raw.drum
          ? "drum"
          : "governor"
        : "counterweight";
    const driver = worker(raw.driver);
    const porter = raw.porter == null ? undefined : worker(raw.porter);
    const smith = raw.smith == null ? undefined : worker(raw.smith);
    const hands = [driver, ...(porter ? [porter] : []), ...(smith ? [smith] : [])];
    if (
      new Set(hands.map((m) => m.seat ?? m.index)).size !== hands.length ||
      (part === "counterweight" ? !porter : !!porter || !!smith) ||
      (part !== "counterweight" && part !== "drum" && part !== "governor")
    )
      throw Error("Invalid freight crew");
    if (
      plain &&
      (Object.keys(raw).length !== 5 || raw.porter === undefined || raw.smith === undefined)
    )
      throw Error("Invalid freight record");
    const job = schedule(driver, porter, part === "drum");
    if (!job) throw Error("Invalid freight schedule");
    if (!job.retrofit && smith) {
      job.smith = smith;
      job.approach = approach(smith);
      if (job.pickup >= 102 || job.approach.length > (job.pickup - 13) * 4)
        throw Error("Invalid freight approach");
    }
    job.state = stage(job, town.travel);
    const installed = job.state === "fitted";
    if (
      raw.state !== job.state ||
      (job.retrofit
        ? (job.drum ? town.winchDrum : town.governor) !== (installed ? "installed" : "stored") ||
          (!job.drum && !town.counterweight)
        : !!town.counterweight !== installed ||
          (job.state === "empty" && (!Number.isSafeInteger(town.iron) || town.iron < 1)))
    )
      throw Error("Invalid freight stage");
    if (!plain) {
      for (const [key, value] of Object.entries(job)) {
        if (key === "upper" || key === "lower" || key === "approach") {
          const old = raw[key] as Route;
          const path = value as Route;
          if (
            old?.points?.[0] !== path.points[0] ||
            old.length !== path.length ||
            !Array.isArray(old.points) ||
            old.points.length !== path.points.length ||
            !Array.isArray(old.stops) ||
            old.stops.length !== path.stops.length ||
            path.points.some(
              ([x, y], i) =>
                old.points[i]?.[0] !== x ||
                old.points[i]?.[1] !== y ||
                old.stops[i] !== path.stops[i],
            )
          )
            throw Error("Invalid legacy freight route");
        } else if (raw[key] !== value) throw Error("Invalid legacy freight schedule");
      }
      if (Object.keys(raw).length !== Object.keys(job).length)
        throw Error("Invalid legacy freight job");
    }
    return job;
  }
  return { assignFreight, staffAnvil, restoreFreight };
}
function forgeWeight(town: Town, job: Weight, member: Worker, work: Work) {
  const approach = job.approach!;
  const beat = town.travel - job.pickup + 13;
  const along = Math.max(0, approach.length - 4 * Math.max(-beat, beat - 13, 0));
  [work.left, work.level] = position(approach, along);
  member.walk += Math.hypot(work.left - work.prior, work.level - work.previous);
  member.face = along === approach.length ? 1 : Math.sign(work.left - work.prior) || member.face;
  if (beat === 0 && town.iron > 0) {
    town.iron--;
    job.state = "forging";
  }
  if (beat === 8 && job.state === "forging") {
    job.state = "forged";
    award(member, "engineering", 45);
  }
  work.setting = beat >= 0 && beat < 13 && (job.state === "forging" || job.state === "forged");
  work.beat = beat;
  member.action = work.setting
    ? "Forging the counterweight"
    : !along
      ? "Aboard"
      : beat < 0
        ? "Going to the anvil"
        : "Leaving the anvil";
}
export function freightWork(town: Town, member: Worker, work: Work) {
  const job = town.freight;
  if (!job) return false;
  if (
    !job.retrofit &&
    member === job.smith &&
    town.travel <= job.pickup + Math.ceil(job.approach!.length / 4)
  ) {
    forgeWeight(town, job, member, work);
    return true;
  }
  if (member !== job.driver && (job.retrofit || member !== job.porter)) return false;
  const path = job.retrofit || member === job.driver ? job.upper : job.lower;
  const age = town.travel,
    stage = age - job.ready;
  let along: number;
  if (job.retrofit || member === job.driver) {
    along = Math.min(age * (job.retrofit ? 2 : 4), path.length) - Math.max(0, stage - 132) * 4;
    member.action =
      along < path.length
        ? stage > 0
          ? "Returning from the crane"
          : "Climbing to the crane"
        : stage < 0
          ? "Waiting for iron"
          : stage < 95
            ? "Hoisting iron"
            : stage < 125
              ? "Fitting a counterweight"
              : "Locking the winch";
    work.riveting = stage >= 95 && stage < 125;
    if (job.retrofit) {
      work.carrying = stage < 95;
      const part = job.drum ? "winch drum" : "governor";
      if (stage < 95)
        member.action =
          along < path.length
            ? job.drum
              ? "Taking the winch drum to the quay"
              : "Taking the governor to the crane"
            : `Checking the ${part}`;
      else if (stage < 125) member.action = `Fitting the ${part}`;
      else if (job.drum)
        member.action = along < path.length ? "Returning from the quay" : "Testing the winch";
      if (stage === 95) job.state = "seated";
      if (stage === 125) {
        if (job.drum) {
          town.winchDrum = "installed";
          town.drumTick = town.tick;
        } else {
          town.governor = "installed";
          town.governorTick = town.tick;
        }
        job.state = "fitted";
        member.delivered++;
        town.notice = [
          member.name,
          job.drum
            ? "Fitted the winch drum to the bridge lift"
            : "Fitted the governor to the ferry winch",
        ];
      }
    }
    if (stage === 0 && job.state === "loaded") job.state = "lifting";
    if (stage === 125 && job.state === "lifting") {
      town.counterweight = true;
      job.state = "fitted";
      member.delivered++;
      town.notice = [member.name, "Fitted a ferry counterweight"];
    }
  } else {
    along =
      age < job.pickup
        ? Math.min(path.stops.at(-4)!, age * 4)
        : Math.min(path.length, path.stops.at(-4)! + (age - job.pickup) * 3.7) -
          Math.max(0, stage - 4) * 4;
    if (age === job.pickup && (job.smith ? job.state === "forged" : town.iron)) {
      if (!job.smith) town.iron--;
      job.state = "carried";
    }
    if (age === job.unload + 10 && job.state === "carried") {
      job.state = "loaded";
      member.delivered++;
      town.notice = [member.name, "Loaded iron at the quay"];
    }
    work.carrying = job.state === "carried";
    member.action =
      age < job.pickup
        ? "Collecting iron"
        : age < job.unload
          ? "Carrying iron to the crane"
          : stage < 4
            ? "Securing the load"
            : "Returning to the forge";
  }
  const [left, level] = position(path, Math.max(0, along));
  work.left = left;
  work.level = level;
  member.walk += Math.hypot(left - work.prior, level - work.previous);
  member.face = Math.sign(left - work.prior) || (along >= path.length ? 1 : member.face);
  if (along <= 0 && stage > 0) member.action = "Aboard";
  return true;
}
