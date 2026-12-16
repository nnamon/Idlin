const assert = require("node:assert/strict");
const fs = require("node:fs");
const { names } = require("./crew.cjs").readCrew();
const { valley, stepVoyage, packWorld, unpackWorld } = require("./runtime.cjs");
const native = require("./destinations.ts");
const bundled = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules.destinations",
)();
assert.deepEqual(native.sites, bundled.sites);
assert.deepEqual(native.mill, bundled.mill);
assert.deepEqual(native.legacy, bundled.legacy);
for (const key of ["northFord", "southFord", "eastMarch"])
  assert.deepEqual(native[key], bundled[key]);
for (const rules of [native, bundled]) {
  const row = ["field", "Field", 1, null, [1, 2], [3, 4]];
  for (const bad of [
    [row, row],
    [[null, ...row.slice(1)]],
    [[undefined, ...row.slice(1)]],
    [["field", null, ...row.slice(2)]],
    [[...row.slice(0, -1), null]],
    [["watermill", ...row.slice(1)]],
    [["other", "Field", 2, "wolf", [1, 2], [3, 4]]],
    [row.slice(0, -1)],
  ])
    assert.throws(() => rules.defineSites(bad), /Invalid Basin destination/);
}

const town = valley(names, true);
town.voyage = true;
while (town.tick < 4600) stepVoyage(town);
const saved = packWorld(town);
const load = (text) => unpackWorld(text, names);
assert.equal(packWorld(load(saved)), saved);
const field = town.expedition;
assert.equal(field.sites.length, 22);
const destinations = [...field.sites, field.mill];
assert.equal(new Set(destinations.map((site) => site.id)).size, 23);
for (const site of destinations) assert.equal(native.legacy.get(site.name), site.id);
const records = JSON.parse(saved);
const sites = (data) => [...data.town.expedition.sites, data.town.expedition.mill];
assert.equal(sites(records).filter((r) => r.road.landmark.startsWith("basin/")).length, 23);
for (const mutate of [
  (a) => {
    a.id = "unknown";
  },
  (a) => {
    delete a.id;
  },
  (a, b) => {
    a.id = b.id;
  },
  (a, b) => {
    a.road = b.road;
  },
  (a) => {
    a.guard = "drake";
  },
  (a) => {
    a.name = "Iron";
  },
  (a, b, mill) => {
    mill.id = "pears";
  },
]) {
  const copy = structuredClone(records);
  mutate(...["pears", "iron", "watermill"].map((id) => sites(copy).find((r) => r.id === id)));
  assert.throws(() => load(JSON.stringify(copy)), /Incompatible expedition|siteId/);
}

for (const corrupt of [
  (f) => {
    f.sites.find((site) => site.id === "silver").furnaceYard = "true";
  },
  (f) => {
    f.sites.find((site) => site.id === "silver").furnaceYard = false;
  },
  (f) => {
    f.sites.find((site) => site.id === "iron").furnaceYard = true;
  },
  (f) => {
    f.sites[0] = null;
  },
  (f) => {
    f.sites[0] = undefined;
  },
  (f) => {
    for (const site of [...f.sites, f.mill]) delete site.id;
  },
  (f) => {
    f.sites[0].west = !f.sites[0].west;
  },
  (f) => {
    f.shots.push({ site: f.mill, left: 0, base: 0, arrival: 1 });
  },
  (f) => {
    f.crew[0].nextSite = { ...f.sites[0] };
  },
]) {
  const copy = load(saved);
  corrupt(copy.expedition);
  assert.throws(() => load(packWorld(copy)), /Incompatible expedition|siteId/);
}

const queued = load(saved);
const f = queued.expedition;
f.crew[0].site = f.mill;
f.crew[0].nextSite = f.sites[2];
f.sites.reverse();
const restored = load(packWorld(queued)).expedition;
assert.equal(restored.crew[0].site, restored.mill);
assert.equal(restored.crew[0].nextSite, restored.sites[2]);

// Recreate the previous representation with anonymous roads and no IDs.
const old = load(saved);
for (const site of [...old.expedition.sites, old.expedition.mill]) {
  delete site.id;
  site.road = structuredClone(site.road);
}
const legacy = load(require("./runtime.cjs").packGraph(old));
old.expedition.sites[0].road.points[1][0]++;
assert.throws(() => load(require("./runtime.cjs").packGraph(old)), /Incompatible expedition/);
const current = load(saved);
while (town.tick < 5200) {
  for (const world of [town, legacy, current]) stepVoyage(world);
  if (town.tick % 100 === 0) {
    const expected = packWorld(town);
    assert.equal(packWorld(current), expected);
    assert.deepEqual(JSON.parse(packWorld(legacy)), JSON.parse(expected));
  }
}
assert.ok(!town.expedition);
console.log("23 Basin destinations matched from siege through departure");
