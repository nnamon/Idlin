const assert = require("node:assert/strict");
const fs = require("node:fs");
const { names } = require("./crew.cjs").readCrew();
const { createRuntime } = require("./runtime.cjs");
const who = "pixel_pete";
const command = "reforge 1 1 fire";
function check(rules) {
  const r = createRuntime(rules);
  let t = r.valley(names, true);
  t.voyage = true;
  const advance = (tick) => {
    while (t.tick < tick) r.stepVoyage(t);
  };
  const owner = () => t.crew.find((m) => m.name === who);
  const coat = () => owner().loot.find((p) => p.id === 1);
  const order = (text) => r.issueOrder(t, who, text);
  assert(r.programs.edit(owner(), "else site copper"));
  assert(r.programs.edit(owner(), "else bench bank"));
  advance(6550);
  const start = r.packWorld(t);
  assert.equal(owner().basinReceipt.Copper, 42);
  assert.equal(t.stores.Copper, 84);
  assert.equal(owner().stash, 4);
  assert.equal(coat().item.lines[0].line, "lightning_res");
  for (const bad of [
    "reforge 1 0 fire",
    "reforge 01 1 fire",
    "reforge 1 1 lightning",
    "reforge 1 2 fire",
    "reforge 1 1 frost",
    "reforge 1 1 fire 2",
    "reforge 11 1 fire",
    "reforge 3 1 fire",
    "reforge 1 1 cold",
  ])
    assert(!order(bad), bad);
  for (const state of ["worn", "stashed", "carried"]) {
    coat().state = state;
    assert(!order(command));
  }
  coat().state = "stored";
  for (const patch of [{ settingTrip: true }, { booking: {} }, { stash: 0 }])
    assert(!rules.loot.reforge(t, { ...owner(), ...patch }, command));
  for (const patch of [
    { phase: "landing" },
    { expedition: {} },
    { commission: { maker: owner() } },
    { commission: { client: owner() } },
    { stores: undefined },
    { stores: { Copper: 1 } },
  ])
    assert(!rules.loot.reforge({ ...t, ...patch }, owner(), command));
  assert.equal(r.packWorld(t), start);
  const multi = t.crew.flatMap((m) => m.loot || []).find((p) => p.id === 11);
  assert.equal(rules.loot.reforging(multi, t.stores).length, 0);
  const before = structuredClone(coat());
  const counts = [t.nextLoot, t.nextRoll, t.glass, t.setGlass + 1];
  assert(coat().plain);
  assert(order(command));
  assert.equal(coat().plain, undefined);
  assert.deepEqual([t.nextLoot, t.nextRoll, t.glass, t.setGlass], counts);
  assert.deepEqual([t.stores.Copper, owner().stash], [82, 3]);
  delete before.plain;
  before.item.lines[0].line = "fire_res";
  assert.deepEqual(coat(), before);
  assert(!order(command));
  for (const frame of [false, true]) {
    const save = r.packWorld(t, frame);
    assert.equal(r.packWorld(r.unpackWorld(save, names, [], frame), frame), save);
  }
  t.stores["River glass"] = 2;
  t.stores.Lead = 2;
  assert(order("reforge 1 1 cold"));
  assert.equal(t.stores["River glass"], 0);
  assert(order("reforge 1 1 lightning"));
  assert.equal(t.stores.Lead, 0);
  assert.deepEqual(
    coat().item,
    r
      .unpackWorld(start, names)
      .crew.find((m) => m.name === who)
      .loot.find((p) => p.id === 1).item,
  );

  t = r.unpackWorld(start, names);
  const other = t.crew.find((m) => m.name === "dunkmaster3000");
  t.stores.Copper = 2;
  const rival = { ...other, stash: 1, booking: null, settingTrip: false };
  const bid = "reforge 10 2 fire";
  assert(rules.loot.reforge(structuredClone(t), structuredClone(rival), bid));
  assert(order(command));
  const reserved = r.packWorld(t);
  assert(!rules.loot.reforge(t, rival, bid));
  assert.equal(rival.stash, 1);
  assert.equal(r.packWorld(t), reserved);
  assert(order("give 1 quietkoala"));
  t.stores["River glass"] = 2;
  assert(!order("reforge 1 1 cold"));
  assert(r.issueOrder(t, "quietkoala", "accept 1"));
  t = r.unpackWorld(r.packWorld(t), names);
  assert.deepEqual(
    t.crew.find((m) => m.name === "quietkoala").loot.find((p) => p.id === 1),
    before,
  );
  const outcomes = [];
  for (const trail of ["first", "third"])
    for (const paid of [false, true]) {
      t = r.unpackWorld(start, names);
      if (paid) assert(order(command));
      advance(6551);
      assert(order("wear 1"));
      assert(r.programs.edit(owner(), "else job " + trail));
      assert(r.programs.edit(owner(), "else hunt stay"));
      const drake = trail === "third";
      advance(drake ? 7398 : 7386);
      assert.equal(owner().knock, t.tick);
      assert.equal(owner().stagger, 6 + (drake ? -1 : 1) * Number(paid));
      t = r.unpackWorld(r.packWorld(t), names);
      while (owner().direction === 1 && t.tick < 7700) r.stepVoyage(t);
      if (!drake) assert.equal(t.packs[0].flankers[1].cast, 7390);
      assert.equal(t.tick, drake ? (paid ? 7534 : 7535) : paid ? 7662 : 7661);
      outcomes.push(r.packWorld(t));
    }
  return outcomes;
}
const bundle = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + ";return orchardRules",
)();
assert.deepEqual(check(require("./rules.ts")), check(bundle));
console.log("Reforging, shared stock, trade and both Calder charges matched in both builds.");
