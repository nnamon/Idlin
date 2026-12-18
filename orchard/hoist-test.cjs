const assert = require("node:assert/strict");
const fs = require("node:fs");
const { names } = require("./crew.cjs").readCrew();
const { createRuntime } = require("./runtime.cjs");
const who = "dunkmaster3000";
function check(rules) {
  const r = createRuntime(rules);
  let t = r.valley(names, true);
  t.voyage = true;
  const advance = (n) => {
    while (t.tick < n) r.stepVoyage(t);
  };
  const owner = () => t.crew.find((m) => m.name === who);
  const coat = () => owner().loot.find((p) => p.id === 43);
  const scout = () => t.expedition.crew[owner().index];
  const order = (cmd) => r.issueOrder(t, who, cmd);
  const cmd = "hoist 43 keep 1";
  advance(21548);
  const start = r.packWorld(t);
  const clock = () =>
    require("./clock.cjs").localClock(names, r.packWorld(t), null, undefined, true);
  const inspect = clock();
  const bag = (cmd) => inspect.inventory(who, cmd);
  assert.equal(bag("!bag").example, "!item 11");
  assert.match(bag("!bag").help, /!bag 2/);
  assert.match(bag("!bag 2").help, /2\/2 · #43/);
  assert.match(bag("!item 43").help, /1\. .*cold res.*2\. .*armour/);
  for (const invalid of [
    "!bag 0",
    "!bag 3",
    "!item",
    "!item 043",
    "!item 43 name",
    "!bag quietkoala",
  ])
    assert(!bag(invalid).accepted);
  assert.equal(inspect.snapshot(), start);
  assert(inspect.chat(who, "!stash 43"));
  assert.match(bag("!bag 2").help, /Bag 2\/6 · Stash 1\/12.*stashed/);
  const lines = coat().item.lines;
  const paid = t.setGlass;
  for (const bad of [
    "hoist 43",
    "hoist 43 keep 0",
    "hoist 43 keep 3",
    "hoist 043 keep 1",
    "hoist 44 keep 1",
  ])
    assert(!order(bad));
  for (const patch of [{ stash: 2 }, { booking: {} }])
    assert(!rules.loot.rig(t, { ...owner(), ...patch }, cmd));
  for (const patch of [
    { stores: { Hemp: 3, Wool: 2 } },
    { stores: { Hemp: 4, Wool: 1 } },
    { phase: "landing" },
    { expedition: {} },
    { commission: { client: owner() } },
  ])
    assert(!rules.loot.rig({ ...t, ...patch }, owner(), cmd));
  for (const patch of [
    { offer: "quietkoala" },
    { state: "worn" },
    { state: "stashed" },
    { item: { ...coat().item, level: 9 } },
    { item: { ...coat().item, rarity: "rare" } },
  ])
    assert.deepEqual(rules.loot.fittings({ ...coat(), ...patch }), []);
  assert.equal(r.packWorld(t), start);
  assert(order("hoist 43 keep 2"));
  assert.deepEqual(coat().item.lines, [lines[1]]);
  assert(order("give 43 quietkoala"));
  assert(r.issueOrder(t, "quietkoala", "accept 43"));
  t = r.unpackWorld(r.packWorld(t), names);
  assert.equal(
    t.crew.find((m) => m.name === "quietkoala").loot.find((p) => p.id === 43).item.unique,
    "hoist",
  );
  const road = (begin) => {
    assert(order("wear 43"));
    advance(begin);
    const field = (cmd) => r.fieldCommand(t.expedition, who, cmd, t);
    assert(field("gather Opal"));
    assert(field("bow"));
    advance(begin + 1);
    assert(field("push"));
  };
  t = r.unpackWorld(start, names);
  road(26208);
  advance(26840);
  assert.equal(scout().state, "fallen");
  assert(!clock().inventory(who, "!item 43").accepted);
  t = r.unpackWorld(start, names);
  assert(order(cmd));
  assert(!order(cmd));
  assert.deepEqual(
    [owner().stash, t.setGlass, t.stores.Hemp, t.stores.Wool],
    [1, paid + 3, 12, 12],
  );
  assert.deepEqual(coat().item.lines, [lines[0]]);
  assert(!coat().plain);
  road(26265);
  advance(26900);
  const before = r.packWorld(t);
  const xp = scout().pendingHunting;
  advance(26901);
  const after = r.packWorld(t);
  assert.equal(scout().hoisted, 43);
  assert.match(clock().inventory(who, "!item 43").help, /magic Lv 10/);
  assert.equal(scout().pendingHunting, xp);
  assert.equal(scout().wounds, 4);
  assert(scout().recall && !scout().push && !scout().nextSite);
  assert.equal(coat().item.rarity, "magic");
  assert(!coat().plain);
  assert.equal(coat().item.unique, "");
  assert.deepEqual(coat().item.lines, [lines[0]]);
  scout().hoisted = 44;
  assert.throws(() => r.unpackWorld(r.packWorld(t), names));
  for (const save of [before, after]) {
    t = r.unpackWorld(save, names);
    advance(26901);
    assert.equal(r.packWorld(t), after);
    assert(scout().loot.includes(coat()));
    const frame = r.packWorld(t, true);
    assert.equal(r.packWorld(r.unpackWorld(frame, names, [], true), true), frame);
    advance(26908);
    assert.equal(scout().state, "back");
    assert(scout().run > 0);
  }
  const returning = r.packWorld(t);
  // Put the returning scout back in reach for a second blow.
  scout().site.springDrake = true;
  scout().run = scout().site.road.length - 20;
  scout().site.charge = 1;
  scout().site.target = scout();
  r.stepVoyage(t);
  assert.equal(scout().state, "fallen");
  assert(Object.keys(scout().lostKit).some((key) => key.startsWith("#43 ")));
  t = r.unpackWorld(returning, names);
  t.expedition.tick = 2649;
  r.stepVoyage(t);
  assert.equal(scout().state, "stranded");
  assert(Object.keys(scout().lostKit).some((key) => key.startsWith("#43 ")));
  t = r.unpackWorld(returning, names);
  advance(27411);
  assert.equal(scout().state, "home");
  assert(!scout().hoisted);
  assert.equal(coat().state, "worn");
  assert.equal(rules.loot.fittings({ ...coat(), state: "stored" }).length, 1);
  assert.equal(scout().pendingHunting, xp);
  return r.packWorld(t);
}
function bind(rules) {
  const r = createRuntime(rules),
    l = rules.loot;
  const who = "xXxKittyKatxXx";
  let t = r.valley(names, true);
  t.voyage = true;
  for (const m of t.crew) assert(r.programs.edit(m, "else style briar"));
  const advance = (city, tick) => {
    while (city.tick < tick) r.stepVoyage(city);
  };
  advance(t, 32400);
  const owner = () => t.crew.find((m) => m.name === who);
  const staff = () => owner().loot.find((p) => p.id === 53);
  const reload = () => r.unpackWorld(r.packWorld(t), names);
  const order = (id) => r.issueOrder(t, who, id);
  const before = r.packWorld(t),
    line = staff().item.lines[0],
    paid = t.setGlass;
  const cmd = "bind 53 keep 1";
  const clock = require("./clock.cjs").localClock(names, before, null, undefined, true);
  assert(clock.chat(who, "!" + cmd));
  assert.match(clock.inventory(who, "!item 53").help, /Bindweed.*18 ticks/);
  for (const id of ["bind 53 keep 2", "bind 053 keep 1", "hoist 53 keep 1", "bind 53"])
    assert(!order(id));
  for (const patch of [
    { stores: { Reeds: 3, Copper: 2 } },
    { stores: { Reeds: 4, Copper: 1 } },
    { phase: "landing" },
    { expedition: {} },
    { commission: { maker: owner() } },
  ])
    assert(!l.rig({ ...t, ...patch }, owner(), cmd));
  for (const patch of [{ stash: 2 }, { booking: {} }])
    assert(!l.rig(t, { ...owner(), ...patch }, cmd));
  for (const patch of [
    { offer: "quietkoala" },
    { state: "worn" },
    { state: "stashed" },
    { item: { ...staff().item, level: 9 } },
    { item: { ...staff().item, rarity: "rare" } },
  ])
    assert.deepEqual(l.fittings({ ...staff(), ...patch }), []);
  assert.equal(r.packWorld(t), before);

  assert(order(cmd));
  assert(!order(cmd));
  assert.equal(t.setGlass, paid + 3);
  assert.deepEqual([owner().stash, t.stores.Reeds, t.stores.Copper], [1, 68, 124]);
  assert.deepEqual(staff().item.lines, [line]);
  assert.equal(staff().item.unique, "bindweed");
  const crafted = r.packWorld(t);
  assert.equal(clock.snapshot(), crafted);
  staff().item.base = "charm";
  assert.throws(reload);
  t = r.unpackWorld(crafted, names);
  assert(order("give 53 quietkoala"));
  assert(r.issueOrder(t, "quietkoala", "accept 53"));
  assert(
    reload()
      .crew.find((m) => m.name === "quietkoala")
      .loot.some((p) => p.id === 53 && p.item.unique === "bindweed"),
  );
  t = r.unpackWorld(crafted, names);
  assert(order("wear 53"));
  assert.equal(l.holdTicks({ ...owner(), style: "Bow" }), 5);
  assert.equal(l.holdTicks({ ...owner(), style: "Briar" }), 18);
  assert(!l.validShot({ style: "Briar", hold: 19 }));
  assert(!l.validShot({ style: "Bow", hold: 18 }));
  // Keep the same glass spend and assignments. Isolate the original switch hold.
  const basic = createRuntime({
    ...rules,
    loot: {
      ...l,
      holdTicks(m) {
        return l.weapon(m)?.id === 53 ? 9 : l.holdTicks(m);
      },
    },
  });
  const plain = reload();
  while (plain.tick < 34723) basic.stepVoyage(plain);
  advance(t, 34703);
  assert(t.packs[2].shots.some((s) => s.arrival === 34704 && s.hold === 18));
  const resume = reload();
  for (const city of [t, resume]) advance(city, 34723);
  assert.equal(r.packWorld(t), r.packWorld(resume));
  assert.equal(plain.packs[2].rush, 34723);
  assert.equal(plain.crew.find((m) => m.name === who).knock, 34723);
  assert.notEqual(owner().knock, 34723);
  assert.equal(t.packs[2].charge, 9);
  return r.packWorld(t);
}
const bundle = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + ";return orchardRules",
)();
assert.equal(check(require("./rules.ts")), check(bundle));
assert.equal(bind(require("./rules.ts")), bind(bundle));
console.log("Hoist rescued a scout and Bindweed delayed a charge in both builds.");
