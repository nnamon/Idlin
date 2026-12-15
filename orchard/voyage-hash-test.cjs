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
  [750, "4139e5584ab4008cac3ab59ba5cdbf8e7e0aeb31a85fa59560e39795846fa5aa"],
  [1880, "5a4bf7b0f5c7d56e483989c8afdfa6f70417a54ac9587866a0bf4132d8333acd"],
  [2284, "6d028e7bcf77bcd0f722f11e265352036fa12e43c0301c2310a89e9252ee834f"],
  [2820, "b59573975285ef86d29d2fdc886e34bc6de073179462940cd0408e40035907ec"],
  [4600, "65b9193bec29929d304335b666d9286dfcbe636da2ece9cfbd40a21585baf647"],
  [4935, "a87551766de06c7bf9fb7bf7a12fc1c59d7e078fcb0344496ad5e32e5b588962"],
  [5700, "ce158a5149e94edc9a6e05d7bf9011b95d23008c91b92e99c8a76b08d76a8d19"],
  [7500, "883d6135052c5ffe32a419c381db5079554465750e511f2a4a0dab53196f3b97"],
  [9200, "6fd8eb051e37f34e24af0a9d7eb9257d310ed4e31a938ec3452224a03cd71104"],
  [10800, "e7bf96697162dc92fab057253a416f07ee6396ca75f74c89db64ea9f80e8f44f"],
  [12300, "7c96ece1ed24614d6a634bc1611695928298e114e9fc006fcaefba0dca9e40c4"],
  [13558, "df84707f7be46c03a63f98bb35dab4a9001a119941f7e0aa412537ec2fa48350"],
];

function trace(runtime, resume) {
  let town = runtime.valley(names, true);
  town.voyage = true;
  const advance = (tick) => {
    while (town.tick < tick) runtime.stepVoyage(town);
  };
  advance(1);
  const citizen = town.crew[0].name;
  assert.ok(runtime.issueOrder(town, citizen, "bow"));
  for (const [tick, expected] of checkpoints) {
    advance(tick);
    if (tick === 2284) {
      const field = town.expedition;
      assert.equal(field.tick, 0);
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
      expected,
      [runtime === native ? "native" : "bundle", resume ? "resumed" : "continuous", tick].join(" "),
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
console.log("12 voyage checkpoints matched with native and bundled rules, continuous and resumed");
