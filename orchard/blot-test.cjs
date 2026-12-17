const assert = require("node:assert/strict");
const fs = require("node:fs");
const { names } = require("./crew.cjs").readCrew();
const { createRuntime } = require("./runtime.cjs");
const who = "pixel_pete";
function check(rules) {
  const r = createRuntime(rules),
    loot = rules.loot;
  // With roll 1 these identities draw 0, 99 and 100 on the rarity table.
  for (const identity of [1456, 2705, 32708]) {
    for (const level of [9, 10]) {
      const member = { identity };
      const sample = { journeys: level - 1 };
      assert(loot.drop(sample, member));
      const item = member.loot[0].item;
      assert.equal(item.rarity, level === 10 ? "unique" : "rare");
      if (level === 10) assert.equal(item.unique, identity === 32708 ? "rattle" : "blot");
      assert.equal(sample.nextRoll, 2);
    }
  }
  let t = r.valley(names, true);
  t.voyage = true;
  const advance = (at) => {
    while (t.tick < at) r.stepVoyage(t);
  };
  const pete = () => t.crew.find((m) => m.name === who);
  const blade = () => pete().loot.find((p) => p.id === 56);
  const order = (cmd) => r.issueOrder(t, who, cmd);
  const pack = () => t.packs[2];
  function reload() {
    for (const frame of [true, false]) {
      const bytes = r.packWorld(t, frame);
      const copy = r.unpackWorld(bytes, names, [], frame);
      assert.equal(r.packWorld(copy, frame), bytes);
      if (!frame) t = copy;
    }
  }
  advance(31385);
  assert.equal(t.nextRoll, 22);
  advance(31386);
  assert.equal(t.nextRoll, 24);
  assert.equal(blade().state, "carried");
  assert.equal(loot.describe(blade()).name, "The Blot");
  assert.deepEqual(blade().item.lines, [{ line: "physical", tier: 6, value: 1 }]);
  reload();
  advance(31982);
  assert.equal(blade().state, "stored");
  const bank = r.packWorld(t);
  const item = blade().item;
  for (const patch of [
    { unique: "rattle", base: "charm", lines: [{ line: "fire", tier: 6, value: 1 }] },
    { base: "short_bow" },
    { level: 9 },
    { lines: [] },
    { lines: [...item.lines, { line: "fire", tier: 6, value: 1 }] },
  ]) {
    blade().item = { ...item, ...patch };
    assert.throws(() => loot.validate(t), /Invalid hunt reward/);
  }
  blade().item = item;
  assert(!order("temper 56 1"));
  assert(order("stash 56"));
  assert.equal(loot.blotBurst(pete(), 27), 0);
  reload();
  assert(order("take 56"));
  assert(order("give 56 quietkoala"));
  assert(r.issueOrder(t, "quietkoala", "accept 56"));
  reload();
  const owner = t.crew.find((m) => m.name === "quietkoala");
  assert(r.issueOrder(t, owner.name, "wear 56"));
  assert.equal(loot.lose(owner, "worn")["#56 The Blot"], 1);
  for (const unique of [false, true]) {
    t = r.unpackWorld(bank, names);
    if (!unique) blade().item = { ...item, rarity: "magic", unique: "" };
    assert(order("wear 56"));
    assert.equal(loot.blotBurst({ ...pete(), basinStyle: "Bow" }, 27), 0);
    advance(34394);
    reload();
    const xp = pete().xp.hunting;
    advance(34395);
    const contact = pack().contacts.at(-1);
    assert.equal(contact.damage, 8);
    assert.equal(contact.burst, unique ? 13 : undefined);
    assert.equal(pack().health, unique ? 14 : 27);
    assert.equal(pete().xp.hunting - xp, 32 + rules.progression.guardXP);
    if (unique) {
      for (const bad of [12, 0, 1.5, "13"]) {
        contact.burst = bad;
        assert.throws(() => r.unpackWorld(r.packWorld(t), names), /Invalid combat contact/);
      }
      contact.burst = 13;
    }
    reload();
    advance(unique ? 34408 : 34447);
    assert.equal(pack().fall, t.tick);
    assert.equal(pack().contacts.find((c) => c.at === t.tick && c.finish).burst, undefined);
    reload();
  }
  return r.packWorld(t);
}
const bundled = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();
assert.equal(check(require("./rules.ts")), check(bundled));
console.log("The Blot matched both builds through trade, loss and both ranks");
