const assert = require("node:assert/strict");
const fs = require("node:fs");
const native = require("./runtime.cjs");
const browser = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();
const names = ["Demo1", "Demo2", "Demo3"];
function check(r, loot) {
  let t = r.valley(names, true);
  t.voyage = true;
  const hunter = () => t.crew[2];
  const advance = (tick) => {
    while (t.tick < tick) r.stepVoyage(t);
  };
  const reload = () => {
    const s = r.packWorld(t);
    t = r.unpackWorld(s, names);
    assert.equal(r.packWorld(t), s);
  };
  const order = (i, cmd) => assert.ok(r.issueOrder(t, names[i], cmd), cmd);
  advance(6278);
  assert.equal(hunter().pelt, 1);
  const winter = r.packWorld(t);
  for (const bank of [false, true]) {
    t = r.unpackWorld(winter, names);
    for (const row of ["bank if fur>1", "bank if glass>2", "bank if held>2", "fit if fur==1"])
      assert.ok(r.programs.edit(hunter(), "rule bench " + row));
    if (bank) assert.ok(r.programs.edit(hunter(), "set bench 1 0"));
    reload();
    advance(7040);
    assert.equal(r.programs.inspect(hunter(), "bench").last.rule, bank ? 1 : 4);
    assert.equal(hunter().mantle ?? 0, bank ? 0 : 1);
    assert.equal(hunter().fur, bank ? 1 : 0);
    assert.equal(hunter().stash, bank ? 1 : 0);
  }
  t = r.unpackWorld(winter, names);
  advance(7039);
  assert.equal(hunter().fur, 1);
  assert.equal(hunter().stash, 1);
  assert.equal(loot.shoulder(hunter()), undefined);
  const interrupted = r.unpackWorld(r.packWorld(t), names);
  r.stepVoyage(interrupted);
  advance(7040);
  assert.equal(r.packWorld(t), r.packWorld(interrupted));
  assert.equal(hunter().stash, 0);
  const id = loot.shoulder(hunter()).id;
  assert.equal(hunter().mantle, 1);
  const first = r.packWorld(t);
  order(2, "mantle");
  order(2, "store " + id);
  assert.equal(hunter().mantle, 0);
  advance(7041);
  assert.equal(hunter().action, "Finishing at the bench");
  assert.ok(!r.issueOrder(t, names[2], "mantle"));
  order(2, "wear " + id);
  assert.equal(hunter().collarOnly, true);
  order(2, "store " + id);
  order(2, "give " + id + " Demo1");
  reload();
  const pending = r.packWorld(t);
  for (let i = 0; i < 6; i++) loot.drop(t, t.crew[0]);
  loot.bank(t.crew[0]);
  assert.equal(r.issueOrder(t, names[0], "accept " + id), false);
  assert.equal(hunter().loot.find((p) => p.id === id).offer, "Demo1");
  t = r.unpackWorld(pending, names);
  order(0, "accept " + id);
  order(0, "wear " + id);
  assert.equal(t.crew[0].mantle, 1);
  assert.ok(!t.crew[0].collarOnly);
  assert.deepEqual(
    hunter().loot.map((p) => p.item.rarity),
    ["glass"],
  );
  reload();
  t = r.unpackWorld(first, names);
  // Send the same tailor after the silver lynx in both equipment branches.
  function huntSilver() {
    advance(21500);
    for (const row of ["else job third", "else hunt stay"]) assert(r.programs.edit(hunter(), row));
  }
  huntSilver();
  advance(24183);
  assert.equal(hunter().fur, 2);
  const glass = hunter().stash;
  reload();
  advance(24184);
  assert.equal(loot.shoulder(hunter()).id, id);
  assert.equal(hunter().mantle, 2);
  assert.equal(hunter().stash, glass);
  const upgraded = r.packWorld(t);
  for (const change of [
    (a) => a.item.lines.push({ line: "crit", tier: 1, value: 1 }),
    (a) => (a.item.base = "unknown"),
    (a) => (a.state = "stored"),
    (a) => (a.state = "carried"),
    (a) => (a.item.level = 1),
  ]) {
    const save = JSON.parse(upgraded);
    change(save.equipment[2].bag.find((p) => p.id === id));
    assert.throws(() => r.unpackWorld(JSON.stringify(save), names), /mantle|equipment|reward/);
  }
  // Rebuild the old scalar layout with six rolled pieces and no tailored serials.
  require("./legacy-glass.cjs")(t);
  const bag = hunter().loot;
  bag.splice(
    bag.findIndex((p) => p.id === id),
    1,
  );
  delete t.tailored;
  while (bag.length < 6) loot.drop(t, hunter());
  loot.bank(hunter());
  delete t.nextRoll;
  const original = structuredClone(bag);
  t = r.unpackWorld(r.packWorld(t), names);
  assert.deepEqual(hunter().loot.slice(0, 6), original);
  assert.equal(hunter().loot.length, 8);
  assert.equal(loot.rank(loot.shoulder(hunter())), 2);
  reload();
  t = r.unpackWorld(upgraded, names);
  reachBasin();
  function reachBasin() {
    advance(35000);
    while (!t.expedition && t.tick < 36500) r.stepVoyage(t);
    assert.ok(t.expedition);
  }
  // Convert a field reference, then convert the same save after loss.
  function legacyField(beforeReceipts = false) {
    // The pre-receipt save also predates jewel serials. Restore its shared
    // clasp records so a fallen scout has no numbered gear left to lose.
    const prior = r.unpackWorld(r.packWorld(t), names);
    require("./legacy-jewels.cjs")(prior);
    const save = JSON.parse(r.packWorld(prior));
    delete save.town.tailored;
    const q = save.equipment[2];
    q.bag = q.bag.filter((p) => p.id !== id);
    q.field.worn = q.field.worn.filter((x) => x !== id);
    const receipt = save.town.expedition.crew[2].lostKit;
    if (beforeReceipts) {
      const oldScout = save.town.expedition.crew[2];
      delete oldScout.lostKit;
      const original = JSON.parse(entry);
      for (const key of ["mantle", "plume", "seal", "rosin", "tusk", "otterFang"])
        oldScout[key] = original.town.expedition.crew[2][key];
      q.field.glass = q.glass;
    } else if (receipt) {
      delete receipt["#" + id + " Silver mantle"];
      receipt["Silver mantle"] = 1;
    }
    return r.unpackWorld(JSON.stringify(save), names);
  }
  const converted = legacyField();
  assert.equal(loot.shoulder(converted.expedition.crew[2]), loot.shoulder(converted.crew[2]));
  const entry = r.packWorld(t);
  t = r.unpackWorld(first, names);
  order(2, "store " + id);
  huntSilver();
  reachBasin();
  const withSpare = r.packWorld(t);
  for (const source of [entry, withSpare])
    for (const missed of [false, true]) {
      t = r.unpackWorld(source, names);
      const wornId = loot.shoulder(hunter()).id;
      const field = t.expedition,
        scout = field.crew[2];
      for (const m of field.crew) r.basinOrder(m, null);
      if (missed)
        while (field.tick < r.basinDeadline - Math.ceil(scout.deckPath.length / r.deckPace) - 20)
          r.stepVoyage(t);
      for (const cmd of ["bow", "gather Opal", "push"])
        assert.ok(r.fieldCommand(field, scout.name, cmd));
      while (field.tick < r.basinDeadline && !scout.lostKit) r.stepVoyage(t);
      assert.equal(scout.state, missed ? "stranded" : "fallen");
      assert.equal(scout.mantle, 0);
      assert.equal(scout.lostKit["#" + wornId + " Silver mantle"], 1);
      if (source === entry) {
        const lost = legacyField();
        if (!missed) {
          const early = legacyField(true);
          const again = r.unpackWorld(r.packWorld(early), names);
          assert.deepEqual(again.expedition.crew[2].lostKit, lost.expedition.crew[2].lostKit);
        }
        const serial = loot.shoulder(lost.crew[2]).id;
        assert.equal(lost.expedition.crew[2].lostKit["#" + serial + " Silver mantle"], 1);
        assert.equal(loot.shoulder(lost.expedition.crew[2]), undefined);
      }
      reload();
      while (t.expedition) r.stepVoyage(t);
      assert.equal(hunter().mantle, 0);
      assert.equal(loot.shoulder(hunter()), undefined);
      reload();
      if (source === withSpare) {
        assert.equal(hunter().loot.find((p) => p.id === id).state, "stored");
        order(2, "wear " + id);
        assert.equal(hunter().mantle, 1);
      }
    }
  return r.packWorld(t);
}
assert.equal(
  check(native, require("./loot.ts")),
  check(native.createRuntime(browser), browser.loot),
);
console.log("Tailoring, upgrade, trade, full bag, legacy fitting and both Basin losses passed");
