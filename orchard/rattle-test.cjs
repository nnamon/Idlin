const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createRuntime } = require("./runtime.cjs");
const names = Array.from({ length: 28 }, (_, i) => "Demo" + (i + 1));
function check(rules) {
  const r = createRuntime(rules),
    loot = rules.loot;
  // First-roll rarity draws 99, 100, 199, 200.
  for (const [identity, unique] of [
    [2705, "blot"],
    [32708, "rattle"],
    [22800, "rattle"],
    [6614, ""],
  ]) {
    for (const bonus of [true, false]) {
      const m = { identity },
        sample = { journeys: 9 };
      loot.drop(sample, m, bonus);
      assert.equal(m.loot[0].item.unique, unique);
      const item = loot.inventory(m, false, "!item 1").help;
      if (unique === "rattle") assert.match(item, /Draw the next trail charge.*second roll/);
      if (unique === "blot") assert.match(item, /Sword.*halve/);
      assert.equal(sample.nextRoll, 2);
      assert.equal(sample.nextLoot, 2);
    }
  }
  let t = r.valley(names, true);
  t.voyage = true;
  const advance = (n) => {
    while (t.tick < n) r.stepVoyage(t);
  };
  const member = (name) => t.crew.find((m) => m.name === name);
  const piece = (name, id) => member(name).loot.find((p) => p.id === id);
  const pack = () => t.packs[2];
  const reload = () => {
    for (const frame of [true, false]) {
      const record = r.packWorld(t, frame);
      const next = r.unpackWorld(record, names, [], frame);
      assert.equal(r.packWorld(next, frame), record);
      if (!frame) t = next;
    }
  };
  // Put Demo7 on the northern hunt for roll 63.
  advance(19000);
  assert(r.programs.edit(member("Demo17"), "else job first"));
  assert(r.programs.edit(member("Demo17"), "else hunt stay"));
  assert(r.programs.edit(member("Demo7"), "else job first"));
  assert(r.programs.edit(member("Demo7"), "else hunt stay"));
  while ((t.nextLoot ?? 1) <= 123 && t.tick < 20700) r.stepVoyage(t);
  const dropTick = t.tick;
  assert.equal(dropTick, 20625);
  const charm = piece("Demo7", 123);
  assert.equal(loot.describe(charm).name, "The Rattle");
  assert.equal(charm.state, "carried");
  assert.equal(charm.item.lines[0].line, "fortune");
  reload();
  advance(21274);
  assert(r.issueOrder(t, "Demo20", "discard 112"));
  const stored = piece("Demo7", 123);
  for (const patch of [
    { level: 9 },
    { base: "padded_coat" },
    { lines: [{ line: "fire", tier: 6, value: 1 }] },
  ]) {
    const item = stored.item;
    stored.item = { ...item, ...patch };
    assert.throws(() => loot.validate(t), /Invalid hunt reward/);
    stored.item = item;
  }
  assert(!r.issueOrder(t, "Demo7", "temper 123 1"));
  assert(r.issueOrder(t, "Demo7", "give 123 Demo20"));
  assert(r.issueOrder(t, "Demo20", "accept 123"));
  assert(r.programs.edit(member("Demo7"), "else job third"));
  assert(r.programs.edit(member("Demo20"), "else job third"));
  assert(r.programs.edit(member("Demo20"), "else hunt stay"));
  assert(r.programs.edit(member("Demo26"), "else job third"));
  assert(r.programs.edit(member("Demo24"), "else job first"));
  const base = r.packWorld(t),
    results = [];
  for (const wear of [false, true]) {
    t = r.unpackWorld(base, names);
    if (wear) assert(r.issueOrder(t, "Demo20", "wear 123"));
    advance(dropTick + 1512);
    assert.equal(member("Demo20").fighting, true);
    assert.equal(pack().target.name, "Demo20");
    reload();
    advance(dropTick + 1513);
    if (wear) {
      const state = r.packWorld(t);
      // With two wearers the earlier fighter in crew order takes the charge.
      member("Demo26").loot.push({ ...piece("Demo20", 123), id: t.nextLoot });
      advance(dropTick + 1514);
      assert.equal(pack().target.name, "Demo20");
      t = r.unpackWorld(state, names);
    }
    advance(dropTick + 1519);
    assert.equal(pack().target.name, wear ? "Demo20" : "Demo7");
    reload();
    const charged = r.packWorld(t);
    advance(dropTick + 1534);
    const roll = t.nextRoll;
    advance(dropTick + 1535);
    assert.equal(pack().spent, true);
    assert.equal(t.nextRoll, roll + 2);
    assert.equal(t.nextLoot, 136);
    assert.equal(piece("Demo26", 134).item.rarity, wear ? "rare" : "magic");
    assert.equal(pack().contacts.find((c) => c.serial === 134).rare, wear);
    assert.equal(piece("Demo26", 134).item.base, "charm");
    assert.equal(rules.loot.load(member("Demo20").loot), 6);
    assert(!member("Demo20").loot.some((p) => p.state === "carried"));
    reload();
    results.push(r.packWorld(t));
    if (wear) {
      const owner = member("Demo20");
      assert.equal(loot.lose(owner, "worn")["#123 The Rattle"], 1);
      assert(!loot.rattles(owner));
      t = r.unpackWorld(charged, names);
      assert(r.issueOrder(t, "Demo20", "home"));
      advance(dropTick + 1551);
      assert.equal(piece("Demo26", 134).item.rarity, "magic");
      assert.equal(pack().target.name, "Demo7");
    }
  }
  return results;
}
const bundle = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + ";return orchardRules",
)();
assert.deepEqual(check(require("./rules.ts")), check(bundle));
console.log("The Rattle drew the second charge and raised charm #134 to rare in both builds.");
