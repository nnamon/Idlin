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
const browserRules = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();
const browser = browserRules.loot;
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
// Schema 2 linked each bag and its worn pieces through the world graph.
// Use the graph writer for the old links, including the field aliases.
function linkedSave(world) {
  const owners = world.crew;
  const scouts = world.expedition.crew;
  const records = JSON.parse(
    packWorld({ ...world, oldBags: [...owners, ...scouts].map((m) => m.loot) }),
  );
  const root = records[0];
  root.$schema = 2;
  delete root.$equipment;
  const bags = records[root.oldBags[0]];
  delete root.oldBags;
  const refs = [...records[root.crew[0]], ...records[records[root.expedition[0]].crew[0]]];
  for (const [i, m] of [...owners, ...scouts].entries()) {
    const record = records[refs[i][0]];
    for (const key of ["inlay", "grip", "harness"])
      if (Object.hasOwn(m, key)) record[key] = m[key] ?? [];
    if (m.loot) record.loot = bags[i];
  }
  return JSON.stringify(records);
}
const saved = packWorld(next);
const old = linkedSave(next);
const { worldHash } = require("./voyage-hash.cjs");
const native = require("./runtime.cjs");
const bundled = native.createRuntime(browserRules);
for (const runtime of [native, bundled]) {
  for (const source of [old, saved]) {
    const migrated = runtime.unpackWorld(source, names);
    assert.equal(worldHash(migrated), worldHash(next));
    assert.equal(runtime.packWorld(migrated), saved);
    assert.equal(migrated.expedition.crew[0].loot[0], migrated.crew[0].loot[0]);
  }
  // Reject damaged linked gear before it can be rewritten as a broken plain record.
  for (const damage of [
    (m) => delete m.inlay,
    (m) => (m.inlay = -1),
    (m) => (m.grip = 1),
    (m) => Object.assign(m, { grip: false, harness: true }),
  ]) {
    const linked = JSON.parse(old);
    damage(linked[linked[linked[0].crew[0]][0][0]]);
    assert.throws(
      () => runtime.unpackWorld(JSON.stringify(linked), names),
      /Invalid glass equipment/,
    );
  }
  const records = JSON.parse(saved);
  const [root] = records;
  assert.equal(root.$schema, 3);
  const first = root.$equipment[0];
  assert.equal(first.owner, recipient);
  assert.deepEqual(first.field.worn, [1]);
  assert.equal(first.bag[0].item.base, next.crew[0].loot[0].item.base);
  assert(root.$equipment.some((m) => m.glass.feet === "ice-cleats"));
  assert(root.$equipment.some((m) => m.glass.edge > 0));
  for (const [id] of records[root.crew[0]])
    for (const key of ["loot", "grip", "inlay", "harness"])
      assert(!Object.hasOwn(records[id], key));
  for (const damage of [
    (entry, root) => delete root.$equipment,
    (entry, root) => root.$equipment.pop(),
    (entry, root) => (entry.owner = root.$equipment[1].owner),
    (entry) => (entry.field.worn = [3]),
    (entry) => (entry.field.worn = [1, 1]),
    (entry) => (entry.field.worn = [99999]),
    (entry) => (entry.glass.edge = 4),
    (entry) => (entry.glass = { edge: 0, feet: null, back: "pack-harness" }),
    (entry) => (entry.glass = { edge: 2, feet: "ice-cleats", back: "pack-harness" }),
    (entry) => (entry.glass.feet = "pack-harness"),
    (entry) => (entry.glass.back = "ice-cleats"),
    (entry) => (entry.field.glass.edge = entry.glass.edge ? 0 : 1),
    (entry, root, data) => (data[data[root.crew[0]][0][0]].grip = true),
  ]) {
    const copy = structuredClone(records);
    damage(copy[0].$equipment[0], copy[0], copy);
    assert.throws(
      () => runtime.unpackWorld(JSON.stringify(copy), names),
      /equipment|worn item|expedition/,
    );
  }
}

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
