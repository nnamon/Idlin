const assert = require("node:assert/strict");
const fs = require("node:fs");
const { names } = require("./crew.cjs").readCrew();
const { localClock } = require("./clock.cjs");
const {
  valley,
  stepVoyage,
  packWorld,
  unpackWorld,
  fieldCommand,
  basinOrder,
  basinDeadline,
  deckPace,
} = require("./runtime.cjs");
const loot = require("./loot.ts");
const browser = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules.loot",
)();
const { readItem, gearModifiers } = require("../packages/sim/src/items.ts");
const pete = "pixel_pete",
  recipient = "LuckyLuka_";
const get = (town, name) => town.crew.find((m) => m.name === name);
const advance = (town, tick) => {
  while (town.tick < tick) stepVoyage(town);
};
const resume = (town) => unpackWorld(packWorld(town), names);
const town = valley(names, true);
town.voyage = true;
advance(town, 974);
assert.equal(get(town, pete).loot, undefined);
const replay = resume(town);
advance(town, 996);
advance(replay, 996);
assert.equal(packWorld(town), packWorld(replay));
const first = get(town, pete).loot[0];
assert.equal(first.state, "carried");
assert.equal(get(town, "moss_and_mud").loot[0].state, "carried");
advance(town, 1100);
assert.equal(get(town, "moss_and_mud").loot.length, 0);
assert.equal(first.state, "carried");
advance(town, 5000);
assert.equal(first.state, "stored");
assert.equal(first.id, 1);
const owner = localClock(names, packWorld(town), null, undefined, true);
assert.equal(owner.chat(recipient, "!wear 1"), false);
assert.ok(owner.chat(pete, "!wear 1"));
assert.equal(owner.chat(pete, "!give 1 " + recipient), false);
assert.ok(owner.chat(pete, "!wear 3"));
assert.ok(owner.chat(pete, "!give 1 " + recipient));
const offered = unpackWorld(owner.snapshot(), names);
assert.equal(get(offered, pete).loot[0].offer, recipient);
assert.equal(owner.chat(pete, "!accept 1"), false);
while (offered.phase === "travel" && offered.tick < 7000) stepVoyage(offered);
assert.equal(get(resume(offered), pete).loot[0].offer, undefined);
assert.ok(owner.chat(recipient, "!accept 1"));
assert.equal(owner.chat(recipient, "!accept 1"), false);
assert.equal(owner.chat(pete, "!wear 1"), false);
assert.ok(owner.chat(pete, "!store 3"));
assert.ok(owner.chat(pete, "!give 3 " + recipient));
assert.ok(owner.chat(recipient, "!accept 3"));
assert.ok(owner.chat(recipient, "!wear 1"));
assert.equal(owner.chat(recipient, "!discard 1"), false);
const loaded = () => unpackWorld(owner.snapshot(), names);
const gear = (world) => get(world, recipient).loot;
assert.deepEqual(gear(loaded())[0].item, first.item);
for (const corrupt of [
  (pieces) => {
    assert.ok(Object.isFrozen(pieces[0].item));
    pieces[0].item = structuredClone(pieces[0].item);
    pieces[0].item.lines[0].value = 99999;
  },
  (pieces) => {
    pieces[1].id = pieces[0].id;
  },
  (pieces) => {
    pieces[1].state = "worn";
  },
  (pieces) => {
    pieces[0].state = "carried";
  },
]) {
  const invalid = loaded();
  corrupt(gear(invalid));
  assert.throws(() => resume(invalid), /Invalid hunt reward|Duplicate equipment/);
}
const next = loaded();
while (!next.expedition && next.tick < 15500) stepVoyage(next);
assert.ok(next.expedition);
assert.deepEqual(
  next.expedition.crew[0].loot.map((p) => p.id),
  [1],
);
const forged = resume(next);
forged.expedition.crew[0].casualties = 1;
assert.throws(() => resume(forged), /Incompatible expedition/);
for (const missed of [false, true]) {
  const run = resume(next);
  const field = run.expedition,
    scout = field.crew[0];
  for (const member of field.crew) basinOrder(member, null);
  if (missed)
    while (field.tick < basinDeadline - Math.ceil(scout.deckPath.length / deckPace) - 20)
      stepVoyage(run);
  for (const order of ["bow", "gather Opal", "push"])
    assert.ok(fieldCommand(field, scout.name, order));
  while (field.tick < basinDeadline && !scout.lostKit) stepVoyage(run);
  assert.equal(scout.state, missed ? "stranded" : "fallen");
  assert.ok(Object.keys(scout.lostKit).some((key) => key.startsWith("#1 ")));
  const restored = resume(run);
  while (restored.expedition) stepVoyage(restored);
  const remaining = gear(resume(restored));
  assert.ok(!remaining.some((p) => p.id === 1));
  assert.equal(remaining.find((p) => p.id === 3).state, "stored");
}

const bag = { identity: 1, name: "Pip" };
const full = { phase: "landing", crew: [bag], journeys: 0 };
for (let i = 0; i <= loot.capacity; i++) loot.drop(full, bag);
assert.equal(bag.loot.length, loot.capacity);
assert.equal(full.nextLoot, loot.capacity + 1);
loot.bank(bag);
full.phase = "travel";
assert.ok(loot.order(full, bag, "discard 1"));
assert.equal(loot.order(full, bag, "discard 1"), false);
loot.validate(full);
const found = new Set();
for (let i = 1; i <= 100; i++) {
  const sample = { phase: "landing", crew: [{ identity: i, name: "Pip" }], journeys: i };
  const copy = structuredClone(sample);
  const citizen = sample.crew[0];
  loot.drop(sample, citizen);
  browser.drop(copy, copy.crew[0]);
  assert.deepEqual(sample, copy);
  loot.validate(sample);
  assert.throws(() => loot.validate({ ...sample, phase: "unloading" }), /Invalid hunt reward/);
  const piece = citizen.loot[0];
  assert.doesNotMatch(loot.describe(piece).lines.join(" "), /unique/);
  assert.deepEqual(readItem(piece.item), piece.item);
  assert.equal(loot.order(sample, citizen, "wear 1"), false);
  loot.bank(citizen);
  sample.phase = "travel";
  assert.ok(loot.order(sample, citizen, "wear 1"));
  found.add(piece.item.rarity);
  if (piece.item.base === "padded_coat") {
    assert.ok(loot.stagger(citizen, 9, "cold") < 9);
    found.add("coat");
  } else if (piece.item.lines.some((line) => ["cold", "fire", "lightning"].includes(line.line))) {
    assert.ok(loot.strike(citizen, 5, 3) > 3);
    found.add("attack");
  } else if (!gearModifiers([piece.item]).length) {
    for (let tick = 0; tick < 200; tick++) assert.equal(loot.strike(citizen, tick, 3), 3);
    found.add("defence");
  }
}
assert.deepEqual(found, new Set(["magic", "rare", "coat", "attack", "defence"]));
console.log("Seeded loot, swaps, transfer, flood, death, stranding and 100 bundle rolls passed");
