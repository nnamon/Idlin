const assert = require("node:assert/strict");
const fs = require("node:fs");
const { localClock } = require("./clock.cjs");
const { names } = require("./crew.cjs").readCrew();
const { packWorld, unpackWorld, stepTown, valley, issueOrder } = require("./runtime.cjs");
const { OP, runDecision, validateProgram, GAS_PER_DECISION } = require("../packages/sim/src/vm.ts");
const native = require("./tactics.ts");
const browser = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules.tactics",
)();

for (const rules of [native, browser]) {
  for (const source of [
    "?",
    "otherwise -> wander",
    "when hp > 0 -> flee(quarry)",
    "otherwise -> set a = 1; attack(quarry)",
    "(".repeat(21000),
  ]) {
    assert.throws(() => rules.compileHunt(source, "citizen"));
  }
  assert.equal(rules.stay({ deep: false, huntPlan: "constructor" }, 200, 1), false);
  const pair = { deep: false };
  assert.ok(rules.configure(pair, "hunt pair 180"));
  assert.equal(rules.stay(pair, 180, 1), false);
  assert.equal(rules.stay(pair, 181, 1), true);
  assert.equal(rules.stay(pair, 181, 0), false);
  const partner = { deep: false };
  assert.equal(rules.continuing([pair, partner], 200).group.size, 0);
  assert.equal(rules.continuing([partner, pair], 200).group.size, 0);
  assert.ok(rules.configure(partner, "hunt timed 199"));
  assert.equal(rules.continuing([pair, partner], 200).group.size, 2);
  assert.ok(rules.configure(pair, "stay lift_eta > 120 and friends_near(1)>0"));
  assert.equal(rules.stay(pair, 121, 1), true);
  assert.equal(rules.stay(pair, 120, 1), false);
  assert.equal(rules.stay(pair, 121, 0), false);
  assert.ok(rules.configure(pair, "stay 1 / 0"));
  assert.equal(rules.stay(pair, 121, 1), false);
}
const valid = native.compileHunt("otherwise -> attack(quarry)", "citizen");
assert.throws(() => validateProgram({ ...valid, code: [999] }));
const loop = validateProgram({ ...valid, code: [OP.JMP, 0] });
const limit = runDecision(loop, [], () => 0);
assert.equal(limit.fault, "out_of_gas");
assert.equal(limit.gasUsed, GAS_PER_DECISION);
const overflow = validateProgram({ ...valid, code: [OP.PUSH, 1, OP.JMP, 0] });
assert.equal(runDecision(overflow, [], () => 0).fault, "stack_overflow");

const owner = localClock(names);
const hunter = "SirNapsAlot",
  partner = "moss_and_mud";
const original = owner.snapshot();
for (const message of [
  "!hunt pair -1",
  "!hunt timed 601",
  "!hunt pair 2.5",
  "!hunt pair 20 other",
  "!hunt __proto__",
  "!hunt attack(quarry)",
])
  assert.equal(owner.chat(hunter, message), false);
assert.equal(owner.snapshot(), original);
assert.ok(owner.chat(hunter, "!hunt pair 220"));
assert.ok(owner.chat(partner, "!hunt second"));
for (let tick = 1; tick < 799; tick++) owner.step();
const checkpoint = owner.snapshot();
const loaded = () => unpackWorld(checkpoint, names);
const find = (world) => world.crew.find((member) => member.name === hunter);
for (const invalid of [
  { huntMargin: 601 },
  { huntMargin: null },
  { huntPlan: "bad" },
  { huntCondition: "1" },
  { huntPlan: "custom", huntMargin: undefined, huntCondition: "hp" },
  { huntPlan: "first" },
]) {
  const broken = loaded();
  Object.assign(find(broken), invalid);
  assert.throws(() => unpackWorld(packWorld(broken), names), /Invalid hunt plan/);
}
const replay = localClock(names, checkpoint);
const early = localClock(names, checkpoint);
const author = localClock(names, checkpoint);
assert.ok(author.chat(hunter, "!stay lift_eta > 220 and friends_near(1)>0"));
const programmed = author.snapshot();
for (const text of [
  "",
  "hp",
  "unknown",
  "1 -> attack(quarry)",
  "1 # ignore",
  "1\notherwise",
  "1; wander",
  "1".repeat(43),
]) {
  assert.equal(author.chat(hunter, "!stay " + text), false);
  assert.equal(author.snapshot(), programmed);
}
const restored = localClock(names, programmed);
assert.ok(early.chat(hunter, "!hunt pair 221"));
for (let tick = 799; tick < 805; tick++) {
  owner.step();
  replay.step();
  early.step();
  author.step();
  restored.step();
}
assert.equal(author.snapshot(), restored.snapshot());
assert.equal(find(unpackWorld(restored.snapshot(), names)).fighting, true);
assert.equal(owner.snapshot(), replay.snapshot());
const stayed = find(unpackWorld(owner.snapshot(), names));
const left = find(unpackWorld(early.snapshot(), names));
assert.equal(stayed.fighting, true);
assert.equal(left.action, "return:first");
assert.equal(left.direction, -1);
assert.equal(left.load, 1);

// Hold the lift crew back until the first kill on the winter shelf.
for (const order of ["hunt timed 0", "hunt pair 180", "stay lift_eta > 180"]) {
  const ice = valley(names, true);
  while (ice.tick < 2850) stepTown(ice);
  const scouts = ice.crew.filter((member) => member.role === 5);
  assert.equal(scouts.length, 2);
  for (const scout of scouts) {
    scout.grip = true;
    scout.xp = { ...scout.xp, hunting: 0 };
    assert.ok(issueOrder(ice, scout.name, order));
  }
  while (ice.tick < 3400 && !ice.packs[0].fall) {
    if (ice.earlyIce) for (const member of ice.crew) if (member.role < 5) member.hold = 2;
    stepTown(ice);
  }
  assert.equal(ice.packs[0].fall, ice.tick);
  assert.ok(ice.earlyIce);
  assert.equal(ice.open, 0);
  assert.ok(
    scouts.every((member) => member.fighting && member.load === 1),
    order,
  );
}

// The wounded lynx turns on the nearer hunter even when the other one
// would win a tie for the heaviest load.
const winter = valley(names, true);
while (winter.tick < 3000) stepTown(winter);
assert.ok(issueOrder(winter, "Ravenclaw_Rae", "bow"));
while (winter.tick < 3235) stepTown(winter);
const pack = winter.packs[2];
assert.equal(pack.health, 9);
assert.equal(pack.target.name, "OatmilkOtis");
const fighters = winter.crew.filter((m) => m.role === 7 && m.fighting);
assert.equal(fighters.length, 2);
assert.equal(native.target(false, pack.health, fighters, () => 0).name, "Ravenclaw_Rae");
const resumed = unpackWorld(packWorld(winter), names);
assert.equal(resumed.packs[2].target, resumed.crew[pack.target.index]);
while (winter.tick < 3310) {
  stepTown(winter);
  stepTown(resumed);
}
assert.equal(packWorld(winter), packWorld(resumed));
console.log("Hunt programs, time margin, paired retreat, lynx charge and restart passed");
