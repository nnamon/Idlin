// Owner checkpoint v4. Field lists are part of the file format. In particular,
// adding a property to a walking citizen cannot make it durable by accident.
type Row = Record<string, unknown>;
type Shape = { scalars: string[]; children: Record<string, string> };
function shape(fields: string, children: Record<string, string> = {}): Shape {
  return { scalars: fields.trim().split(/\s+/).filter(Boolean), children };
}
const shapes: Record<string, Shape> = {
  hunt: shape("slain basin", {
    party: "ranger[]",
    foes: "prey[]",
    fx: "fieldHit[]",
    drops: "fieldDrop[]",
  }),
  ranger: shape("x y px py next hit swing home rest prey haul face evade scraps path wager primed"),
  prey: shape(
    "camp elite boss x y px py ax ay max health hit fall rootUntil next windup tx ty swing face phase blast",
  ),
  fieldHit: shape("at owner target crit spell arcs twin ember forged", { links: "values" }),
  fieldDrop: shape("serial owner at x y elite taken roll kind"),
  town: shape(
    `lockCircuit tick oil iron fuel parts open raises glass lost shipments drive
    journeys phase travel setGlass standing dispatchGap voyage earlyIce hillBerth lakeBerth ridgeBerth duration nextLoot nextRoll kitVersion tailored woven jeweled floodTick
    docked extraOil counterweight reelBearing governor governorTick seedWheel meter winchDrum
    drumTick capstan flywheel enterHunt`,
    {
      hunt: "hunt",
      calls: "call[]",
      highlights: "event[]",
      rotation: "values",
      news: "event[]",
      notice: "notice",
      gateNotice: "notice",
      breakNotice: "notice",
      hawk: "hawk",
      post: "post",
      ferry: "ferry",
      award: "award",
      brace: "brace",
      boar: "boar",
      balm: "values",
      colours: "colour[]",
      stores: "counts",
      lastBasin: "basinReport",
      crew: "citizen[]",
      packs: "pack[]",
      ahead: "pack[]",
      expedition: "expedition",
      kiln: "job",
      freight: "job",
      commission: "job",
    },
  ),
  call: shape("name at start slot"),
  event: shape("name reason at slot"),
  plan: shape("context fallback", { rows: "values", last: "decision" }),
  decision: shape("rule action at applied"),
  citizen: shape(
    `name index identity preference expeditions stash bootsFirst progress prior direction
    face lane delay hold load walk delivered losses deep action recall role wave flank partySize quaySlot offer send unload winding
    turns strike stun fighting contact knock stagger divert quill rosin plume pelt seat reserved tailoring
    settingTrip garden distill picked basinStyle basinCloth flights drives tusk otterFang fur mantle triedIce
    chilled honours joinedAt huntPlan huntMargin huntCondition fitRule fitDecision collarOnly client creditor lend
    makeRosin requestFit callHawk tow atLever dash cordial drinking jewelStored sealUsed skill destination
    harvests castings deaths salvage readyGear school stormCasts frostCasts sunCasts castAt zone guarding life fallenAt woundedAt blockAt`,
    {
      look: "look",
      plans: "plan[]",
      basinOriginal: "look",
      xp: "xp",
      road: "route",
      home: "point",
      sidestep: "values",
      returnRoad: "route",
      work: "work",
      rescue: "rescue",
      seal: "seal",
      abbeyReceipt: "abbey",
      transfer: "transfer",
      booking: "booking",
      embroidery: "embroidery",
      basinReceipt: "counts",
      scrap: "values",
      find: "find",
      jewels: "jewels",
      jewel: "jewel",
      partsReceipt: "parts",
      icePoint: "point",
      lastKitLoss: "counts",
      receipt: "receipt",
      loomOrder: "court",
      sash: "court",
      laurel: "court",
      bottling: "owner",
    },
  ),
  contact: shape("at name crit serial rare damage finish burst spirit spell arcs twin ember"),
  spirit: shape("health max aim windup hit fall cast fed castAim"),
  pack: shape(
    `health hunters rank lastHit charge spent range before waiting previous stand brake alert pace turns
    rush donor raised fall fallenRank entry repaid sinking operator started engine guard clearedAt clearedBy
    broken splitAt released interruptedCharge rootUntil snare leech nova thorns`,
    {
      spirits: "spirit[]",
      flankers: "spirit[]",
      contacts: "contact[]",
      target: "owner",
      landing: "point",
      lastShove: "shove",
      shots: "shot[]",
      valve: "valve",
    },
  ),
  valve: shape("by started"),
  shove: shape("beat", { target: "point" }),
  shot: shape("shooter style left base index rank arrival hit crit damage span hold spirit", {
    site: "siteId",
  }),
  route: shape("length refuge stairStart stairEnd ice split", {
    points: "point[]",
    stops: "values",
    gate: "packId",
    trail: "route",
  }),
  look: shape("face dye hair garment floweringHem"),
  xp: shape("hauling engineering hunting"),
  seal: shape("at carrier"),
  abbey: shape("at amount donor"),
  parts: shape("at", { names: "values" }),
  receipt: shape("maker carrier at amount"),
  find: shape("kind rank"),
  jewels: shape("", { drake: "jewel", veil: "jewel", keeper: "jewel" }),
  jewel: shape("id owner kind rank amber opal"),
  court: shape("maker kind at worn"),
  transfer: shape("at previous wait", { path: "route" }),
  embroidery: shape("slot side pace begin kind", { client: "owner", path: "route" }),
  work: shape(
    `post left level prior previous age slot tending bottled carrying lacing setting beat stitching spinning
    laceAge distance handoff riveting tendingResin resinAge secondDraw batch drive side at engaged prize returning`,
    { path: "route", leave: "route" },
  ),
  rescue: shape("at previous swept", { path: "route", lostGear: "counts" }),
  hawk: shape("ready start carrying", {
    keeper: "owner",
    owner: "owner",
    point: "point",
    notice: "notice",
    approach: "route",
  }),
  post: shape("perch build flight", {
    keeper: "owner",
    receiver: "owner",
    makers: "owner[]",
    delivered: "values",
  }),
  ferry: shape("slide previous secured lost weighted duration returning", { riders: "owner[]" }),
  brace: shape("at by"),
  award: shape("at", { notice: "notice" }),
  boar: shape("otter health started next hit rush breakAt hitSide side impact fall previousSide", {
    contacts: "contact[]",
    group: "owner[]",
    target: "owner",
  }),
  colour: shape("name runner brocade at dye"),
  basinReport: shape("at stock lost spoiled spent iron fuel", {
    missing: "values",
    fallen: "values",
  }),
  breach: shape("tick end tier rime", {
    party: "fighter[]",
    bands: "band[]",
    effects: "spellEffect[]",
  }),
  fighter: shape("zone hp max strike hit fall guard wins wager blocking"),
  band: shape("hp max phase wave charge rootUntil hit fall slam attack", { flankers: "spirit[]" }),
  spellEffect: shape("at zone index slot spell arcs twin ember rarity serial crit"),
  expedition: shape("tick banked lost holdSince boardUntil leaveUntil", {
    breach: "breach",
    crew: "scout[]",
    sites: "site[]",
    mill: "site",
    siege: "siege",
    shots: "shot[]",
  }),
  scout: shape(
    `name index identity rosin tusk otterFang mantle plume collarOnly style returnLength recovery
    unloading push pendingHunting casualties lostJewel fell millOrder milled recall priorRun run priorDeck deckAt
    state delay beat saved bundle wounds madderEarned retreatRule hoisted checkReturn`,
    {
      look: "look",
      originalLook: "look",
      seal: "seal",
      jewel: "jewel",
      sash: "court",
      laurel: "court",
      site: "siteId",
      nextSite: "siteId",
      pickup: "pickup",
      deckPath: "route",
      quay: "quay",
      approach: "approach",
      deliveries: "counts",
      lostKit: "counts",
      lastRecovery: "recovery",
    },
  ),
  recovery: shape("tick hp allies action reason hurt"),
  quay: shape("road side rank remaining previous entering"),
  approach: shape("road side distance ticks left paused"),
  pickup: shape("index facing", { spur: "route" }),
  site: shape(
    `id name yieldSize stock picked banked danger engine guard springDrake west hp rank lastHit
    rootUntil fall waiting charge hits furnaceYard rush firstDelivery finalCharge spent`,
    {
      road: "route",
      flankers: "spirit[]",
      spirits: "spirit[]",
      contacts: "contact[]",
      target: "scoutId",
      landing: "point",
      lastShove: "shove",
    },
  ),
  siege: shape(
    "charge turned breaches spoiled workers capacity lens spent reserve angle speed released ordered fitted",
    { flight: "moth[]" },
  ),
  moth: shape("wave index size contact span start turned"),
};

