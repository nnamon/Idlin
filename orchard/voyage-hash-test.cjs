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
  [750, "8805336ece92835dcb399f168c17db3f022c8d11774e658c3439a6bed17d61a1"],
  [1880, "0369d119a1e90b8bd17b40af7f0a55d06af5760c63f33c5f9fc0bd0ec6fb7992"],
  [2284, "7eac075f647b32f972a587aefa865c48c5f12e63620201eecd3dccbbc111e277"],
  [2820, "4aa3e84ca86b7961da9e6fc84eb7c4b079e0d88dabdec4236e121f6750e08973"],
  [4600, "48ff4c7a273d4e673b90310ba49de13f924e6c84e951caa19d5b5be63a13f914"],
  [4935, "8a618557c921438fac08c01a9a2adf11260b6e2d3716da4cfd9aa77e8c4cf28b"],
  [5700, "db6c197fc774f2e91af13d8def4dc5d099f5d416835d5954deef2f94016682a2"],
  [7500, "70fb4ceabb0999b2fa716c7e1517679c663544e75362ff60ff57ef9e847d723d"],
  [9200, "a41a747b0add504176a63a22c7cbbe38be88721a4a9843909bf86ce4ff9b13a0"],
  [10800, "19fc0938a10a2241f6c4f07ec83c99439681af86b04e0ef32cb9bbff49b51461"],
  [12300, "332d0041a1cd45a029871d93c2b2a1b3bab3e9fec0e20c3f215b1bd9cfd15c54"],
  [13558, "160fb745da12df1678ce7ec8878e0f3062d08e38c243e04f6a944a028d99948e"],
];

// The old Silver yard changes only the three checkpoints ashore.
const roadside = new Map([
  [2284, "0988274f6f8d5935e672ad88bc3e28bcb2e1cd3b73af37cb7aceb04e8aa1780a"],
  [2820, "3c43b956112ca6b95b4019f9809cf38572ce1f54192e80af29dc7366ee0bdd69"],
  [4600, "0abe3c1b7fa0118277e07ff6a969d589924698a953f2d6f0c82c787d9562e014"],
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
  while (town.tick < 31822) {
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
  while (town.tick < 31826) runtime.stepVoyage(town);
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
