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
  const rows = (member) => Object.fromEntries(r.fieldInventory(t, t.expedition, member));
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
  const advice = bag("!item 43");
  assert.match(
    advice.help,
    /Lose the other line.*!hoist 43 keep 1 \(or 2\).*!stock hoist.*!starch 43 keep 1 \(or 2\).*!stock starch/,
  );
  assert((advice.help + " " + advice.example).length <= 280);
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
  assert.doesNotMatch(bag("!item 43").help, /!hoist|!starch/);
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
    { phase: "unloading" },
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
  assert.match(clock().inventory(who, "!item 43").help, /Survive one lethal Basin hit/);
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
  const fallen = rows(scout());
  assert.deepEqual(fallen.Plan, [["Recover aboard", 1]]);
  assert(!fallen.Worn.some(([label]) => label.startsWith("#43 ")));
  assert(fallen["Lost gear"].some(([label]) => /^#43 .* · Level 10$/.test(label)));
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
  const kit = rows(scout());
  assert.deepEqual(kit.Plan, [["Return to the city", 1]]);
  assert(kit.Worn.some(([label]) => label.startsWith("#43 ")));
  assert.deepEqual(kit["Lost gear"], []);
  assert.deepEqual(rows({ ...scout(), deliveries: undefined, saved: 7 }).Banked, [
    ["Earlier cargo", 7],
  ]);
  assert.equal(r.packWorld(t), returning);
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
  const gathering = r.packWorld(t);

  // Take the same crafted coat to a Titan instead of gathering.
  t = r.unpackWorld(start, names);
  assert(order(cmd));
  assert(order("wear 43"));
  while (!t.expedition && t.tick < 30000) r.stepVoyage(t);
  assert(t.expedition);
  owner().zone = "titan";
  owner().guarding = false;
  const deaths = owner().deaths ?? 0;
  r.stepVoyage(t);
  const fighter = () => t.expedition.breach.party[owner().index];
  while (coat().item.unique && !t.expedition.breach.end) r.stepVoyage(t);
  assert.equal(fighter().hp, 1);
  assert.equal(owner().deaths ?? 0, deaths);
  assert.equal(coat().item.rarity, "magic");
  assert.deepEqual(coat().item.lines, [lines[0]]);
  const saved = r.packWorld(t);
  const copy = r.unpackWorld(saved, names);
  assert.equal(r.packWorld(copy), saved);
  assert(
    copy.expedition.crew[owner().index].loot.includes(
      copy.crew[owner().index].loot.find((p) => p.id === 43),
    ),
  );
  const publicFrame = r.packWorld(t, true);
  r.unpackWorld(publicFrame, names, [], true);
  while (t.expedition) {
    r.stepVoyage(t);
    r.stepVoyage(copy);
  }
  assert.equal(r.packWorld(t) === r.packWorld(copy), true);
  assert.equal(owner().deaths, deaths + 1);
  assert.equal(coat(), undefined);
  assert(t.lastBasin.fallen.includes(who));
  return gathering;
}
function bind(rules) {
  const r = createRuntime(rules),
    l = rules.loot;
  const who = "xXxKittyKatxXx";
  let t = require("./legacy-herd.cjs")(r, names, 32400, "briar");
  const advance = (city, tick) => {
    while (city.tick < tick) r.stepVoyage(city);
  };
  assert(r.issueOrder(t, "dunkmaster3000", "give 48 " + who));
  assert(r.issueOrder(t, who, "accept 48"));
  const owner = () => t.crew.find((m) => m.name === who);
  const staff = () => owner().loot.find((p) => p.id === 48);
  const reload = () => r.unpackWorld(r.packWorld(t), names);
  const order = (id) => r.issueOrder(t, who, id);
  const before = r.packWorld(t),
    line = staff().item.lines[0],
    paid = t.setGlass;
  const cmd = "bind 48 keep 1";
  const clock = require("./clock.cjs").localClock(names, before, null, undefined, true);
  assert.match(clock.inventory(who, "!item 48").help, /!bind 48 keep 1.*!stock bind/);
  assert(clock.chat(who, "!" + cmd));
  assert.match(clock.inventory(who, "!item 48").help, /Bindweed.*18 ticks/);
  for (const id of ["bind 48 keep 3", "bind 048 keep 1", "hoist 48 keep 1", "bind 48"])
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
  assert(order("give 48 quietkoala"));
  assert(r.issueOrder(t, "quietkoala", "accept 48"));
  assert(
    reload()
      .crew.find((m) => m.name === "quietkoala")
      .loot.some((p) => p.id === 48 && p.item.unique === "bindweed"),
  );
  t = r.unpackWorld(crafted, names);
  assert(order("wear 48"));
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
        return l.weapon(m)?.id === 48 ? 9 : l.holdTicks(m);
      },
    },
  });
  const plain = reload();
  while (plain.tick < 34671) basic.stepVoyage(plain);
  advance(t, 34658);
  assert(t.packs[0].shots.some((s) => s.arrival === 34659 && s.hold === 18));
  const resume = reload();
  for (const city of [t, resume]) advance(city, 34671);
  assert.equal(r.packWorld(t), r.packWorld(resume));
  assert.equal(plain.packs[0].rush, 34671);
  assert.equal(plain.crew.find((m) => m.name === who).knock, 34671);
  assert.notEqual(owner().knock, 34671);
  assert.equal(t.packs[0].charge, 16);
  return r.packWorld(t);
}
function starch(rules) {
  const r = createRuntime(rules);
  let t = r.valley(names, true);
  t.voyage = true;
  const advance = (tick) => {
    while (t.tick < tick) r.stepVoyage(t);
  };
  const owner = () => t.crew.find((m) => m.name === who);
  const coat = () => owner().loot.find((p) => p.id === 43);
  const order = (text) => r.issueOrder(t, who, text);
  advance(2285);
  assert(r.fieldCommand(t.expedition, "tinytoaster", "mill", t));
  advance(21548);
  const start = r.packWorld(t);
  const cmd = "starch 43 keep 2";
  for (const patch of [{ Flour: 7 }, { Wool: 1 }]) {
    Object.assign(t.stores, patch);
    const before = r.packWorld(t);
    assert(!order(cmd));
    assert.equal(r.packWorld(t), before);
    t = r.unpackWorld(start, names);
  }
  for (const bad of ["starch 43 keep 3", "starch 11 keep 1", "starch 43 keep 02"])
    assert(!order(bad));
  assert.equal(r.packWorld(t), start);
  const kept = coat().item.lines[1];
  assert(order(cmd));
  assert.deepEqual(coat().item.lines, [kept]);
  assert.equal(coat().item.unique, "buckram");
  const crafted = r.packWorld(t);
  for (const patch of [{ level: 9 }, { base: "charm" }, { lines: [kept, kept] }]) {
    coat().item = { ...coat().item, ...patch };
    assert.throws(() => r.unpackWorld(r.packWorld(t), names));
    t = r.unpackWorld(crafted, names);
  }
  assert.match(rules.loot.inventory(owner(), false, "!item 43").help, /Trail stagger/);
  assert.equal(t.stores.Flour, 4);
  assert.equal(t.stores.Wool, 12);
  assert.equal(owner().stash, 1);
  assert(!order(cmd));
  assert(order("give 43 quietkoala"));
  assert(r.issueOrder(t, "quietkoala", "accept 43"));
  t = r.unpackWorld(r.packWorld(t), names);
  assert.equal(
    t.crew.find((m) => m.name === "quietkoala").loot.find((p) => p.id === 43).item.unique,
    "buckram",
  );
  for (const stiff of [false, true]) {
    t = r.unpackWorld(start, names);
    assert(order(stiff ? cmd : "hoist 43 keep 2"));
    assert(order("wear 43"));
    const basin = rules.loot.stagger(owner(), 9, "fire");
    assert.equal(basin, 7);
    assert.equal(rules.loot.trailStagger(owner(), 9, "fire"), stiff ? 4 : 7);
    assert.equal(rules.loot.trailStagger(owner(), 3, "fire"), 3);
    const beforeHunt = owner().xp.hunting;
    advance(24148);
    assert.equal(owner().knock, t.tick);
    assert.equal(owner().stun, stiff ? 3 : 6);
    const mid = r.packWorld(t);
    advance(24190);
    assert.equal(owner().action, stiff ? "return:lynx" : "Facing the silver lynx");
    assert.equal(owner().xp.hunting - beforeHunt, stiff ? 132 : 120);
    const result = r.packWorld(t);
    t = r.unpackWorld(mid, names);
    advance(24190);
    assert.equal(r.packWorld(t), result);
  }
  return r.packWorld(t);
}
const bundle = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + ";return orchardRules",
)();
function salvage(rules) {
  const r = createRuntime(rules);
  let t = r.valley(names, true, false, true);
  t.voyage = true;
  for (const m of t.crew) m.guarding = true;
  while (t.journeys < 12) {
    r.stepVoyage(t);
    if (t.phase !== "travel" || t.expedition || t.travel !== 1) continue;
    for (const m of t.crew) {
      const order = (cmd) => r.issueOrder(t, m.name, cmd);
      const recipe = m.loot?.flatMap((p) => rules.loot.fittings(p)).find((f) => f.verb === "hoist");
      if (!recipe) {
        for (const p of [...(m.loot ?? [])])
          if (p.state === "stored" && p.item.level < 10) assert(order("discard " + p.id));
        continue;
      }
      const id = Number(recipe.command.split(" ")[1]);
      const spare = m.loot.find((p) => p.state === "stored" && p.id !== id);
      if (!spare) continue;
      const cmd = "salvage " + spare.id;
      const other = t.crew.find((c) => c !== m);
      assert(!r.issueOrder(t, other.name, cmd));
      assert(!order(cmd + " extra"));
      assert(!order(recipe.command));
      for (const patch of [{ booking: {} }, { readyGear: spare.id }])
        assert(!rules.loot.order(t, { ...m, ...patch }, cmd));
      for (const patch of [
        { offer: other.name },
        { state: "worn" },
        { state: "carried" },
        { item: { rarity: "glass" } },
      ])
        assert(!rules.loot.order(t, { ...m, loot: [{ ...spare, ...patch }] }, cmd));
      assert(!rules.loot.order({ ...t, expedition: {} }, m, cmd));
      assert(!rules.loot.order({ ...t, phase: "unloading" }, m, cmd));
      assert(!t.stores?.Hemp && !t.stores?.Wool);
      const before = r.packWorld(t);
      const { localClock } = require("./clock.cjs");
      const clock = localClock(names, before, null, undefined, true);
      assert.match(clock.inventory(m.name, "!stock hoist").hint, /!salvage N/);
      assert(!clock.chat(other.name, "!" + cmd));
      assert(clock.chat(m.name, "!" + cmd));
      const restored = localClock(names, clock.snapshot(), null, undefined, true);
      assert(!restored.chat(m.name, "!" + cmd));
      assert.match(restored.inventory(m.name, "!stock hoist").hint, /Hemp 4\/4.*Wool 2\/2/);
      assert(order(cmd));
      assert(!order(cmd));
      assert(!m.loot.includes(spare));
      const saved = r.packWorld(t);
      t = r.unpackWorld(before, names);
      assert(order("stash " + spare.id));
      assert(order(cmd));
      assert.equal(r.packWorld(t), saved);
      t = r.unpackWorld(saved, names);
      assert.deepEqual([t.stores.Hemp, t.stores.Wool], [4, 2]);
      assert(order(recipe.command));
      assert(order("wear " + id));
      assert.deepEqual([t.stores.Hemp, t.stores.Wool], [0, 0]);
      const copy = r.unpackWorld(r.packWorld(t), names);
      assert(
        copy.crew[m.index].loot.some(
          (p) => p.id === id && p.state === "worn" && p.item.unique === "hoist",
        ),
      );
      t = r.unpackWorld(before, names);
      const hero = () => t.crew[m.index];
      const coat = () => hero().loot.find((p) => p.id === id);
      const limit = t.tick + 4000;
      while (!hero().fighting && t.tick < limit) r.stepVoyage(t);
      assert(hero().fighting);
      const hunt = r.packWorld(t);
      for (const phase of ["landing", "boarding"]) {
        t = r.unpackWorld(hunt, names);
        while (t.phase !== phase && t.tick < limit) r.stepVoyage(t);
        assert.equal(t.phase, phase);
        assert(order("ready " + spare.id));
        assert(!order(cmd));
        assert(order("ready " + id));
        assert(order(cmd));
        assert(!order(recipe.command));
        assert(order("ready cancel"));
        const glass = hero().stash;
        assert(order(recipe.command));
        assert.equal(hero().stash, glass - 3);
        assert(!order("wear " + id));
        assert(order("ready " + id));
        assert.equal(coat().state, "stored");
        assert(!order("salvage " + id));
        const restart = r.unpackWorld(r.packWorld(t), names);
        while (hero().readyGear && t.tick < limit) {
          r.stepVoyage(t);
          r.stepVoyage(restart);
        }
        assert.equal(coat().state, "worn");
        assert.equal(coat().item.unique, "hoist");
        assert.equal(r.packWorld(t) === r.packWorld(restart), true);
      }
      return r.packWorld(copy);
    }
  }
  assert.fail("No hunting party crafted a Hoist");
}
assert.equal(salvage(require("./rules.ts")), salvage(bundle));
assert.equal(check(require("./rules.ts")), check(bundle));
assert.equal(bind(require("./rules.ts")), bind(bundle));
assert.equal(starch(require("./rules.ts")), starch(bundle));
console.log("Hoist rescued a scout and Bindweed delayed a charge in both builds.");

