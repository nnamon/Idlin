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
  [2284, "2468a4e72533b616696d84c5f29a84aa864cb9a07d57a937c190e479bae9a443"],
  [2820, "621f19dba9f383a561ea37dbddc7216534a60dc79e3be9b70ce4078190e93ee6"],
  [4600, "05bf8f54979099579573e8cb44b184c8765f53104cf3c1c6bde1ce159b7be9a6"],
  [4935, "15e5f5d329876e64c1c661dba200631fc1e5d6f9614bc3cdca8a0f633a5031fd"],
  [5700, "b356f2e00055fc0b7a39be55040d44235a95076a67fd2e5002a4b4d189a3ba97"],
  [7500, "43d035394f496e428147310a501bb02224ff4b389141d23dc788629a030b9ffe"],
  [9200, "9451c93ca3f87422d82856ecd7b5461d30402f7d4384d473efb0d18f4d964ab7"],
  [10800, "cd9d9160bfb25ce80389f6a350fda9270ff642cc3236659925df40efc3239aff"],
  [12300, "5ffbb33e3a9c370986fa58c58b33673d1c892ac132f921f954823855a3be9ab3"],
  [13558, "5d4951641720c8e4c595cc2a4072f1bba7f319ac0bc90d1ce786a91670b3edb4"],
];

// The old Silver yard changes only the three checkpoints ashore.
const roadside = new Map([
  [2284, "799e9c1d4a4478d81a27754c62ee66e333b282a09f14548b0a4552d5aaebdc69"],
  [2820, "a0d50af88cf457de7b0fedfd9c77a07002e628ef6521e58985530965a2c4488a"],
  [4600, "8eb41e7f6f9978ba9e9396d4578093dff5e73b2170f9fb85cc0f5edee11a262f"],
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
