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
  [1880, "1bbbad77866ba767e64c8b3d81d2f75988db02405c8e3cf9c3d3e9d2cd5e2dff"],
  [2284, "038f9e78f7b4cbecd631fbce7709c3f89d197580a135e3f444799fd1f6ef6005"],
  [2820, "e4f000938b48efc7ddee986d39894d361094b9b76d29ec1ea447a97d051e5a82"],
  [4600, "d5841d88836c644f29b282090a66b383f3335c0e65031feb7b84038d87953d22"],
  [4935, "a8cd9864fccfb3afad145521449d058c61133011568d61fd2c4557f38db1a6fe"],
  [5700, "917994d478af6720f2dd39533d3e49cfc04ae9d54a7b5f80054d6ec3afc43125"],
  [7500, "3084bd0b3d0123f821db45e48500bbd36c25f837283eb97ebee1c72ca88a6588"],
  [9200, "5d8f0f96c1f18490672c871cb5373f35bd62f14a2fb731c080f91e2b14c15b7d"],
  [10800, "d35d287b360a8709d1e578aa8c488cabb72da2990f0b617b5dc8d067f2cec61f"],
  [12300, "e9a0c5b4729756fe25391362bf717b03e88a143b92a5bf7c3b066463e19cdce2"],
  [13558, "1d1046e38011e2d50843f6383829c85536d4cb7cdcac9743482b01817e59b073"],
];

// The old Silver yard changes only the three checkpoints ashore.
const roadside = new Map([
  [2284, "12dbc6beba9a48b703fb2cba01982406fba49d2c05b1d815cbda9d90dc4ea761"],
  [2820, "38b4f055669e2adbc7336f6b63ce900f82266c96c36e567de99587c3b2f0f619"],
  [4600, "8ebfe3b0f8fe96dae88c1fe12e5dc35ffa861faf704044e1bf3946ddb5efb1c0"],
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