function reel(rules) {
  const r = createRuntime(rules);
  const name = "xXxKittyKatxXx";
  let t = r.valley(names, true);
  t.voyage = true;
  const advance = (end) => {
    while (t.tick < end) r.stepVoyage(t);
  };
  const owner = () => t.crew.find((m) => m.name === name);
  const piece = (id) => owner().loot.find((p) => p.id === id);
  const order = (cmd) => r.issueOrder(t, name, cmd);
  const craft = "reel 45 keep 1";
  advance(32400);
  const start = r.packWorld(t);
  const advice = () => r.inventory(owner(), false, "!item 54", t).help;
  assert.match(advice(), /!reel 54 keep 1.*!stock reel/);
  assert.doesNotMatch(advice(), /keep 2|or 2/);
  assert.equal(r.packWorld(t), start);
  assert(order("give 54 quietkoala"));
  assert.doesNotMatch(advice(), /!reel/);
  t = r.unpackWorld(start, names);
  assert.match(
    rules.loot.inventory(owner(), false, "!stock reel", t).hint,
    /Tin 24\/4.*Flax 39\/6/,
  );
  assert.deepEqual(
    rules.loot.fittings(piece(54)).map((x) => x.command),
    ["reel 54 keep 1"],
  );
  for (const bad of ["reel 45 keep 2", "reel 31 keep 1", "reel 54 keep 2", "reel 20 keep 1"])
    assert(!order(bad));
  assert.equal(r.packWorld(t), start);
  for (const patch of [{ Tin: 3 }, { Flax: 5 }, { glass: 2 }]) {
    if (patch.glass) owner().stash = 2;
    else Object.assign(t.stores, patch);
    const before = r.packWorld(t);
    assert(!order(craft));
    assert.equal(r.packWorld(t), before);
    t = r.unpackWorld(start, names);
  }
  const [resist, damage] = piece(45).item.lines;
  const reversed = structuredClone(piece(45));
  reversed.item.lines.reverse();
  assert.deepEqual(
    rules.loot.fittings(reversed).map((x) => x.command),
    ["reel 45 keep 2"],
  );
  assert(order(craft));
  assert(!order(craft));
  assert.deepEqual([owner().stash, t.stores.Tin, t.stores.Flax], [6, 20, 33]);
  assert.deepEqual(piece(45).item.lines, [resist]);
  assert.match(rules.loot.inventory(owner(), false, "!item 45", t).help, /Field reel.*14 ticks/);
  assert.equal(piece(45).item.base, "field_reel");
  assert.equal(require("../packages/sim/src/items.ts").readItem(piece(45).item), null);
  const made = r.packWorld(t);
  piece(45).item.lines = [damage];
  assert.throws(() => r.unpackWorld(r.packWorld(t), names));
  t = r.unpackWorld(made, names);
  assert(order("give 45 quietkoala"));
  assert(r.issueOrder(t, "quietkoala", "accept 45"));
  assert(r.issueOrder(t, "quietkoala", "wear 45"));
  assert.equal(
    rules.loot.gatherTicks(
      r.unpackWorld(r.packWorld(t), names).crew.find((m) => m.name === "quietkoala"),
    ),
    14,
  );
  t = r.unpackWorld(made, names);
  assert(order("wear 31"));
  const charm = r.packWorld(t);
  const hit = rules.loot.resolveHit(owner(), undefined, 10);
  assert(hit.chance > 0);
  assert(order("wear 45"));
  assert.deepEqual(rules.loot.resolveHit(owner(), undefined, 10), hit);
  assert.deepEqual(
    rules.loot.resolveHit({ ...owner(), loot: owner().loot.slice().reverse() }, undefined, 10),
    hit,
  );
  assert(order("reel 54 keep 1"));
  assert(order("wear 54"));
  assert.deepEqual(
    [31, 45, 54].map((id) => piece(id).state),
    ["worn", "stored", "worn"],
  );
  piece(45).state = "worn";
  assert.throws(() => r.unpackWorld(r.packWorld(t), names), /Duplicate equipment slot/);
  for (const use of [false, true]) {
    t = r.unpackWorld(charm, names);
    if (use) assert(order("wear 45"));
    advance(39220);
    const scout = () => t.expedition.crew[owner().index];
    assert.equal(scout().state, "gather");
    const mid = r.packWorld(t);
    const frame = r.packWorld(t, true);
    assert.equal(r.packWorld(r.unpackWorld(frame, names, [], true), true), frame);
    const arrival = use ? 40144 : 40156;
    advance(arrival);
    const end = r.packWorld(t);
    t = r.unpackWorld(mid, names);
    advance(use ? 39227 : 39239);
    assert.equal(scout().state, "back");
    advance(arrival - 1);
    assert.equal(scout().saved, 0);
    advance(arrival);
    assert.equal(scout().saved, 11);
    assert.equal(r.packWorld(t), end);
  }
  return made;
}
assert.equal(reel(require("./rules.ts")), reel(bundle));
console.log("Field reel and charm banked 11 Quartz twelve ticks earlier in both builds");

