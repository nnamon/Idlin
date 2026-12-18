const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { readCrew } = require("./crew.cjs");
const { names } = readCrew();
const { createRuntime } = require("./runtime.cjs");
const who = "joshyboy88";
function check(rules) {
  const r = createRuntime(rules);
  let t = r.valley(names, true);
  t.voyage = true;
  function advance(at) {
    while (t.tick < at) r.stepVoyage(t);
  }
  const owner = () => t.crew.find((m) => m.name === who);
  const piece = (id) => owner().loot.find((p) => p.id === id);
  const order = (cmd) => r.issueOrder(t, who, cmd);
  advance(20070);
  const start = r.packWorld(t);
  const cmd = "temper 12 4";
  for (const bad of [
    "temper 12 0",
    "temper 12 5",
    "temper 012 4",
    "temper 12 4 x",
    "temper 39 2",
    "temper 12 04",
    "temper 12",
    "temper " + owner().loot.find((p) => p.item.rarity === "glass").id + " 1",
  ])
    assert(!order(bad), bad);
  assert.equal(r.packWorld(t), start);
  for (const state of ["carried", "worn", "stashed"]) {
    piece(12).state = state;
    assert(!order(cmd));
  }
  piece(12).state = "stored";
  for (const patch of [{ booking: {} }, { settingTrip: true }, { stash: 0 }]) {
    const m = { ...owner(), ...patch };
    assert(!rules.loot.temper(t, m, cmd));
  }
  for (const patch of [
    { phase: "landing" },
    { expedition: {} },
    { commission: { maker: owner() } },
    { commission: { client: owner() } },
  ])
    assert(!rules.loot.temper({ ...t, ...patch }, owner(), cmd));
  assert.equal(r.packWorld(t), start);
  const counters = () => [t.nextRoll, t.nextLoot, t.glass, t.setGlass, owner().stash];
  const [roll, id, total, spent, bank] = counters();
  assert(order(cmd));
  assert.deepEqual(counters(), [roll, id, total, spent + 1, bank - 1]);
  assert.equal(piece(12).item.lines[3].value, 2);
  assert(!order(cmd));
  const item = piece(12).item;
  assert(order("give 12 quietkoala"));
  assert(!order("temper 12 1"));
  assert(r.issueOrder(t, "quietkoala", "accept 12"));
  t = r.unpackWorld(r.packWorld(t), names);
  assert.deepEqual(
    t.crew.find((m) => m.name === "quietkoala").loot.find((p) => p.id === 12).item,
    item,
  );
  for (const spend of [false, true]) {
    t = r.unpackWorld(start, names);
    if (spend) assert(order(cmd));
    advance(20071);
    assert(order("wear 12"));
    for (let i = 0; i < 3; i++) assert(order("trail"));
    advance(20979);
    const hits = () => t.packs[2].contacts;
    assert.equal(hits().find((c) => c.name === who).spirit, 0);
    // Each escort only has eight health. Measure the first uncapped blow on the elder.
    advance(21018);
    assert.equal(hits().find((c) => c.name === who && c.at === t.tick).damage, spend ? 10 : 9);
    advance(21037);
    assert.equal(
      hits()
        .filter((c) => c.finish)
        .at(-1).at,
      spend ? 21031 : 21037,
    );
  }
  t = r.unpackWorld(start, names);
  advance(21570);
  const before = owner().stash;
  const upgrade = "temper 44 1";
  assert(!rules.loot.temper(t, { ...owner(), stash: 2 }, upgrade));
  const silver = upgrade + " silver";
  const { XP_TABLE } = require("../packages/sim/src/skills.ts");
  const veteran = { ...owner(), xp: { engineering: XP_TABLE[30] } };
  const stock = { Silver: 4, Salt: 4 };
  const trial = { ...t, stores: stock };
  const check = JSON.stringify([trial.stores, veteran, t.setGlass]);
  for (const member of [
    { ...veteran, stash: 2 },
    { ...veteran, xp: { engineering: XP_TABLE[30] - 1 } },
    { ...veteran, booking: {} },
  ])
    assert(!rules.loot.temper(trial, member, silver));
  for (const stores of [undefined, {}, { ...stock, Silver: 3 }, { ...stock, Salt: 3 }]) {
    const prior = JSON.stringify(stores);
    assert(!rules.loot.temper({ ...trial, stores }, veteran, silver));
    assert.equal(JSON.stringify(stores), prior);
  }
  assert.equal(JSON.stringify([trial.stores, veteran, trial.setGlass]), check);
  const original = r.packWorld(t);
  owner().xp.engineering = XP_TABLE[30];
  t.stores.Silver = 4;
  t.stores.Salt = 4;
  const set = t.setGlass;
  assert(order(silver));
  assert.equal(owner().stash, before - 3);
  assert.equal(t.setGlass, set + 3);
  assert.equal(t.stores.Silver, 0);
  assert.equal(t.stores.Salt, 0);
  assert.deepEqual(piece(44).item.lines, [{ line: "fire", tier: 5, value: 6 }]);
  const result = r.packWorld(t);
  assert.equal(r.packWorld(r.unpackWorld(result, names)), result);
  t = r.unpackWorld(original, names);
  assert(order(upgrade));
  assert.equal(owner().stash, before - 3);
  assert.deepEqual(piece(44).item.lines, [{ line: "fire", tier: 5, value: 4 }]);
  assert(!rules.loot.tempering(piece(44), 1, veteran));
  const save = r.packWorld(t);
  assert.equal(r.packWorld(r.unpackWorld(save, names)), save);
  return start;
}
const bundled = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();
const start = check(require("./rules.ts"));
assert.equal(start, check(bundled));

const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "temper-"));
try {
  const config = path.join(dir, "crew.json"),
    file = path.join(dir, "save");
  const citizens = names.map((name, i) => ({ name, id: "local:" + i }));
  fs.writeFileSync(config, JSON.stringify({ citizens, streamer: citizens[0].id }));
  const crew = readCrew(config);
  fs.writeFileSync(file, JSON.stringify({ binding: crew.binding, world: JSON.parse(start) }));
  const open = () =>
    require("./input.cjs").orderInput(
      crew,
      require("./clock.cjs").openVoyage(names, file, undefined, crew),
    );
  const msg = {
    type: "message",
    account: citizens.find((c) => c.name === "pixel_pete").id,
    id: "temper",
    text: "!temper 1 1",
  };
  assert(open()(msg));
  const saved = fs.readFileSync(file, "utf8");
  assert(!open()(msg));
  assert.equal(fs.readFileSync(file, "utf8"), saved);
  assert(open()({ ...msg, id: "second" }));
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log("Tempering, trade, damage and delivery receipts matched");
