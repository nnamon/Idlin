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
// A pack leader at Iron Quay rewards two different styles on the same tick.
const large = names.concat(["A", "B", "C", "D", "E"]);
for (const runtime of [native, bundled]) {
  let run = runtime.valley(large, true);
  run.voyage = true;
  const until = (tick) => {
    while (run.tick < tick) runtime.stepVoyage(run);
  };
  const reload = () => {
    const save = runtime.packWorld(run);
    run = runtime.unpackWorld(save, large);
    assert.equal(runtime.packWorld(run), save);
  };
  const blade = () => get(run, "joshyboy88");
  const bow = () => get(run, pete);
  until(1589);
  assert.equal(run.nextLoot, 4);
  reload();
  until(1590);
  assert.equal(blade().loot.at(-1).item.base, "short_blade");
  assert.equal(blade().loot.at(-1).item.rarity, "rare");
  assert.equal(bow().loot.at(-1).item.base, "short_bow");
  assert.equal(bow().loot.at(-1).state, "carried");
  reload();
  until(1736);
  assert.equal(get(run, "moss_and_mud").loot.at(-1).item.base, "short_blade");
  until(1826);
  reload();
  assert.deepEqual(get(run, "moss_and_mud").rescue.lostGear, { "#6 Heavy short blade": 1 });
  until(2050);
  assert.equal(get(run, "moss_and_mud").loot.length, 0);
  assert.equal(blade().loot.at(-1).state, "stored");
  until(5000);
  const order = (m, text) => assert.ok(runtime.issueOrder(run, m.name, text), text);
  order(blade(), "wear 4");
  const trip = runtime.unpackWorld(runtime.packWorld(run), large);
  while (!trip.expedition && trip.tick < 18000) runtime.stepVoyage(trip);
  assert.ok(trip.expedition);
  for (const style of ["sword", "bow"]) {
    const attempt = runtime.unpackWorld(runtime.packWorld(trip), large);
    const field = attempt.expedition;
    const scout = get(field, blade().name);
    for (const ally of field.crew) runtime.basinOrder(ally, null);
    for (const request of [style, "gather Opal", "push"])
      assert.ok(runtime.fieldCommand(field, scout.name, request));
    const health = scout.site.hp;
    while (scout.site.hp === health && field.tick < 700) runtime.stepVoyage(attempt);
    assert.equal(health - scout.site.hp, style === "sword" ? 5 : 3);
    if (style === "bow") {
      while (!scout.lostKit && field.tick < 800) runtime.stepVoyage(attempt);
      assert.equal(scout.state, "fallen");
      assert.equal(scout.lostKit["#4 short blade"], 1);
      const restored = runtime.unpackWorld(runtime.packWorld(attempt), large);
      while (restored.expedition) runtime.stepVoyage(restored);
      assert.equal(loot.weapon(get(restored, scout.name)), undefined);
      assert.ok(get(restored, scout.name).loot.some((p) => p.id === 1));
    }
  }
  order(bow(), "give 5 joshyboy88");
  order(blade(), "accept 5");
  reload();
  const preview = loot.compareWeapon(
    blade(),
    blade().loot.find((p) => p.id === 5),
    3,
  );
  assert.equal(preview.current, 4);
  assert.equal(preview.matches, false);
  assert.ok(preview.before > preview.after);
  order(blade(), "wear 5");
  assert.equal(loot.activeWeapon(blade()), undefined);
  assert.equal(loot.strike(blade(), 0, 3), 3);
  order(blade(), "store 5");
  assert.equal(loot.weapon(blade()), undefined);
  order(blade(), "wear 5");
  while (run.phase !== "landing" && run.tick < 6000) runtime.stepVoyage(run);
  order(blade(), "bow");
  reload();
  assert.equal(loot.activeWeapon(blade()).id, 5);
  assert.equal(blade().loot.find((p) => p.id === 4).state, "stored");
}
// Exercise each unlocked base and rarity through the owner and bundled readers.
for (const level of [1, 20, 45]) {
  const rolled = new Set();
  for (let seed = 1; seed <= 300; seed++) {
    const sample = {
      phase: "landing",
      crew: [{ identity: Math.imul(seed, 0x85ebca6b) >>> 0, name: "Pip" }],
      journeys: level - 1,
    };
    const copy = structuredClone(sample);
    loot.drop(sample, sample.crew[0]);
    browser.drop(copy, copy.crew[0]);
    const member = sample.crew[0],
      piece = member.loot[0];
    assert.deepEqual(copy, sample);
    const style = loot.weaponStyle(piece);
    if (!style) continue;
    loot.validate(sample);
    browser.validate(copy);
    rolled.add(piece.item.base + " " + piece.item.rarity);
    piece.state = "worn";
    for (const active of ["Sword", "Bow", "Briar", "Musket"]) {
      member.style = active;
      const preview = loot.compareWeapon(member, piece, 3);
      assert.equal(preview.matches, active === style);
      assert.deepEqual(browser.compareWeapon(member, piece, 3), preview);
      for (let tick = 0; tick < 10; tick++) {
        const amount = loot.strike(member, tick, 3);
        assert.equal(amount, browser.strike(member, tick, 3));
        if (active !== style) assert.equal(amount, 3);
        else assert.ok(amount >= preview.before);
      }
    }
  }
  const bases =
    level === 1
      ? ["short_blade", "short_bow"]
      : level === 20
        ? ["long_blade", "long_bow"]
        : ["great_blade", "war_bow"];
  assert.deepEqual(rolled, new Set(bases.flatMap((base) => [base + " magic", base + " rare"])));
}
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
  if (loot.weaponStyle(piece)) citizen.basinStyle = loot.weaponStyle(piece);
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
