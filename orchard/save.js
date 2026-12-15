const lockCircuit = new URLSearchParams(globalThis.location?.search).get("route") === "lock";
const voyageMode =
  !lockCircuit &&
  new URLSearchParams(globalThis.location?.search).has("voyage") &&
  !new URLSearchParams(globalThis.location?.search).has("basin");
const saveKey = lockCircuit
  ? "idlin.orchard.lock.v1"
  : voyageMode
    ? "idlin.orchard.voyage.v1"
    : "idlin.orchard.v1";
const paths = [...roads, ...snowRoads, ...winterTrails, shelf];
const fixedRoutes = [
  ...new Set([
    ...paths,
    ...paths.flatMap((path) => path.points),
    mews,
    fieldPost,
    ...stairs,
    ...berths,
    ...abbeyWay,
    ...shops,
    ...postTrades,
    ...postTrades.map((trade) => trade.start),
  ]),
];

function packWorld(world) {
  const ids = new Map(fixedRoutes.map((route, index) => [route, index]));
  const records = [];
  function link(value) {
    if (value === undefined) return [];
    if (value === null || typeof value !== "object") return value;
    if (!ids.has(value)) {
      const index = ids.size;
      ids.set(value, index);
      const record = Array.isArray(value) ? [] : {};
      records.push(record);
      for (const key of Object.keys(value)) record[key] = link(value[key]);
    }
    return [ids.get(value)];
  }
  link(world);
  return JSON.stringify(records);
}

