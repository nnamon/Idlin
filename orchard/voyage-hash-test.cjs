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
  [1880, "c2012820cbc36ae87c949680de1f3adc596a33d1d1ed2bb871058349e9114ed5"],
  [2284, "53d2acb3e6cbeff189da7958888177f45c347338397d89c695b4e17fc7b05ded"],
  [2820, "cad15842f80ebdb7f0f99aab0d62aeccadf0491fcb96a4ce2464be60e04d83f8"],
  [4600, "11cd057616a4af7fc34c22a6b83f6a5e411c84413dcc9dc75831fb2882f1bd8c"],
  [4935, "af8cc4a84c13e47105f1e5a2dce2035453f2f0b57ee283c47d19e134576b480b"],
  [5700, "08e6eb189b930bd03184744612a445676b791b67ffdfa676a3671d2727e7b45e"],
  [7500, "95bf0596bbddd08dbbd774f29a17241659342a270aa010e7f71954136a09cbe7"],
  [9200, "1d7c87a9d703a7e2de338d01f925e5934cf8c08b7504f54d7e83b8afde93a2b5"],
  [10800, "b855fe66e81925df10da1fe163a2c13e9ec8425d2a08dc2c244a782cc2e55fb4"],
  [12300, "d28075153a41966f567ca75a93f35a547902b1b29a13174ddaa1e118ef9e5b55"],
  [13558, "49f0f0133df833eafb794fb27bff6a9b730d6bda75ecbbe9cd596d774bb7c6d5"],
];

// The old Silver yard changes only the three checkpoints ashore.
const roadside = new Map([
  [2284, "a3df4603188a6d34ba5359363be42d75e7ab35c58540a5a51fe034ba474f661f"],
  [2820, "ef7e7dde9e9903bcea4c77a6b4a9ea8b4f71e0b9125ed51144fc2c6b4963cf18"],
  [4600, "57bbd15eed99ac7da14a8e7c6613ecb65e878e21ce8e55072b65da6b75b42cbd"],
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
for (const runtime of [native, bundled]) trace(runtime, true, true);
console.log("12 voyage checkpoints matched with native and bundled rules, continuous and resumed");
