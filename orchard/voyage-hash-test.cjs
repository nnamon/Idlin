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
        if (!Array.isArray(ref) || !/^(calder|steps)\/\w+\/-?\d+,-?\d+$/.test(ref[0])) continue;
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
  [750, "aeb06598869af22cf903c173a9aa8fef7f6701ba5e59d37d46f748e10f37ad1d"],
  [1880, "e25f8fbaece499d08ed706c6ed389c5bbe55b1217df72a32fd8d66e839a83525"],
  [2284, "bfefe0cdbf80802d710bfe3397da23ed25afcfd6657896524de56c4a3b081f45"],
  [2820, "0553b67c671e6dea80d9572ff874172ecb9ffc41edf90dca555648502d30bfdb"],
  [4600, "6c8bb093b516d136b47e952d9f96bea65e284a89a67dbd5ce2a4c79102537dfa"],
  [4935, "1449ee463d299f5e09e7aced9bcf91bce1084ec8a6e4ddc19b3ef4507b36d93c"],
  [5700, "5ad7a79e4c70369e8594ce993dbf6664a8a34d0d6c3c0a8f2f79b52f04f57b52"],
  [7500, "76de58ee18e1c24eb2de7c4865168aa077d3f93f62952e490b0804865714322e"],
  [9200, "1cc86dbf1a5b9c4b7f27d565133ef6457a542ea367e71dc9fe5a667bc5538221"],
  [10800, "135347de96baa47cbce062a18f5c4cccf94089099fc4504274916333a5cc61b9"],
  [12300, "8676a6866f282aab55be6369888b525e72d79c4d79cde4723e529921b9c131d1"],
  [13558, "5df1d9363434b9265032685aa39f0fe2364b1e15da243c251218a41d5de08813"],
];

// The old Silver yard changes only the three checkpoints ashore.
const roadside = new Map([
  [2284, "17403506d3ea510ad1d9fa222264013aea0e48e63f2add5675bbb30d5e799f91"],
  [2820, "4b69748de58c2c1226e4913acd01569d359e1c04c351ae4cd6ae01cac60c6415"],
  [4600, "6747261d5c887e95b92b5b74dfc4562e82fec5153b193cbf097915002d65c154"],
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
  while (town.tick < 31866) {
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
  while (town.tick < 31870) runtime.stepVoyage(town);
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