type Key = string | number;
type Bindings = {
  landmarks: Map<string, object>;
  landmarkIds: Map<object, string>;
  bookingRecord: (value: Row) => Row;
  kilnRecord: (value: Row) => Row;
  commissionRecord: (value: Row) => Row;
  freightRecord: (value: Row) => Row;
};
type World = Row & {
  crew: Row[];
  packs: Row[];
  expedition?: Row & { crew: Row[]; sites: Row[]; mill: Row };
};
type Tables = Record<string, Record<string, unknown>>;
export type Checkpoint = {
  $schema: 4;
  stop: string;
  town: Row;
  equipment: unknown;
  tables: Tables;
};
export type BroadcastFrame = Omit<Checkpoint, "$schema"> & { $frame: 1 };

// Select fields before traversing them. Keep this layout on the read path
// too, including the checks for undefined fields.
function publicLayout(kind: string, hidden: string[]): Shape {
  const layout = shapes[kind]!;
  return {
    scalars: layout.scalars.filter((key) => !hidden.includes(key)),
    children: Object.fromEntries(
      Object.entries(layout.children).filter(([key]) => !hidden.includes(key)),
    ),
  };
}
const broadcastShapes = {
  ...shapes,
  fieldDrop: publicLayout("fieldDrop", ["roll"]),
  citizen: publicLayout("citizen", ["plans", "huntCondition", "fitRule", "readyGear"]),
  town: publicLayout("town", ["rotation", "nextRoll"]),
};

