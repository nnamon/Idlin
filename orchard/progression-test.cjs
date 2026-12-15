const assert = require("node:assert/strict");
const fs = require("node:fs");
const { MAX_XP, XP_TABLE } = require("../packages/sim/src/skills.ts");
const rules = require("./progression.ts");
const browser = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules.progression",
)();
const { valley, stepTown, packWorld, unpackWorld } = require("./runtime.cjs");
const { names } = require("./crew.cjs").readCrew();

for (let level = 1; level <= 99; level++) {
  const sample = { skill: 12, xp: { hunting: XP_TABLE[level] } };
  assert.deepEqual(browser.ledger(sample), rules.ledger(sample));
  assert.equal(rules.ledger(sample)[0][0], "Hunting " + level);
  assert.equal(browser.damage(sample), 3 + Math.floor(level / 10));
}
for (const api of [rules, browser]) {
  const citizen = { skill: 1 };
  api.award(citizen, "engineering", XP_TABLE[10]);
  api.validate(citizen);
  assert.equal(api.mastery(citizen, "engineering"), 1);
  citizen.xp.engineering = -1;
  assert.throws(() => api.validate(citizen), /Invalid experience/);
}
const old = valley(names, true);
stepTown(old);
for (const citizen of old.crew) delete citizen.xp;
old.crew[0].skill = 8;
const bytes = packWorld(old);
const restored = unpackWorld(bytes, names);
assert.equal(packWorld(restored), bytes);
const worker = restored.crew[0];
rules.award(worker, "engineering", 82);
assert.equal(rules.ledger(worker)[1][0], "Engineering 1");
rules.award(worker, "engineering", 1);
assert.equal(rules.ledger(worker)[1][0], "Engineering 2");
assert.equal(rules.damage(worker), 2);
rules.award(worker, "engineering", MAX_XP);
assert.equal(worker.xp.engineering, MAX_XP);
restored.crew[1].xp = worker.xp;
assert.throws(() => unpackWorld(packWorld(restored), names), /Shared experience/);
delete restored.crew[1].xp;
for (const xp of [
  null,
  [],
  { hunting: -1 },
  { hauling: 1.5 },
  { engineering: MAX_XP + 1 },
  { smith: 1 },
]) {
  worker.xp = xp;
  assert.throws(() => unpackWorld(packWorld(restored), names), /Invalid experience/);
}

// Same first lift and quay delivery, either side of the first trade bonus.
function trip(xp) {
  const town = valley(names, true);
  for (const worker of town.crew) worker.xp = { engineering: xp, hauling: xp };
  let duration;
  for (let tick = 0; tick < 1600; tick++) {
    stepTown(town);
    if (town.raises && !duration) duration = town.duration;
    const carrier = town.crew.find((m) => m.action === "Unloading" && m.hold && m.delivered);
    if (duration && carrier) return [duration, carrier.hold];
  }
  throw Error("Expected a lift and a delivery");
}
const [duration, delay] = trip(0);
assert.deepEqual(trip(XP_TABLE[10]), [duration + 10, delay - 1]);
console.log("Shared skill curve, legacy saves, lift duration and unloading passed");
