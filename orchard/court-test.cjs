const assert = require("node:assert/strict");
const fs = require("node:fs");
const native = require("./runtime.cjs");
const names = fs
  .readFileSync("content/chat/crowd-15.txt", "utf8")
  .split("\n")
  .filter((line) => line.startsWith("names "))
  .flatMap((line) => line.split(" ").slice(1));
const owner = native.valley(names, true).crew.findIndex((m) => m.name === "quietkoala");
const guest = owner === 0 ? 1 : 0;
function run(rules) {
  const r = native.createRuntime(rules),
    { loot, court } = rules;
  let t = r.valley(names, true);
  const advance = (tick) => {
    while (t.tick < tick) r.stepVoyage(t);
  };
  const person = (i = owner) => t.crew[i];
  const order = (i, cmd, ok = true) => assert.equal(r.issueOrder(t, person(i).name, cmd), ok, cmd);
  const reload = () => {
    const s = r.packWorld(t);
    t = r.unpackWorld(s, names);
    assert.equal(r.packWorld(t), s);
  };
  const find = (base, i = owner) => person(i).loot.find((p) => p.item.base === base);
  advance(4935);
  order(owner, "laurel");
  const reservation = r.packWorld(t);
  // The sixth hunt piece and first mantle leave both loom places free.
  const m = person();
  m.fur = 2;
  m.stash = Math.max(1, m.stash);
  assert(loot.fitMantle(t, m));
  while (loot.giftCount(m.loot) < 7) assert.notEqual(loot.drop(t, m), undefined);
  loot.bank(m);
  advance(6676);
  assert(person().loomOrder.maker);
  reload();
  while (person().loomOrder && t.tick < 7100) r.stepVoyage(t);
  const cloak = find("laurel");
  assert.equal(cloak.state, "worn");
  assert.equal(person().loot.length, 9);
  const serial = t.nextLoot;
  assert.equal(court.finish(t, person(), "laurel", cloak.item.maker), false);
  assert.equal(t.nextLoot, serial);
  order(owner, "sash");
  while (!t.expedition && t.tick < 16000) r.stepVoyage(t);
  assert.equal(person().loot.length, 11);
  assert(t.nextLoot > serial);
  assert.equal(loot.drop(t, person()), undefined);
  reload();
  const full = r.packWorld(t);
  for (const kind of ["sash", "laurel"]) {
    order(owner, kind, false);
    const item = find(kind);
    assert(t.expedition.crew[owner].loot.includes(item));
    assert.equal(loot.describe(item).rarity, "court");
  }
  assert.equal(r.packWorld(t), full);
  // The pre-court writer kept only the two shared records, even with
  // six ordinary pieces and a fitted mantle on the same citizen.
  const old = JSON.parse(r.packWorld(require("./legacy-glass.cjs")(r.unpackWorld(full, names))));
  delete old.town.nextRoll;
  delete old.town.woven;
  const equipment = old.equipment[owner];
  const retired = equipment.bag.filter((p) => p.item.rarity === "court").map((p) => p.id);
  equipment.bag = equipment.bag.filter((p) => !retired.includes(p.id));
  equipment.field.worn = equipment.field.worn.filter((id) => !retired.includes(id));
  t = r.unpackWorld(JSON.stringify(old), names);
  assert.equal(person().loot.length, 11);
  assert.equal(t.woven, 2);
  assert.equal(loot.drop(t, person()), undefined);
  reload();
  for (const kind of ["sash", "laurel"]) assert(t.expedition.crew[owner].loot.includes(find(kind)));
  // Woven serials never change the next hunt roll, even after a gift or loss.
  const control = { ...t, nextLoot: t.nextLoot - t.woven, woven: 0 };
  for (let i = 0; i < 20; i++) {
    const a = { ...person(), loot: [] },
      b = { ...person(), loot: [] };
    loot.drop(t, a);
    loot.drop(control, b);
    assert.deepEqual(a.loot[0].item, b.loot[0].item);
  }
  for (const damage of [
    (s, p) => delete s.town.woven,
    (s, p) => (p.item.maker = "absent"),
    (s, p) => p.item.at++,
    (s, p) => (p.item.level = 1),
    (s, p) => (p.item.base = "sash"),
    (s, p) => (p.state = "carried"),
    (s, p) => p.item.lines.push({ line: "fire", tier: 1, value: 5 }),
  ]) {
    const s = JSON.parse(full);
    damage(
      s,
      s.equipment[owner].bag.find((p) => p.item.base === "laurel"),
    );
    assert.throws(() => r.unpackWorld(JSON.stringify(s), names));
  }
  for (const missed of [false, true]) {
    t = r.unpackWorld(full, names);
    const f = t.expedition,
      scout = f.crew[owner];
    const ids = [find("sash").id, find("laurel").id];
    for (const c of f.crew) r.basinOrder(c, null);
    if (missed)
      while (f.tick < r.basinDeadline - Math.ceil(scout.deckPath.length / r.deckPace) - 20)
        r.stepVoyage(t);
    for (const cmd of ["bow", "gather Opal", "push"]) assert(r.fieldCommand(f, scout.name, cmd));
    while (f.tick < r.basinDeadline && !scout.lostKit) r.stepVoyage(t);
    assert.equal(scout.state, missed ? "stranded" : "fallen");
    assert.equal(scout.lostKit["#" + ids[0] + " Silver sash"], 1);
    assert.equal(scout.lostKit["#" + ids[1] + " Laurel cloak"], 1);
    if (!missed) {
      // A pre-receipt fall saved again after mantles gained serials.
      // The mantle was stored and the scout lost only the jewel at first.
      const prior = r.unpackWorld(r.packWorld(t), names);
      const citizen = prior.crew[owner];
      const fallen = prior.expedition.crew[owner];
      assert(prior.tailored);
      require("./legacy-glass.cjs")(prior);
      delete prior.woven;
      citizen.loot = citizen.loot.filter((p) => p.item.rarity !== "court");
      for (const p of citizen.loot) p.state = "stored";
      citizen.mantle = 0;
      delete fallen.lostKit;
      for (const key of [
        "sash",
        "laurel",
        "inlay",
        "grip",
        "harness",
        "mantle",
        "plume",
        "seal",
        "rosin",
        "tusk",
        "otterFang",
      ])
        fallen[key] = citizen[key];
      for (const pack of [r.packWorld, r.packGraph]) {
        const restored = r.unpackWorld(pack(prior), names);
        const saved = r.packWorld(restored);
        const resumed = r.unpackWorld(saved, names);
        assert.equal(r.packWorld(resumed), saved);
        const receipt = resumed.expedition.crew[owner].lostKit;
        assert.equal(loot.worn(resumed.crew[owner]).length, 3);
        for (const p of loot.worn(resumed.crew[owner]))
          assert.equal(receipt["#" + p.id + " " + loot.describe(p).name], 1);
        while (resumed.expedition) r.stepVoyage(resumed);
        assert.deepEqual(resumed.crew[owner].lastKitLoss, receipt);
      }
    }
    reload();
    while (t.expedition) r.stepVoyage(t);
    assert.deepEqual(person().lastKitLoss, scout.lostKit);
    assert.equal(person().loot.length, 6);
    reload();
  }
  t = r.unpackWorld(reservation, names);
  advance(6719);
  const id = find("laurel").id;
  const maker = find("laurel").item.maker;
  order(owner, "give " + id + " " + person(guest).name, false);
  order(owner, "store " + id);
  order(owner, "give " + id + " " + person(guest).name);
  reload();
  Object.assign(t.stores, { Wool: 4, Hemp: 2 });
  order(guest, "laurel");
  reload();
  order(guest, "accept " + id, false);
  assert.equal(find("laurel").offer, person(guest).name);
  order(guest, "laurel");
  order(guest, "sash");
  const reserved = r.packWorld(t);
  const receiver = person(guest);
  while ((receiver.loot?.length ?? 0) < 6) assert.notEqual(loot.drop(t, receiver), undefined);
  loot.bank(receiver);
  order(guest, "accept " + id, false);
  assert.equal(find("laurel").offer, receiver.name);
  t = r.unpackWorld(reserved, names);
  order(guest, "accept " + id);
  order(guest, "accept " + id, false);
  assert.equal(person().laurel, undefined);
  assert.equal(person(guest).laurel.worn, false);
  assert.equal(find("laurel", guest).item.maker, maker);
  order(guest, "wear " + id);
  order(guest, "laurel");
  assert.equal(find("laurel", guest).state, "stored");
  reload();
  advance(14488);
  assert(person(guest).sash.worn);
  assert(!person(guest).laurel.worn);
  reload();
  return r.packWorld(t);
}
const bundle = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();
assert.ok(run(require("./rules.ts")) === run(bundle));
console.log(
  "Court capacity, reserved trades, duplicate completion and field losses match in both builds",
);
