export const fieldEngines = {
  reaper: { name: "Reaper", shell: 32, core: 44, windup: 23, parts: ["Reel bearing", "Governor"] },
  dredger: { name: "Dredger", shell: 39, core: 52, windup: 28, parts: ["Winch drum", "Capstan"] },
  sower: {
    name: "Seed drill",
    shell: 25,
    core: 34,
    windup: 19,
    parts: ["Seed wheel", "Metering gear"],
  },
};
export const bankGuards = {
  drake: {
    name: "Furnace drake",
    attack: "dive",
    interval: 28,
    stun: 7,
    loot: ["Copper scale", "Enamel scale"],
  },
  veil: {
    name: "Mere widow",
    attack: "chill",
    interval: 39,
    stun: 12,
    loot: ["Lake pearl", "Moon pearl"],
  },
  keeper: {
    name: "Aqueduct keeper",
    attack: "shove",
    interval: 24,
    stun: 5,
    loot: ["Laurel pin", "Sun brooch"],
  },
};

type EventKind = "tow" | "bell" | "clearance" | "valve";
type Stop = {
  id: string;
  name: string;
  trails: "orchard" | "winter" | "works" | "mere" | "steps";
  guard?: keyof typeof bankGuards;
  engine?: keyof typeof fieldEngines;
  hazard?: { at: number; radius: number; pace: number; name: string };
  event?: EventKind;
};

export function defineCircuit(stops: readonly Stop[]) {
  if (!stops.length) throw Error("Empty circuit");
  const ids = new Set<string>();
  for (const stop of stops) {
    if (
      !/^[a-z][a-z-]*$/.test(stop.id) ||
      ids.has(stop.id) ||
      (stop.guard !== undefined && !Object.hasOwn(bankGuards, stop.guard)) ||
      (stop.engine !== undefined && !Object.hasOwn(fieldEngines, stop.engine)) ||
      (stop.event !== undefined && !Object.hasOwn(events, stop.event))
    )
      throw Error("Invalid stop " + stop.id);
    ids.add(stop.id);
    const h = stop.hazard;
    if (
      h &&
      !(
        Number.isFinite(h.at) &&
        h.at >= 0 &&
        Number.isFinite(h.radius) &&
        h.radius > 0 &&
        Number.isFinite(h.pace) &&
        h.pace > 0 &&
        h.pace < 1
      )
    )
      throw Error("Invalid hazard " + stop.id);
  }
  return stops;
}

const events = {
  tow: { name: "ice tow", actor: "operator", time: "started" },
  bell: { name: "Mere bell", actor: "operator", time: "started" },
  clearance: { name: "stair clearance", actor: "clearedBy", time: "clearedAt" },
  valve: { name: "discharge valve", actor: "by", time: "started" },
};

export const circuit = defineCircuit([
  { id: "orchard", name: "Orchard Lock", trails: "orchard" },
  { id: "rimewater", name: "Rimewater", trails: "winter", event: "tow" },
  {
    id: "calder",
    name: "Calder Works",
    trails: "works",
    engine: "reaper",
    guard: "drake",
    event: "valve",
    hazard: { at: 224, radius: 36, pace: 0.68, name: "Hot runoff" },
  },
  {
    id: "mere",
    name: "Pale Mere",
    trails: "mere",
    guard: "veil",
    event: "bell",
    hazard: { at: 156, radius: 45, pace: 0.56, name: "Freezing fog" },
  },
  {
    id: "steps",
    name: "The Sun Steps",
    trails: "steps",
    engine: "sower",
    guard: "keeper",
    event: "clearance",
    hazard: { at: 128, radius: 37, pace: 0.71, name: "Fallen masonry" },
  },
  { id: "rimewater-shelf", name: "Rimewater", trails: "winter", engine: "dredger", event: "tow" },
]);

type RecordFields = Record<string, unknown>;
export function validateEvents(stop: Stop, packs: RecordFields[], tick: number, roster: string[]) {
  if (
    !stop ||
    !Array.isArray(packs) ||
    packs.length !== 3 ||
    !packs[0] ||
    !packs[1] ||
    !packs[2] ||
    packs.some((pack) => typeof pack !== "object" || Array.isArray(pack))
  )
    throw Error("Invalid encounter");
  function check(kind: EventKind, record: RecordFields) {
    const spec = events[kind];
    const at = record[spec.time];
    if (
      stop.event !== kind ||
      !roster.includes(record[spec.actor] as string) ||
      (!(kind === "valve" && at === undefined) &&
        !(typeof at === "number" && Number.isSafeInteger(at) && at >= 1 && at <= tick))
    )
      throw Error("Invalid " + spec.name);
  }
  // The mill and the bell have always shared the same two fields.
  const mill = packs[1],
    bank = packs[2];
  if (mill.started != null || mill.operator != null)
    check(stop.event === "bell" ? "bell" : "tow", mill);
  if ("clearedAt" in bank || "clearedBy" in bank) check("clearance", bank);
  if (bank.valve != null) check("valve", bank.valve as RecordFields);
}
