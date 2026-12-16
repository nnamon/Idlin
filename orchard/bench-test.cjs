const assert = require("node:assert/strict");
const fs = require("node:fs");
const native = require("./runtime.cjs");
const { worldHash } = require("./voyage-hash.cjs");
const names = require("./crew.cjs").readCrew().names.concat(["A", "B", "C", "D", "E"]);
const bundle = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();

// Encode each path through the old graph writer, then restore the field name.
function legacy(town, pack) {
  const records = JSON.parse(pack({ ...town, oldBookings: town.crew.map((m) => m.booking) }));
  const old = records[records[0].oldBookings[0]];
  for (const [i, [id]] of records[records[0].crew[0]].entries()) records[id].booking = old[i];
  delete records[0].oldBookings;
  return records;
}
function check({ valley, stepTown, packGraph, packWorld, unpackWorld }) {
  const town = valley(names, true);
  const load = (s) => unpackWorld(s, names);
  while (town.phase !== "boarding" && town.tick < 3000) stepTown(town);
  for (const m of town.crew) {
    m.stash = 2;
    m.fur = m.index === 0 ? 2 : 0;
  }
  while (town.phase === "boarding" && town.tick < 3500) stepTown(town);
  assert.equal(town.phase, "travel");
  const first = town.crew[0];
  assert.equal(first.booking.begin, 97);
  assert.deepEqual(
    town.crew.filter((m) => m.booking.index === 3).map((m) => m.booking.begin),
    [97, 164, 231, 298, 365],
  );
  const saved = packWorld(town);
  const booking = (rows) =>
    rows.town ? rows.town.crew[0].booking : rows[rows[rows[rows[0].crew[0]][0][0]].booking[0]];
  assert.deepEqual(booking(JSON.parse(saved)), { shop: "lower-centre", berth: 0, begin: 97 });
  for (const patch of [
    { shop: "unknown" },
    { berth: 10 },
    { begin: 98 },
    { begin: 97.5 },
    { begin: 400 },
    { face: 1 },
  ]) {
    const rows = JSON.parse(saved);
    Object.assign(booking(rows), patch);
    assert.throws(() => load(JSON.stringify(rows)), /Invalid bench/);
  }
  for (const change of ["face", "point", "stop", "length"]) {
    const rows = legacy(town, packGraph),
      job = booking(rows),
      path = rows[job.path[0]];
    if (change === "face") job.face *= -1;
    if (change === "point") rows[rows[path.points[0]][1][0]][0]++;
    if (change === "stop") rows[path.stops[0]][1]++;
    if (change === "length") path.length++;
    assert.throws(() => load(JSON.stringify(rows)), /Invalid legacy bench route/);
  }
  const cancelled = load(saved);
  const client = cancelled.crew[0];
  client.booking = null;
  client.settingTrip = client.tailoring = false;
  assert.throws(() => load(packGraph(cancelled)), /Invalid bench queue/);
  cancelled.lastBasin = { at: cancelled.tick, fallen: [client.name], missing: [] };
  assert.equal(load(packWorld(cancelled)).crew[10].booking.begin, 164);
  for (const role of [
    "reserved",
    "garden",
    "embroidery",
    "hawk.keeper",
    "commission.client",
    "commission.maker",
  ]) {
    for (const source of [saved, packWorld(cancelled)]) {
      const conflict = load(source);
      const [job, key] = role.split(".");
      if (key) conflict[job] = { [key]: conflict.crew[0] };
      else conflict.crew[0][job] = true;
      assert.throws(
        () => load(packGraph(conflict)),
        source === saved ? /Invalid bench assignment/ : /Invalid bench queue/,
      );
    }
  }
  for (const patch of [{ missing: null }, { fallen: client.name }, { missing: "" }]) {
    const copy = load(packWorld(cancelled));
    Object.assign(copy.lastBasin, patch);
    assert.throws(() => load(packGraph(copy)), /Invalid bench queue/);
  }
  cancelled.expedition = {};
  assert.throws(() => load(packGraph(cancelled)), /Invalid bench queue/);
  const copies = [];
  for (const travel of [0, 97, 131, 132, 137, 399, 400]) {
    while (town.travel < travel) stepTown(town);
    assert.equal(first.stash, travel <= 131 ? 2 : 1);
    assert.equal(first.mantle || 0, travel <= 131 ? 0 : 2);
    const packed = packWorld(town);
    for (const source of [packed, JSON.stringify(legacy(town, packGraph))]) {
      const copy = load(source);
      assert.equal(worldHash(copy), worldHash(town));
      assert.equal(packWorld(copy), packed);
      copies.push(copy);
    }
  }
  for (const run of [town, ...copies]) while (run.phase === "travel") stepTown(run);
  for (const copy of copies) assert.equal(packWorld(copy), packWorld(town));
  assert.equal(town.crew[17].stash, 1);
  const end = town.tick + 3000;
  while (town.phase !== "boarding" && town.tick < end) stepTown(town);
  assert.equal(town.phase, "boarding");
  town.crew[0].reserved = true;
  [town.crew[0].seat, town.crew[1].seat] = [town.crew[1].seat, town.crew[0].seat];
  assert.equal(worldHash(load(packWorld(town))), worldHash(town));
  return worldHash(town);
}
assert.equal(check(native), check(native.createRuntime(bundle)));
console.log("Five fitting benches matched with a full deck, a cancelled booking and legacy routes");