export function publicNotice(value: unknown) {
  return typeof value === "string" && value.startsWith("Stay if ") ? "Hunt rule" : value;
}
const shared = new Set([
  "gate",
  "route",
  "point",
  "look",
  "jewel",
  "seal",
  "court",
  "notice",
  "receipt",
]);
const references = new Set(["owner", "scoutId", "siteId", "packId"]);
function object(value: unknown): Row {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error("Expected checkpoint record");
  return value as Row;
}
function scalar(value: unknown) {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    Number.isFinite(value)
  )
    return value;
  throw Error("Invalid checkpoint value");
}
function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw Error("Expected checkpoint list");
  return value;
}
function index(world: World) {
  const byId = new Map<string, Map<Key, Row>>();
  const byRow = new Map<Row, Key>();
  function register(kind: string, key: unknown, row: Row) {
    if (typeof key !== "string" && typeof key !== "number") throw Error("Invalid " + kind + " key");
    let group = byId.get(kind);
    if (!group) {
      group = new Map();
      byId.set(kind, group);
    }
    if (group.has(key)) throw Error("Duplicate " + kind + " key");
    group.set(key, row);
    byRow.set(row, key);
  }
  world.crew.forEach((c) => {
    register("owner", c?.name, c);
  });
  world.packs.forEach((p, i) => {
    register("packId", i, p);
  });
  const field = world.expedition;
  if (field) {
    field.crew.forEach((c) => {
      register("scoutId", c?.name, c);
    });
    for (const site of [...field.sites, field.mill]) register("siteId", site?.id, site);
  }
  return { byId, byRow };
}

