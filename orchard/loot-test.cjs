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
const pendingOffer = owner.snapshot();
const offered = unpackWorld(pendingOffer, names);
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
  [1, 26, 28],
);
// Schema 2 linked each bag and its worn pieces through the world graph.
// Use the graph writer for the old links, including the field aliases.
function linkedSave(world) {
  const owners = world.crew;
  const scouts = world.expedition.crew;
  const records = JSON.parse(
    native.packGraph({ ...world, oldBags: [...owners, ...scouts].map((m) => m.loot) }),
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

const { worldHash } = require("./voyage-hash.cjs");
const native = require("./runtime.cjs");
const old = linkedSave(next);
const bundled = native.createRuntime(browserRules);
function publicCopy(runtime, town) {
  const bytes = runtime.packWorld(town, true);
  const view = runtime.unpackWorld(bytes, names, [], true);
  assert.equal(runtime.packWorld(view, true), bytes);
  return view;
}
for (const runtime of [native, bundled]) {
  assert.equal(
    get(publicCopy(runtime, runtime.unpackWorld(pendingOffer, names)), pete).loot[0].offer,
    recipient,
  );
  for (const source of [old, saved]) {
    const migrated = runtime.unpackWorld(source, names);
    assert.equal(worldHash(migrated), worldHash(next));
    assert.equal(runtime.packWorld(migrated), saved);
    assert.equal(migrated.expedition.crew[0].loot[0], migrated.crew[0].loot[0]);
  }
  // Old owners counted all awards. Only the hunt sequence is private.
  const beforeKits = runtime.packWorld(town);
  const prior = runtime.unpackWorld(beforeKits, names);
  const roll = prior.nextRoll;
  assert(roll > 1);
  delete prior.nextRoll;
  for (const write of [runtime.packWorld, runtime.packGraph]) {
    assert.equal(runtime.packWorld(runtime.unpackWorld(write(prior), names)), beforeKits);
    const frame = write(runtime.unpackWorld(saved, names), true);
    assert(!frame.includes("nextRoll"));
    assert.equal(runtime.unpackWorld(frame, names, [], true).nextRoll, undefined);
  }
  for (const bad of [null, "2", 0, -1, roll - 1, roll + 1, 1.5, 2 ** 53]) {
    const checkpoint = JSON.parse(beforeKits);
    checkpoint.town.nextRoll = bad;
    assert.throws(
      () => runtime.unpackWorld(JSON.stringify(checkpoint), names),
      /Invalid hunt sequence/,
    );
  }
  // Even matching counters must account for the rolled gear still owned.
  const forgedRoll = JSON.parse(beforeKits);
  forgedRoll.town.tailored = (forgedRoll.town.tailored ?? 0) + roll - 1;
  forgedRoll.town.nextRoll = 1;
  assert.throws(
    () => runtime.unpackWorld(JSON.stringify(forgedRoll), names),
    /Invalid hunt sequence/,
  );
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
  const root = records;
  assert.equal(root.$schema, 4);
  const first = root.equipment[0];
  assert.equal(first.owner, recipient);
  assert.deepEqual(first.field.worn, [1, 26, 28]);
  assert.equal(first.bag[0].item.base, next.crew[0].loot[0].item.base);
  assert(root.equipment.some((m) => m.glass.feet === "ice-cleats"));
  assert(root.equipment.some((m) => m.glass.edge > 0));
  for (const member of root.town.crew)
    for (const key of ["loot", "grip", "inlay", "harness"]) assert(!Object.hasOwn(member, key));
  for (const damage of [
    (entry, root) => delete root.equipment,
    (entry, root) => root.equipment.pop(),
    (entry, root) => (entry.owner = root.equipment[1].owner),
    (entry) => (entry.field.worn = [3]),
    (entry) => (entry.field.worn = [1, 1]),
    (entry) => (entry.field.worn = [99999]),
    (entry) => (entry.glass.edge = 4),
    (entry) => (entry.glass = { edge: 0, feet: null, back: "pack-harness" }),
    (entry) => (entry.glass = { edge: 2, feet: "ice-cleats", back: "pack-harness" }),
    (entry) => (entry.glass.feet = "pack-harness"),
    (entry) => (entry.glass.back = "ice-cleats"),
    (entry) => (entry.field.glass.edge = entry.glass.edge ? 0 : 1),
    (entry, root) => (root.town.crew[0].grip = true),
  ]) {
    const copy = structuredClone(records);
    damage(copy.equipment[0], copy, copy);
    assert.throws(
      () => runtime.unpackWorld(JSON.stringify(copy), names),
      /equipment|worn item|expedition|Unknown citizen field|glass projection/,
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
  for (const runtime of [native, bundled]) {
    const publicScout = publicCopy(runtime, runtime.unpackWorld(packWorld(run), names)).expedition
      .crew[0];
    assert.equal(publicScout.state, scout.state);
    assert.deepEqual(publicScout.lostKit, scout.lostKit);
  }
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
assert.equal(full.nextRoll, loot.capacity + 1);
for (const rules of [loot, browser]) {
  // Award numbers can differ without changing which affixes a hunter rolls.
  const hunter = { identity: 71 };
  const other = { identity: 71 };
  const ledger = { journeys: 3, nextLoot: 101, nextRoll: 8 };
  rules.drop(ledger, hunter);
  rules.drop({ journeys: 3, nextLoot: 8, nextRoll: 8 }, other);
  assert.deepEqual(hunter.loot[0].item, other.loot[0].item);
  assert.equal(hunter.loot[0].id, 101);
  assert.equal(ledger.nextRoll, 9);
  rules.lose(hunter, "carried");
  assert.equal(ledger.nextRoll, 9);

  const giver = { name: "A", identity: 1 };
  const receiver = { name: "B", identity: 2 };
  const voyage = { phase: "travel", journeys: 0, crew: [giver, receiver] };
  rules.drop(voyage, giver);
  rules.bank(giver);
  for (const [from, to] of [
    [giver, receiver],
    [receiver, giver],
  ]) {
    assert(rules.order(voyage, from, "give 1 " + to.name));
    assert(rules.order(voyage, to, "accept 1"));
    assert.equal(voyage.nextRoll, 2);
    assert.equal(to.loot[0].id, 1);
  }
  assert(rules.order(voyage, giver, "discard 1"));
  assert.equal(voyage.nextRoll, 2);
  rules.drop(voyage, receiver);
  assert.equal(receiver.loot[0].id, 2);
  assert.equal(voyage.nextRoll, 3);
}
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
  until(1605);
  assert.equal(run.nextLoot, 4);
  reload();
  until(1606);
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
  for (const bad of [
    null,
    [],
    {},
    { "#6 Heavy short blade": 2 },
    { "#400 Missing": 1 },
    { "#4 short blade": 1 },
    { "#6 First": 1, "#6 Second": 1 },
  ]) {
    const copy = runtime.unpackWorld(runtime.packWorld(run), large);
    get(copy, "moss_and_mud").rescue.lostGear = bad;
    assert.throws(() => runtime.unpackWorld(runtime.packGraph(copy), large), /flood receipt/);
  }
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
    assert.equal(health - scout.site.hp, style === "sword" ? 4 : 3);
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
      ? ["short_blade", "short_bow", "carbine", "thorn_switch"]
      : level === 20
        ? ["long_blade", "long_bow", "musket", "briar_staff"]
        : ["great_blade", "war_bow", "long_musket", "elder_staff"];
  const expected = new Set(bases.flatMap((base) => [base + " magic", base + " rare"]));
  if (level >= 10) expected.add(bases[0] + " unique");
  assert.deepEqual(rolled, expected);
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
  assert.deepEqual(readItem(piece.item, true), piece.item);
  if (["Briar", "Musket"].includes(loot.weaponStyle(piece)))
    assert.equal(readItem(piece.item), null);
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
assert.deepEqual(found, new Set(["magic", "rare", "unique", "coat", "attack", "defence"]));
console.log("Seeded loot, swaps, transfer, flood, death, stranding and 100 bundle rolls passed");

// Start from the same travel save so every tier faces the same Opal guard.
// Roll at a chosen level and sequence number, then use real transfer and loss rules.
function tierLoss(runtime, rules, style, level) {
  let run = runtime.unpackWorld(travel, names);
  const [giver, wearer] = run.crew;
  const id = run.nextLoot;
  let piece;
  for (let i = 1; i <= 256; i++) {
    const sample = { identity: Math.imul(i, 0x85ebca6b) >>> 0, basinStyle: style };
    rules.drop({ nextLoot: id, nextRoll: run.nextRoll, journeys: level - 1 }, sample);
    if (rules.weaponStyle(sample.loot[0]) === style) {
      piece = sample.loot[0];
      break;
    }
  }
  assert.equal(piece.item.level, level);
  run.nextLoot++;
  run.nextRoll = (run.nextRoll ?? 1) + 1;
  giver.loot ??= [];
  giver.loot.push(piece);
  rules.bank(giver);
  const reload = () => {
    const save = runtime.packWorld(run);
    run = runtime.unpackWorld(save, names);
    assert.equal(runtime.packWorld(run), save);
  };
  const order = (m, text) => assert.ok(runtime.issueOrder(run, m.name, text), text);
  order(giver, "give " + id + " " + wearer.name);
  reload();
  order(wearer, "accept " + id);

  order(wearer, "wear " + id);
  reload();
  assert.deepEqual(rules.weapon(get(run, wearer.name)).item, piece.item);
  while (!run.expedition && run.tick < 18000) runtime.stepVoyage(run);
  reload();
  const field = run.expedition;
  const scout = get(field, wearer.name);
  assert.equal(rules.weapon(scout).id, id);
  for (const ally of field.crew) runtime.basinOrder(ally, null);
  while (
    field.tick <
    runtime.basinDeadline - Math.ceil(scout.deckPath.length / runtime.deckPace) - 20
  )
    runtime.stepVoyage(run);
  for (const cmd of [style.toLowerCase(), "gather Opal", "push"])
    assert.ok(runtime.fieldCommand(field, scout.name, cmd));
  while (field.tick < runtime.basinDeadline && !scout.lostKit) runtime.stepVoyage(run);
  assert.equal(scout.state, "stranded");
  assert.ok(Object.keys(scout.lostKit).some((label) => label.startsWith("#" + id + " ")));
  reload();
  while (run.expedition) runtime.stepVoyage(run);
  assert.ok(!get(run, scout.name).loot.some((p) => p.id === id));
  return runtime.packWorld(run);
}
const travel = packWorld(town);
for (const style of ["Sword", "Bow", "Musket", "Briar"]) {
  for (const level of [1, 20, 45]) {
    assert.equal(tierLoss(native, loot, style, level), tierLoss(bundled, browser, style, level));
  }
}

// One kill per journey with a free bag slot. Keep the global drop sequence
// moving even if the citizen chooses to discard the previous piece.
function availability(style) {
  let matches = 0,
    early = 0;
  const count = process.env.IDLIN_LONG ? 4096 : 256;
  for (let i = 1; i <= count; i++) {
    const hunter = { identity: Math.imul(i, 0x85ebca6b) >>> 0, basinStyle: style };
    const sample = { journeys: 0 };
    for (; sample.journeys < 20; sample.journeys++) {
      hunter.loot = [];
      loot.drop(sample, hunter);
      if (loot.weaponStyle(hunter.loot[0]) === style) {
        matches++;
        if (!sample.journeys) early++;
        break;
      }
    }
  }
  console.log(style, "matching on first drop", early, "within 20", matches, "of", count);
  assert.ok(matches > count * 0.9 && early > count * 0.15);
}
function example(style, level) {
  for (let i = 1; i <= 400; i++) {
    const hunter = { identity: Math.imul(i, 0x85ebca6b) >>> 0 };
    loot.drop({ journeys: level - 1 }, hunter);
    const p = hunter.loot[0];
    if (loot.weaponStyle(p) === style) {
      p.state = "worn";
      return p;
    }
  }
  throw Error("No matching drop");
}
// Isolate a hunter after walking the normal approach. Hold route and age
// constant while changing the tool. The ordinary pack pays XP for HP removed.
function huntTrial(style, age, level) {
  const world = native.valley(names, true);
  const m = get(world, pete);
  assert.ok(native.issueOrder(world, pete, style.toLowerCase()));
  if (level) m.loot = [example(style, level)];
  const pack = native.newPacks(0, age - 1)[0];
  world.packs[0] = pack;
  const health = pack.health;
  let hits = 0,
    first;
  while (world.tick < 1400 && !pack.rank) {
    if (m.fighting) {
      world.tick++;
      native.hunt({ ...world, crew: [m] }, pack, 0);
    } else native.stepTown(world);
    if (m.contact === world.tick) {
      first ??= world.tick;
      hits++;
    }
  }
  assert.equal(pack.rank, 1);
  assert.equal(m.load, 1);
  assert.equal(m.xp.hunting, health * 4);
  assert.ok(hits >= 2);
  return [hits, first, world.tick];
}
const firstField = native.valley(names, true);
firstField.voyage = true;
while (!firstField.expedition && firstField.tick < 3000) native.stepVoyage(firstField);
function silverTrial(style, age, level) {
  const field = resume(firstField).expedition;
  const m = field.crew[0],
    site = field.sites.find((s) => s.name === "Silver");
  site.hp += 2 * loot.huntTier(age - 1);
  for (const ally of field.crew) native.basinOrder(ally, null);
  native.basinOrder(m, site);
  m.style = style;
  if (level) m.loot = [example(style, level)];
  let hits = 0,
    first;
  while (field.tick < 1200 && site.hp) {
    const hp = site.hp;
    native.stepBasin(field);
    if (hp !== site.hp) {
      first ??= field.tick;
      hits++;
    }
  }
  assert.ok(site.hits >= 1);
  if (level === age) assert.equal(site.hp, 0);
  return [hits, first, field.tick, site.hits];
}
for (const style of ["Sword", "Bow", "Musket", "Briar"]) {
  availability(style);
  for (const level of [1, 20, 45]) {
    const prior = level === 45 ? 20 : level === 20 ? 1 : 0;
    const trials = [huntTrial, silverTrial].map((trial) => [
      trial(style, level, prior),
      trial(style, level, level),
    ]);
    for (const [previous, current] of trials) assert.equal(previous[1], current[1]);
    assert.ok(
      trials.some(([previous, current]) => previous[2] > current[2]),
      style + " " + level + " should shorten a fight",
    );
    console.log(style, level, JSON.stringify(trials));
  }
}

for (const runtime of [native, bundled]) {
  for (const shot of [
    { style: "Musket", span: 3 },
    { style: "Bow", span: 1 },
    { style: "Briar", hold: 999 },
    { style: "Musket", hold: 10 },
  ]) {
    const trial = runtime.unpackWorld(travel, names);
    Object.assign(shot, { left: 0, base: 0, arrival: 1, index: 0 });
    trial.packs[0].shots = [shot];
    assert.throws(
      () => runtime.unpackWorld(runtime.packWorld(trial), names),
      /Invalid hunt projectile/,
    );
    const trip = runtime.unpackWorld(saved, names);
    trip.expedition.shots.push({ ...shot, site: trip.expedition.sites[0] });
    assert.throws(() => runtime.unpackWorld(runtime.packWorld(trip), names), /expedition/i);
  }
}
