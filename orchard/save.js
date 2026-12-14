const saveKey = "idlin.orchard.v1";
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

function unpackWorld(text, names) {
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
  const roster = [...names].sort();
  if (
    !Number.isSafeInteger(world.tick) ||
    world.tick < 1 ||
    world.crew.length !== roster.length ||
    world.crew.some((member, index) => member.name !== roster[index] || member.index !== index)
  )
    throw Error("Incompatible world or roster");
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
    world = valley(names, true);
    stepTown(world);
  }
  return { world, checkpoint };
}