// Only the named domains above have shared identity. An approach can
// borrow a waypoint from another road or a fixed route. Equal coordinates
// alone never establish that relationship.
export function checkpoint(
  world: World,
  stop: string,
  equipment: unknown,
  b: Bindings,
): Checkpoint {
  return { $schema: 4, ...records(world, stop, equipment, b, false) };
}

export function broadcastFrame(
  world: World,
  stop: string,
  equipment: unknown,
  b: Bindings,
): BroadcastFrame {
  return { $frame: 1, ...records(world, stop, equipment, b, true) };
}

function records(world: World, stop: string, equipment: unknown, b: Bindings, frame: boolean) {
  const layouts: Record<string, Shape> = frame ? broadcastShapes : shapes;
  const next = new Map<string, number>();
  if ("balm" in world && !Array.isArray(world.balm)) throw Error("Invalid resin stock");
  const { byId, byRow } = index(world);
  const tables: Tables = {};
  const keys = new Map<object, string>();
  function write(kind: string, value: unknown, path: string, inline = false): unknown {
    if (value == null) return value;
    if (kind.endsWith("[]"))
      return list(value).map((item, i) => {
        const type = kind.slice(0, -2);
        const key =
          type === "citizen" || type === "scout"
            ? object(item).name
            : type === "site"
              ? object(item).id
              : i;
        return write(type, item, path + "/" + encodeURIComponent(String(key)));
      });
    if (references.has(kind)) {
      const key = byRow.get(object(value));
      // The lift can open while a carrier still owes the previous gate a delivery.
      if (kind === "packId" && key === undefined) return write("gate", value, path);
      if (key === undefined || byId.get(kind)?.get(key) !== value)
        throw Error("Incompatible expedition or town reference " + kind);
      return key;
    }
    if (!inline && shared.has(kind)) {
      const item = value as object;
      const fixed = b.landmarkIds.get(item);
      if (fixed !== undefined) return { landmark: fixed };
      const known = keys.get(item);
      if (known) return known;
      if (frame) {
        // Shared records need identity only within this frame. String keys
        // distinguish an earlier gate from the current numeric pack index.
        const id = next.get(kind) ?? 0;
        next.set(kind, id + 1);
        path = String(id);
      }
      keys.set(item, path);
      tables[kind] ??= {};
      const table = tables[kind];
      table[path] = write(kind, value, path, true);
      return path;
    }
    if (frame && kind === "notice")
      return list(value).map((v, i) => scalar(i === 1 ? publicNotice(v) : v));
    if (kind === "point" || kind === "notice" || kind === "values") return list(value).map(scalar);
    if (typeof value !== "object" || Array.isArray(value))
      throw Error("Invalid " + kind + " at " + path);
    const row = object(value);
    if (kind === "counts")
      return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, scalar(v)]));
    if (kind === "booking") return b.bookingRecord(row);
    const layout = layouts[kind === "gate" ? "pack" : kind]!;
    const result: Row = {};
    const absent: string[] = [];
    function field(key: string, child?: string) {
      if (!Object.hasOwn(row, key)) return;
      const data = row[key];
      if (world.jeweled !== undefined && (key === "jewel" || key === "jewels") && data != null)
        return;
      if (data === undefined) {
        absent.push(key);
        return;
      }
      if (frame && key === "retreatRule") result[key] = true;
      else if (data !== null && child === "job") {
        const pick = {
          kiln: b.kilnRecord,
          commission: b.commissionRecord,
          freight: b.freightRecord,
        }[key]!;
        result[key] = pick(object(data));
      } else result[key] = child ? write(child, data, path + "/" + key) : scalar(data);
    }
    for (const key of layout.scalars) field(key);
    // The next jewel command cycles through the kinds in discovery order.
    if (kind === "jewels") {
      for (const key of Object.keys(row))
        if (Object.hasOwn(layout.children, key)) field(key, layout.children[key]);
    } else {
      for (const [key, child] of Object.entries(layout.children)) field(key, child);
    }
    if (kind === "shot") {
      if (row.site) result.shooter = row.shooter ?? null;
      else result.shooter = world.crew[row.index as number]?.name;
    }
    if (absent.length) result.unset = absent;
    return result;
  }
  return { stop, town: object(write("town", world, "town")), tables, equipment };
}

