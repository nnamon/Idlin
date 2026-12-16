const assert = require("node:assert/strict");
const fs = require("node:fs");
const native = require("./runtime.cjs");
const { names } = require("./crew.cjs").readCrew();
const { worldHash } = require("./voyage-hash.cjs");
const bundled = native.createRuntime(
  Function(fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules")(),
);

// The lift hand joins an existing party after the save. Their approaches
// share the stair at Sun Steps and the entire north trail at Calder.
for (const runtime of [native, bundled]) {
  for (const [size, tick, end] of [
    [3, 12741, 12750],
    [4, 8220, 8357],
    [5, 7672, 7809],
  ]) {
    const roster = names.slice(0, size);
    const town = runtime.valley(roster, true);
    town.voyage = true;
    while (town.tick < tick) runtime.stepVoyage(town);
    const saved = runtime.packWorld(town);
    const resumed = runtime.unpackWorld(saved, roster);
    assert.equal(worldHash(resumed), worldHash(town));
    // Recreate the inline points written before regional landmarks.
    const records = JSON.parse(runtime.packGraph(town));
    const points = new Map();
    for (const record of records) {
      for (const ref of Object.values(record)) {
        if (!Array.isArray(ref) || !/^(calder|steps)\/\w+\/\d+,\d+$/.test(ref[0])) continue;
        const id = ref[0];
        if (!points.has(id))
          points.set(id, records.push(id.split("/").at(-1).split(",").map(Number)) - 1);
        ref[0] = points.get(id);
      }
    }
    assert.ok(points.size > 0);
    const legacy = runtime.unpackWorld(JSON.stringify(records), roster);
    assert.equal(runtime.packWorld(legacy), saved);
    while (town.tick < end) {
      runtime.stepVoyage(town);
      runtime.stepVoyage(resumed);
      runtime.stepVoyage(legacy);
    }
    assert.equal(worldHash(legacy), worldHash(town));
    assert.equal(worldHash(resumed), worldHash(town), `crew ${size} at ${end}`);
  }
}

// Two different chases used to point at the same inline north trail.
for (const runtime of [native, bundled]) {
  const town = runtime.valley(names, true);
  town.voyage = true;
  while (town.tick < 8900) runtime.stepVoyage(town);
  const saved = runtime.packWorld(town);
  const paths = town.crew.filter((m) => m.role === 5).map((m) => m.returnRoad ?? m.road);
  assert.equal(paths.length, 2);
  assert.equal(paths[0].trail, paths[1].trail);
  const inline = structuredClone(paths[0].trail);
  for (const path of paths) {
    path.trail = inline;
    path.points = [...inline.points, path.points.at(-1)];
  }
  const restored = runtime.unpackWorld(runtime.packWorld(town), names);
  assert.equal(runtime.packWorld(restored), saved);
}

// Each party of a full crew used to write its whole trail inline.
for (const runtime of [native, bundled]) {
  for (const tick of [7700, 8700, 10500]) {
    const town = runtime.valley(names, true);
    town.voyage = true;
    while (town.tick < tick) runtime.stepVoyage(town);
    const saved = runtime.packWorld(town);
    const inline = new Map();
    for (const member of town.crew) {
      if (member.role < 5 || member.road.trail || member.road.refuge) continue;
      if (!inline.has(member.road)) inline.set(member.road, structuredClone(member.road));
      member.road = inline.get(member.road);
    }
    assert.ok(inline.size > 1);
    const restored = runtime.unpackWorld(runtime.packWorld(town), names);
    assert.equal(runtime.packWorld(restored), saved, `whole trails at ${tick}`);
  }
}

// One circuit, including the Opal fight and the shield.
const checkpoints = [
  [750, "81e2c7f1597a94a4a41777e357a347a939e39df7d62c09150c3146cba59f2105"],
  [1880, "85683f5a6c8a340624348fd7848242af5d743bf085852de0fb05c56936a52e32"],
  [2284, "99fd9ef9e52ab5863e9f0ca2cad89968e8913f101914fda1b7e131b554ab1f76"],
  [2820, "3570a7ce079c9f11a368ca48646011e9376ab9268af1a89591160ebcd68670ab"],
  [4600, "c34a97955fbe884ee1862c12fb6b7153db2039fb1b2accce716d455855e7e788"],
  [4935, "9ab36de68af32c4fa1d8fc4f4fc13ebf7b66ed99ba59a186469a9e85578f4967"],
  [5700, "bae0543660c4024389eb4870067dce5892ab7586b78ee0219cf3a8b303a86e0f"],
  [7500, "fdb3df2f4892aa1fda42ed0486a7da51ce8c9e91460fa544d9978df15b76d565"],
  [9200, "21732dd6902397d87c9f92b31b2af11abc31f18a7579f6e3b542cbed0e50056e"],
  [10800, "fe74742ea70dd182bd4d31afd397b53ed544ba141e7eb877f9c5ea901073938f"],
  [12300, "a21ad4f3f4257d5288292f07c83bae474d697bf26e87c3c61f66176eb25d63a7"],
  [13558, "a5c657cdaf9a53d5e4d1e66e9bfc496f50ede2b4698d86421ee13368dd6b27da"],
];

// The old Silver yard changes only the three checkpoints ashore.
const roadside = new Map([
  [2284, "8033b57adfd3e99636a08d9d3ca303b5fb2143a306b9a70e645c764f329ea68e"],
  [2820, "de6214589932b0e5dd746273e157d9b93eda4c15b9df2899efd03c459a1268be"],
  [4600, "8ee51f7b1492b46396343d4cac3864201263112eed15c11b80baa824d80b54af"],
]);

function trace(runtime, resume, legacy = false) {
  let town = runtime.valley(names, true);
  town.voyage = true;
  const advance = (tick) => {
    while (town.tick < tick) {
      runtime.stepVoyage(town);
      const field = town.expedition;
      if (field && field.tick <= 702)
        assert.equal(runtime.lensAvailable(field), field.tick >= (legacy ? 680 : 702));
    }
  };
  advance(1);
  const citizen = town.crew[0].name;
  assert.ok(runtime.issueOrder(town, citizen, "bow"));
  for (const [tick, expected] of checkpoints) {
    advance(tick);
    if (tick === 2284) {
      const field = town.expedition;
      assert.equal(field.tick, 0);
      if (legacy) delete field.sites.find((site) => site.id === "silver").furnaceYard;
      assert.ok(runtime.fieldCommand(field, citizen, "gather Opal"));
    }
    if (tick === 2820) {
      const scout = town.expedition.crew[0];
      assert.equal(scout.state, "fight");
      assert.equal(scout.site.name, "Opal");
    }
    const digest = worldHash(town);
    assert.equal(
      digest,
      legacy ? (roadside.get(tick) ?? expected) : expected,
      [
        runtime === native ? "native" : "bundle",
        resume ? "resumed" : "continuous",
        legacy ? "roadside" : "furnace",
        tick,
      ].join(" "),
    );

    if (resume) {
      town = runtime.unpackWorld(runtime.packWorld(town), names);
      assert.equal(worldHash(town), digest, "reload at " + tick);
    }
  }
  assert.equal(town.journeys, 6);
}

// LuckyLuka_ returns empty on journey 15. Older saves can carry a
// fraction beyond five strides and used to spend a sixth tick walking.
function quayReturn(runtime) {
  const crew = names.concat(["AshRiver", "BirchBark", "Cedar_9", "Dovetail", "Eider"]).sort();
  let town = runtime.valley(crew, true);
  town.voyage = true;
  const legs = new Set();
  while (town.tick < 31848) {
    runtime.stepVoyage(town);
    for (const rider of town.ferry?.riders ?? []) {
      const { at, path } = rider.rescue;
      if (at === path.length) legs.add(!!town.ferry.returning);
      else assert.equal(at, Math.round(at * 1e6) / 1e6);
    }
  }
  assert.deepEqual(legs, new Set([false, true]));
  assert.equal(town.journeys, 15);
  const worker = () => town.crew.find((member) => member.name === "LuckyLuka_");
  assert.equal(worker().progress, 26);
  worker().progress = 26.000000000000007;
  town = runtime.unpackWorld(runtime.packWorld(town), crew);
  assert.equal(worker().progress, 26.000000000000007);
  while (town.tick < 31852) runtime.stepVoyage(town);
  assert.equal(worker().progress, 5.2);
  runtime.stepVoyage(town);
  assert.equal(worker().progress, 0);
  assert.equal(worker().action, "Unloading");
  assert.equal(worker().hold, 20);
  runtime.stepVoyage(town);
  assert.equal(worker().hold, 19);
}
for (const runtime of [native, bundled]) quayReturn(runtime);

// Fork the same voyage at the gate and make the difference observable.
const fork = native.valley(names, true);
fork.voyage = true;
native.stepVoyage(fork);
const name = fork.crew[0].name;
assert.ok(native.issueOrder(fork, name, "bow"));
while (fork.tick < 2284) native.stepVoyage(fork);
const original = worldHash(fork);
fork.expedition.zoom = 4;
fork.expedition.focus = [0, 0];
assert.equal(worldHash(fork), original);
const other = native.unpackWorld(native.packWorld(fork), names);
assert.ok(native.fieldCommand(fork.expedition, name, "gather Opal"));
assert.ok(native.fieldCommand(other.expedition, name, "gather Iron"));
while (fork.tick < 2820) {
  native.stepVoyage(fork);
  native.stepVoyage(other);
}
assert.notEqual(other.expedition.crew[0].state, fork.expedition.crew[0].state);
assert.notEqual(worldHash(fork), worldHash(other));
const before = worldHash(fork);
// Reverse the packed slots except the root and rewrite numeric references.
const records = JSON.parse(native.packGraph(fork));
const reversed = [records[0], ...records.slice(1).reverse()];
for (const record of reversed) {
  for (const ref of Object.values(record)) {
    if (Array.isArray(ref) && Number.isInteger(ref[0]) && ref[0] > 0)
      ref[0] = records.length - ref[0];
  }
}
assert.equal(worldHash(native.unpackWorld(JSON.stringify(reversed), names)), before);
assert.throws(() => worldHash({ progress: NaN }), /Non-finite/);
assert.equal(worldHash({ rememberCloth: () => true }), worldHash({}));
const home = [1, 2];
const shared = { home, road: native.route([home, [4, 6]]) };
const sharedHash = worldHash(shared);
shared.road.points[0] = [...home];
assert.notEqual(worldHash(shared), sharedHash);

const path = fork.expedition.crew[0].deckPath;
path.points[0] = [...path.points[0]];
assert.equal(worldHash(fork), before);
path.points[0][0]++;
assert.notEqual(worldHash(fork), before);
path.points[0][0]--;
const scout = fork.expedition.crew[0];
scout.site = { ...scout.site };
assert.notEqual(worldHash(fork), before);
assert.equal(worldHash({ a: 1, b: 2 }), worldHash({ b: 2, a: 1 }));

for (const runtime of [native, bundled]) for (const resume of [false, true]) trace(runtime, resume);
for (const runtime of [native, bundled]) trace(runtime, true, true);
console.log("12 voyage checkpoints matched with native and bundled rules, continuous and resumed");