function kestrel(rules) {
  const r = createRuntime(rules),
    l = rules.loot,
    who = "joshyboy88";
  let t = r.valley(names, true);
  t.voyage = true;
  for (const m of t.crew) assert(r.programs.edit(m, "else style bow"));
  const advance = (api, city, at) => {
    while (city.tick < at) api.stepVoyage(city);
  };
  advance(r, t, 32400);
  const owner = () => t.crew[8],
    bow = () => owner().loot.find((p) => p.id === 53);
  const cmd = "fletch 53 keep 2",
    order = (text) => r.issueOrder(t, who, text);
  const keep = bow().item.lines[1],
    before = r.packWorld(t),
    paid = t.setGlass;
  const clock = require("./clock.cjs").localClock(names, before, null, undefined, true);
  assert.match(clock.inventory(who, "!item 53").help, /!fletch 53 keep 1.*!stock fletch/);
  assert.match(clock.inventory(who, "!stock fletch").hint, /Kestrel.*Flax 54\/4.*Salt 72\/6/);
  for (const bad of ["fletch 53 keep 3", "bind 53 keep 2", "fletch 053 keep 2", "fletch 32 keep 1"])
    assert(!order(bad));
  for (const stores of [
    { Flax: 3, Salt: 6 },
    { Flax: 4, Salt: 5 },
  ])
    assert(!l.rig({ ...t, stores }, owner(), cmd));
  assert(!l.rig(t, { ...owner(), stash: 2 }, cmd));
  assert(!l.rig({ ...t, expedition: {} }, owner(), cmd));
  assert(!l.fittings({ ...bow(), state: "worn" }).length);
  assert(!l.fittings({ ...bow(), offer: "quietkoala" }).length);
  assert.equal(r.packWorld(t), before);
  assert(order(cmd));
  assert(!order(cmd));
  assert(clock.chat(who, "!" + cmd));
  assert.match(clock.inventory(who, "!item 53").help, /Kestrel.*another fighter/);
  assert.deepEqual(
    [owner().stash, t.setGlass, t.stores.Flax, t.stores.Salt],
    [4, paid + 3, 50, 66],
  );
  assert.deepEqual(bow().item.lines, [keep]);
  const made = r.packWorld(t);
  assert.equal(clock.snapshot(), made);
  bow().item.base = "thorn_switch";
  assert.throws(() => r.unpackWorld(r.packWorld(t), names));
  t = r.unpackWorld(made, names);
  assert(order("give 53 quietkoala"));
  assert(r.issueOrder(t, "quietkoala", "accept 53"));
  assert(
    r
      .unpackWorld(r.packWorld(t), names)
      .crew.find((m) => m.name === "quietkoala")
      .loot.some((p) => p.id === 53 && p.item.unique === "kestrel"),
  );
  t = r.unpackWorld(made, names);
  assert(order("wear 53"));
  for (const i of [0, 8]) assert(r.programs.edit(t.crew[i], "else site lead"));
  advance(r, t, 38844);
  const start = r.packWorld(t);
  const plain = createRuntime({ ...rules, loot: { ...l, cover: () => 0 } });
  for (const api of [r, plain]) {
    const city = api.unpackWorld(start, names);
    api.stepVoyage(city);
    const field = city.expedition,
      archer = field.crew[8],
      target = archer.site.target;
    assert.equal(field.tick, 872);
    assert.equal(l.cover(archer, target), 6);
    for (const other of [null, archer, { ...target, state: "back" }, { ...target, site: {} }])
      assert.equal(l.cover(archer, other), 0);
    assert.equal(l.cover({ ...archer, style: "Sword" }, target), 0);
    assert.equal(l.cover({ ...archer, loot: [] }, target), 0);
    assert.equal(field.shots.find((shot) => shot.shooter === who).damage, api === plain ? 5 : 11);
    const saved = api.packWorld(city),
      copy = api.unpackWorld(saved, names);
    for (const game of [city, copy]) {
      advance(api, game, 38848);
      assert.equal(game.expedition.crew[8].site.hp, api === plain ? 5 : 0);
      advance(api, game, 38862);
      assert.equal(game.expedition.crew[8].site.fall, api === plain ? 889 : 875);
    }
    assert.equal(api.packWorld(city), api.packWorld(copy));
    const recalled = api.unpackWorld(saved, names);
    assert(api.fieldCommand(recalled.expedition, target.name, "recall", recalled));
    advance(api, recalled, 38848);
    assert.equal(recalled.expedition.crew[8].site.hp, api === plain ? 5 : 0);
  }
  return start;
}
assert.equal(kestrel(require("./rules.ts")), kestrel(bundle));
console.log("Kestrel cover held through recall and reload in both builds");