const requiredNumbers: Record<string, string[]> = {
  town: [
    "open",
    "raises",
    "lost",
    "drive",
    "setGlass",
    "oil",
    "iron",
    "fuel",
    "parts",
    "travel",
    "glass",
    "shipments",
  ],
  citizen: ["identity", "progress", "prior", "direction", "walk", "delay", "load", "role"],
  pack: ["health", "rank", "charge"],
  route: ["length"],
  scout: ["identity", "run", "deckAt", "wounds", "delay"],
  shot: ["left", "base", "arrival"],
  work: ["left", "level"],
};

// The input is freshly parsed JSON. Index the explicitly owned rows first,
// then resolve foreign keys in place so reciprocal targets share one object.
export function restoreCheckpoint(input: unknown, b: Bindings): World {
  return restoreRecords(input, b, false);
}

export function restoreFrame(input: unknown, b: Bindings): World {
  return restoreRecords(input, b, true);
}

function restoreRecords(input: unknown, b: Bindings, frame: boolean): World {
  const layouts: Record<string, Shape> = frame ? broadcastShapes : shapes;
  const root = object(input);
  if (frame ? root.$frame !== 1 : root.$schema !== 4) throw Error("Unsupported world schema");
  for (const key of Object.keys(root))
    if (![frame ? "$frame" : "$schema", "stop", "tables", "town", "equipment"].includes(key))
      throw Error("Unknown checkpoint section");
  const tables = object(root.tables);
  for (const key of Object.keys(tables))
    if (!shared.has(key)) throw Error("Unknown checkpoint table");
  const town = object(root.town) as World;
  if (!Array.isArray(town.crew) || !Array.isArray(town.packs) || town.packs.length !== 3)
    throw Error("Missing checkpoint roster or encounters");
  if (
    town.expedition &&
    (!Array.isArray(town.expedition.crew) ||
      !Array.isArray(town.expedition.sites) ||
      !town.expedition.mill)
  )
    throw Error("Missing expedition records");
  if (
    !["landing", "boarding", "travel", "unloading"].includes(String(town.phase)) ||
    typeof town.phase !== "string"
  )
    throw Error("Invalid checkpoint phase");
  if (town.phase === "travel" && (!Array.isArray(town.ahead) || town.ahead.length !== 3))
    throw Error("Missing next encounters");
  if (
    town.expedition &&
    (!town.expedition.siege || !Array.isArray(object(town.expedition.siege).flight))
  )
    throw Error("Missing expedition siege");
  const { byId } = index(town);
  const restored = new Map<string, unknown>();
  const pending = new Set<string>();
  function restore(kind: string, value: unknown, inline = false): unknown {
    if (value === null) return null;
    if (kind.endsWith("[]"))
      return list(value).map((item) => {
        if (item === null && kind !== "colour[]")
          throw Error("Missing checkpoint " + kind.slice(0, -2));
        return restore(kind.slice(0, -2), item);
      });
    if (references.has(kind)) {
      if (kind === "packId" && typeof value === "string") return restore("gate", value);
      const target = byId.get(kind)?.get(value as Key);
      if (!target) throw Error("Broken checkpoint " + kind);
      return target;
    }
    if (!inline && shared.has(kind)) {
      if (typeof value !== "string") {
        const id = object(value).landmark;
        const fixed = typeof id === "string" ? b.landmarks.get(id) : undefined;
        if (
          !fixed ||
          (kind === "point" ? !Array.isArray(fixed) : kind !== "route" || !("points" in fixed))
        )
          throw Error("Invalid checkpoint landmark");
        return fixed;
      }
      const table = object(tables[kind]);
      if (!Object.hasOwn(table, value)) throw Error("Missing checkpoint " + kind);
      const key = kind + ":" + value;
      if (restored.has(key)) return restored.get(key);
      if (pending.has(key) || pending.size > 16) throw Error("Circular checkpoint route");
      pending.add(key);
      if (table[value] == null) throw Error("Missing checkpoint " + kind);
      const data = restore(kind, table[value], true);
      pending.delete(key);
      restored.set(key, data);
      return data;
    }
    if (frame && kind === "notice" && publicNotice(list(value)[1]) !== list(value)[1])
      throw Error("Private hunt notice");
    if (kind === "values" || kind === "notice") return list(value).map(scalar);
    if (kind === "point") {
      const point = list(value);
      if (point.length !== 2 || !point.every(Number.isFinite))
        throw Error("Invalid checkpoint point");
      return point;
    }
    const row = object(value);
    if (kind === "job" || kind === "booking") return row;
    if (kind === "counts") {
      for (const n of Object.values(row)) scalar(n);
      return row;
    }
    const layout = layouts[kind === "gate" ? "pack" : kind]!;
    const absent = Object.hasOwn(row, "unset") ? list(row.unset) : [];
    delete row.unset;
    for (const [key, data] of Object.entries(row)) {
      if (frame && key === "retreatRule" && data !== true) throw Error("Private retreat rule");
      if (
        layout.children[key] === "job" &&
        data !== null &&
        (typeof data !== "object" || Array.isArray(data))
      )
        throw Error("Invalid " + key + " record");
      if (Object.hasOwn(layout.children, key)) row[key] = restore(layout.children[key]!, data);
      else if (layout.scalars.includes(key)) scalar(data);
      else throw Error("Unknown " + kind + " field " + key);
    }
    for (const key of absent) {
      if (
        typeof key !== "string" ||
        Object.hasOwn(row, key) ||
        !(layout.scalars.includes(key) || Object.hasOwn(layout.children, key))
      )
        throw Error("Invalid unset field");
      row[key] = undefined;
    }
    if (kind === "shot" && row.site) {
      if (!Object.hasOwn(row, "shooter")) throw Error("Missing shot source");
      if (row.shooter === null) delete row.shooter;
      else if (!byId.get("scoutId")?.has(row.shooter as Key)) throw Error("Unknown shot source");
    }
    if (kind === "shot" && !row.site) {
      if (typeof row.shooter !== "string" || town.crew[row.index as number]?.name !== row.shooter)
        throw Error("Invalid hunt projectile owner");
      delete row.shooter;
    }
    for (const key of requiredNumbers[kind] ?? [])
      if (!Number.isFinite(row[key])) throw Error("Invalid " + kind + " " + key);
    if (
      kind === "route" &&
      (!Array.isArray(row.points) ||
        row.points.length < 2 ||
        row.points.some((p) => !p) ||
        !Array.isArray(row.stops) ||
        !row.stops.every(Number.isFinite) ||
        row.stops.length !== row.points.length)
    )
      throw Error("Invalid checkpoint route");
    // These quantities become hauling XP when the carrier arrives.
    if (kind === "citizen" || kind === "scout") {
      const cargo = kind === "citizen" ? row.load : row.bundle;
      const rate = kind === "citizen" ? 12 : 3;
      if (
        typeof cargo !== "number" ||
        cargo < 0 ||
        !Number.isSafeInteger(cargo) ||
        !Number.isSafeInteger(cargo * rate)
      )
        throw Error("Invalid checkpoint cargo");
    }
    if (kind === "citizen" && (!row.look || !row.road)) throw Error("Missing citizen look or road");
    return row;
  }
  restore("town", town);
  for (const [kind, table] of Object.entries(tables)) {
    for (const key of Object.keys(object(table)))
      if (!restored.has(kind + ":" + key)) throw Error("Unused checkpoint " + kind);
  }
  return town;
}
