const assert = require("node:assert/strict");
const fs = require("node:fs");
const native = require("./runtime.cjs");
const { names } = require("./crew.cjs").readCrew();
const { worldHash } = require("./voyage-hash.cjs");
const bundled = native.createRuntime(
  Function(fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules")(),
);

// One circuit, including the Opal fight and the shield.
const checkpoints = [
  [750, "e076c756d22b77055101e98ca4a1bc8ec09c7abd3eaffa4b598422a1286e8521"],
  [1880, "2a8d1ad7ed9e73e47d01d8360767571e0f7ae9bca4a1916192fda44d8f047ce9"],
  [2284, "538d0c2755753d2f08695ed72a38278bf7a80469ba46f70e0e2c94145b3930ac"],
  [2820, "aa1f1f9a9a7b4388f5b287314ec74b11ee8c65a7db93a29a0d078dec609e1c41"],
  [4600, "15bb88065c12cf4e0d7a58f62e460a0c594d6d7d46b515cf439a8cc9b5605bcd"],
  [4935, "edb70ce72decaa7bf41003eb97beaac02957bfb1688b4dbfa26f2d89bb2e4166"],
  [5700, "63a6e8d8864c7d336e2b37ec52354c0dcaf14557e016ec83e0635c4e9fa3b0bd"],
  [7500, "51ae7cdfa6da09e4a1196f789f5e19a0083981cfbcc99559e0f39ac97e513e6c"],
  [9200, "d92278ef99dc1c4a7ef09bff4576a06fd219cbae5c900be9acdc2a23882b6fe6"],
  [10800, "47e69eecf45d123c2460402eeff43262e851635eb86e9de38721c7465794a963"],
  [12300, "9ac713b74a30abff01e4b4e245de4c79deeebdff2e2c6c558d134101532ee93b"],
  [13558, "56f25ce32df328fc671a589b11a66946c852e6f1d24f5d4534330b0c637b2fe0"],
];

// The old Silver yard changes only the three checkpoints ashore.
const roadside = new Map([
  [2284, "ff234a94c3895ae392ca9470ae0aa8838532a9a139753dd2a41b53779b59b04e"],
  [2820, "43725c16aa8123580ca123bd82a07dab4cbf2151b3e61f5a6c88bb57a67fc8fd"],
  [4600, "995483674be2ac63666adffb016da5c928c8b47b6270aa7a87c301abd6c1f110"],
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
const records = JSON.parse(native.packWorld(fork));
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
trace(native, true, true);
console.log("12 voyage checkpoints matched with native and bundled rules, continuous and resumed");