function unpackWorld(text, names, arrivals = []) {
  const records = JSON.parse(text);
  const objects = fixedRoutes.concat(records);
  for (const record of records) {
    for (const [key, value] of Object.entries(record)) {
      if (!Array.isArray(value)) continue;
      if (value.length && !objects[value[0]]) throw Error("Broken world reference");
      record[key] = objects[value[0]];
    }
  }
  const world = records[0];
  const roster = [...names].sort().concat(arrivals);
  if (
    !Number.isSafeInteger(world.tick) ||
    world.tick < 1 ||
    world.crew.length !== roster.length ||
    world.crew.some((member, index) => member.name !== roster[index] || member.index !== index)
  )
    throw Error("Incompatible world or roster");
  loot.validate(world);
  const ledgers = new Set();
  for (const member of world.crew) {
    if (!tactics.validPlan(member)) throw Error("Invalid hunt plan");
    progression.validate(member);
    if (member.xp === undefined) continue;
    if (ledgers.has(member.xp)) throw Error("Shared experience ledger");
    ledgers.add(member.xp);
  }
  const mill = world.packs[1];
  if (
    regionIndex(world) === 3 &&
    (mill?.started != null || mill?.operator != null) &&
    (!Number.isSafeInteger(mill.started) ||
      mill.started < 1 ||
      mill.started > world.tick ||
      !roster.includes(mill.operator))
  )
    throw Error("Invalid Mere bell");
  const farBank = world.packs[2];
  if (farBank && ("clearedAt" in farBank || "clearedBy" in farBank)) {
    if (
      regionIndex(world) !== 4 ||
      !Number.isSafeInteger(farBank.clearedAt) ||
      farBank.clearedAt <= 0 ||
      farBank.clearedAt > world.tick ||
      !roster.includes(farBank.clearedBy)
    )
      throw Error("Invalid stair clearance");
  }
  if (farBank?.valve != null) {
    const { by, started } = farBank.valve;
    if (
      regionIndex(world) !== 2 ||
      !roster.includes(by) ||
      (started !== undefined &&
        (!Number.isSafeInteger(started) || started < 1 || started > world.tick))
    )
      throw Error("Invalid discharge valve");
  }
  if (world.flywheel != null && typeof world.flywheel !== "boolean")
    throw Error("Invalid flywheel");
  if (world.expedition && (typeof validateExpedition !== "function" || !validateExpedition(world)))
    throw Error("Incompatible expedition");
  for (const citizen of world.crew) {
    if (
      (citizen.cordial != null && !roster.includes(citizen.cordial)) ||
      (citizen.drinking != null &&
        (!roster.includes(citizen.drinking) ||
          citizen.cordial ||
          !citizen.load ||
          citizen.direction !== -1 ||
          !citizen.progress ||
          world.phase === "travel"))
    )
      throw Error("Invalid cordial");
    if (citizen.bottling != null) {
      const client = citizen.bottling;
      if (
        !world.crew.includes(client) ||
        !canBottle(world, citizen) ||
        pressTime(world, citizen) > 179 ||
        world.crew.some((other) => other !== citizen && other.bottling === client) ||
        (pressTime(world, citizen) >= 149
          ? client.cordial !== citizen.name
          : client.cordial != null)
      )
        throw Error("Invalid bottling shift");
    }
    const trip = citizen.transfer;
    if (
      trip?.wait != null &&
      (!Number.isSafeInteger(trip.wait) ||
        trip.wait < 0 ||
        (trip.wait > 0 &&
          (world.phase === "boarding"
            ? trip.at !== 0
            : world.phase !== "unloading" || trip.at !== trip.path.length)) ||
        trip.wait >
          Math.ceil(Math.max(...world.crew.map((m) => m.transfer?.path.length ?? 0)) / 4.6))
    )
      throw Error("Invalid gangway wait");
    if (citizen.sashOrder) {
      if (citizen.loomOrder) throw Error("Invalid court commission");
      citizen.loomOrder = { ...citizen.sashOrder, kind: "sash" };
      delete citizen.sashOrder;
    }
    const order = citizen.loomOrder;
    if (
      order &&
      (!["sash", "laurel"].includes(order.kind) ||
        !world.stores ||
        citizen[order.kind] ||
        (order.maker &&
          !world.crew.some(
            (hand) =>
              hand.name === order.maker &&
              hand.embroidery?.client === citizen &&
              (hand.embroidery.kind ?? "sash") === order.kind,
          )))
    )
      throw Error("Invalid court commission");
    for (const piece of [order, citizen.sash, citizen.laurel]) {
      if (!piece) continue;
      if (
        !Number.isSafeInteger(piece.at) ||
        piece.at < 1 ||
        piece.at > world.tick ||
        (piece !== order && (typeof piece.worn !== "boolean" || !roster.includes(piece.maker)))
      )
        throw Error("Invalid court commission");
    }
    if (citizen.basinStyle != null && !Object.hasOwn(basinStyles, citizen.basinStyle))
      throw Error("Unknown hunting style");
    for (const [kind, item] of Object.entries(citizen.jewels ?? {})) {
      if (typeof item === "number") {
        const piece = ownedJewel(citizen.name, kind, item);
        citizen.jewels[kind] = piece;
        if (citizen.jewel?.kind === kind) citizen.jewel = piece;
      } else if (
        !item ||
        (item.amber != null && item.amber !== true) ||
        (item.opal != null && (item.opal !== true || item.amber)) ||
        item.kind !== kind ||
        item.owner !== citizen.name ||
        item.id !== ownedJewel(citizen.name, kind, item.rank).id
      )
        throw Error("Invalid jewel ownership");
    }
    if (
      (citizen.jewel && citizen.jewels?.[citizen.jewel.kind] !== citizen.jewel) ||
      (citizen.jewelStored != null &&
        (citizen.jewel || !Object.hasOwn(citizen.jewels ?? {}, citizen.jewelStored)))
    )
      throw Error("Invalid jewel selection");
    citizen.look ??= startingLook(citizen.name, citizen.identity);
    citizen.look.hair ??= null;
    citizen.look.garment ??= null;
    const { face, dye, hair, garment } = citizen.look;
    if (
      !Number.isInteger(face) ||
      face < 0 ||
      face >= foundingCast.length ||
      (citizen.collarOnly !== undefined && typeof citizen.collarOnly !== "boolean") ||
      (hair !== null && (typeof hair !== "string" || !Object.hasOwn(hairstyles, hair))) ||
      (garment !== null && (typeof garment !== "string" || !Object.hasOwn(garments, garment))) ||
      (dye !== null && !Object.hasOwn(clothDyes, dye))
    )
      throw Error("Invalid citizen appearance");
  }
  return world;
}

function openWorld(names) {
  let previous;
  let writable = true;
  function disable(error) {
    writable = false;
    console.warn("Orchard Lock: local saving disabled", error);
    document.getElementById("save-status").hidden = false;
  }
  function checkpoint() {
    if (!writable) return;
    try {
      if (localStorage.getItem(saveKey) !== previous) throw Error("Another tab changed the save");
      const next = packWorld(world);
      if (next !== previous) localStorage.setItem(saveKey, next);
      previous = next;
    } catch (error) {
      disable(error);
    }
  }
  let world;
  try {
    previous = localStorage.getItem(saveKey);
    if (previous !== null) world = unpackWorld(previous, names);
  } catch (error) {
    disable(error);
  }
  if (!world) {
    world = valley(names, true, lockCircuit);
    stepTown(world);
  }
  return { world, checkpoint };
}
