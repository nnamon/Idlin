const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createRuntime } = require("./runtime.cjs");
const { names } = require("./crew.cjs").readCrew();

function check(rules) {
  const r = createRuntime(rules),
    p = r.programs;
  assert.match(p.help("style").help, /drill.*Sword/i);
  {
    const escort = {};
    for (const row of [
      "bow if destination==1",
      "musket if friends>5",
      "briar if level>2",
      "sword if drill==1",
    ])
      assert(p.edit(escort, "rule style " + row));
    assert(p.edit(escort, "else style match"));
    const site = { engine: "sower", hits: 0, hp: 12 };
    const scout = { site, index: 0, style: "Bow", state: "out" };
    const companion = { ...scout, index: 1 };
    const trip = { crew: [escort, {}], tick: 10, journeys: 30 };
    const pick = (...others) => {
      scout.style = "Bow";
      rules.styles.basin(trip, [scout, ...others], [scout]);
      return [scout.style, escort.plans[0].last.rule];
    };
    assert.deepEqual(pick(), ["Bow", 0]);
    assert.deepEqual(pick({ ...companion, state: "back" }), ["Bow", 0]);
    assert.deepEqual(pick({ ...companion, site: { ...site } }), ["Bow", 0]);
    assert.deepEqual(pick(companion), ["Sword", 4]);
    site.hits = 2;
    assert.deepEqual(pick(companion), ["Bow", 0]);
    site.hits = 0;
    trip.journeys = 24;
    assert.deepEqual(pick(companion), ["Bow", 0]);
    assert(p.edit(escort, "else style briar"));
    assert.deepEqual(pick(companion), ["Briar", 5]);
    rules.styles.trail(escort, 11, 3, 2);
    assert.equal(escort.basinStyle, "Briar");
  }
  {
    const owner = {};
    assert.match(p.help("style").help, /reaper.*Musket/i);
    assert(p.edit(owner, "rule style musket if reaper==1"));
    assert(p.edit(owner, "else style bow"));
    const site = { engine: "reaper", hp: 1, hits: 0 };
    const scout = { site, index: 0, state: "out", style: "Sword" };
    const trip = { crew: [owner], tick: 10, journeys: 30 };
    const pick = (...others) => {
      rules.styles.basin(trip, [scout, ...others], [scout]);
      return scout.style;
    };
    assert.equal(pick(), "Bow");
    trip.journeys = 36;
    assert.equal(pick(), "Musket");
    assert.equal(pick({ ...scout, state: "fight" }), "Bow");
    assert.equal(pick({ ...scout, state: "back" }), "Musket");
    site.hp = 0;
    assert.equal(pick(), "Bow");
    site.hp = 10;
    site.engine = "sower";
    assert.equal(pick(), "Bow");
    rules.styles.trail(owner, 11, 1, 1);
    assert.equal(owner.basinStyle, "Bow");
  }
  {
    const advice = p.help("style");
    assert.match(advice.help, /sweep=Opal/i);
    assert((advice.help + " " + advice.example).length <= 280, advice.help + " " + advice.example);
    const site = { springDrake: true, hp: 1 };
    const crew = [0, 1].map((index) => ({ index, site, state: "out", style: "Sword" }));
    const trip = { crew: [{}, {}], tick: 10, journeys: 42 };
    for (const owner of trip.crew) {
      assert(p.edit(owner, "rule style musket if sweep==2"));
      assert(p.edit(owner, "rule style bow if sweep==1"));
      assert(p.edit(owner, "else style briar"));
    }
    const pick = (...leaving) => {
      rules.styles.basin(trip, crew, leaving);
      return crew.map((m) => m.style);
    };
    const [a, b] = crew;
    assert.deepEqual(pick(b, a), ["Bow", "Musket"]);
    assert.deepEqual(pick(a, b), ["Bow", "Musket"]);
    b.state = "fight";
    assert.equal(pick(a)[0], "Musket");
    for (const state of ["back", "fallen", "home"]) {
      b.state = state;
      assert.equal(pick(a)[0], "Bow");
    }
    trip.journeys = 41;
    assert.equal(pick(a)[0], "Briar");
    trip.journeys = 42;
    site.hp = 0;
    assert.equal(pick(a)[0], "Briar");
    site.hp = 1;
    site.springDrake = false;
    assert.equal(pick(a)[0], "Briar");
    rules.styles.trail(trip.crew[0], 11, 3, 2);
    assert.equal(trip.crew[0].basinStyle, "Briar");
  }
  {
    const advice = p.help("packs");
    assert.match(p.help("style").help, /!help packs/);
    assert((advice.help + " " + advice.example).length <= 280);
    assert.match(advice.help, /bow if rare==1/);
    const runner = { role: 5, direction: 1, progress: 0, load: 0, hold: 0 };
    assert(p.edit(runner, "rule style bow if rare==1"));
    assert(p.edit(runner, "rule style sword if rare==0"));
    assert(p.edit(runner, "else style briar"));
    rules.styles.trail(runner, 1, 1, 9, r.newPacks(2, 2, 9)[0]);
    assert.equal(runner.basinStyle, "Sword");
    const packs = r.newPacks(2, 2, 10);
    assert.equal(packs[0].flankers.length, 4);
    rules.styles.reopen({ crew: [runner], packs, tick: 2 });
    assert.equal(runner.basinStyle, "Bow");
    runner.progress = 30;
    rules.styles.reopen({ crew: [runner], packs: r.newPacks(2, 2, 3), tick: 3 });
    assert.equal(runner.basinStyle, "Bow");
    const fieldScout = { site: { engine: "reaper", hp: 10 }, state: "out", style: "Bow", index: 0 };
    rules.styles.basin({ crew: [runner], tick: 4, journeys: 0 }, [fieldScout], [fieldScout]);
    assert.equal(fieldScout.style, "Sword");
    const groups = [
      ["haste", r.newPacks(0, 0, 2)[0]],
      ["nova", r.newPacks(1)[0]],
      ["brood", r.newPacks(2)[2]],
      ["drones", r.newPacks(2)[0]],
      ["ward", r.newPacks(3)[2]],
      ["thorns", r.newPacks(3)[0]],
      ["carts", r.newPacks(4)[0]],
      ["ward", r.newPacks(4)[2]],
      ["leech", r.newPacks(5)[2]],
    ];
    for (const [key, pack] of groups) {
      assert(advice.help.includes(key));
      const owner = {};
      assert(p.edit(owner, "rule style musket if " + key + "==1"));
      assert(p.edit(owner, "else style bow"));
      for (const [other, foe] of groups) {
        rules.styles.trail(owner, 11, 1, 2, foe);
        assert.equal(owner.basinStyle, key === other ? "Musket" : "Bow");
      }
      const spent = structuredClone(pack);
      for (const m of spent.flankers ?? spent.spirits) m.health = 0;
      rules.styles.trail(owner, 12, 1, 2, spent);
      assert.equal(owner.basinStyle, "Bow");
      const scout = { site: { engine: "reaper", hp: 10 }, state: "out", style: "Sword", index: 0 };
      rules.styles.basin({ crew: [owner], tick: 13, journeys: 36 }, [scout], [scout]);
      assert.equal(scout.style, "Bow");
    }
    const trip = r.valley(names, true);
    trip.voyage = true;
    for (const member of trip.crew) {
      assert(p.edit(member, advice.example.slice(1)));
      assert(p.edit(member, "rule style bow if destination==1"));
      assert(p.edit(member, "else style sword"));
    }
    while (trip.tick < 5200) r.stepVoyage(trip);
    const bytes = r.packWorld(trip);
    const old = JSON.parse(bytes);
    const ridge = old.town.ahead[0];
    delete ridge.flankers;
    delete ridge.nova;
    ridge.health += 12;
    const prior = r.unpackWorld(JSON.stringify(old), names);
    const restored = r.unpackWorld(bytes, names);
    for (const t of [trip, restored, prior]) {
      while (t.tick < 5832) r.stepVoyage(t);
      const hunters = t.crew.filter((m) => m.role === 5);
      assert(hunters.length > 0);
      for (const hunter of hunters) {
        assert.equal(hunter.basinStyle, t === prior ? "Bow" : "Musket");
        assert.equal(p.inspect(hunter, "style").last.rule, t === prior ? 2 : 1);
      }
      assert.doesNotMatch(r.packWorld(t, true), /nova==|"plans"|"applied"/);
    }
    assert.equal(r.packWorld(restored), r.packWorld(trip));
    assert(rules.frost.shattered(trip.packs[0]));
  }
  const bad = {};
  for (const text of [
    "rule style blade if level>0",
    "rule style bow if ticks<1",
    "rule style match if friends>10000",
    "else style axe",
  ])
    assert(!p.edit(bad, text));
  for (let i = 0; i < 4; i++) assert(p.edit(bad, "rule style bow if friends>" + i));
  assert(!p.edit(bad, "rule style match if level>0"));
  function run(roster = names, save) {
    const t = save ? r.unpackWorld(save, roster) : r.valley(roster, true);
    t.voyage = true;
    function advance(at) {
      while (t.tick < at) r.stepVoyage(t);
      assert.equal(t.tick, at);
    }
    function resume(at) {
      advance(at);
      const bytes = r.packWorld(t),
        copy = r.unpackWorld(bytes, roster);
      assert.equal(r.packWorld(copy), bytes);
      assert.doesNotMatch(r.packWorld(t, true), /"plans"|"applied"|destination==|match if/);
      r.stepVoyage(copy);
      r.stepVoyage(t);
      assert.equal(r.packWorld(t), r.packWorld(copy));
    }
    const edit = (i, row) => assert(p.edit(t.crew[i], row), row);
    const last = (i) => p.inspect(t.crew[i], "style").last;
    return { t, advance, resume, edit, last };
  }
  {
    const party = run();
    const hunters = party.t.crew.filter((m) => m.role === 5);
    assert.equal(hunters.length, 2);
    for (const m of hunters) party.edit(m.index, "rule style musket if haste==1");
    const other = party.t.crew.find((m) => m.role === 7);
    party.edit(other.index, "else style briar");
    party.advance(556);
    for (const m of hunters) assert(!party.last(m.index));
    party.advance(1295);
    const before = r.packWorld(party.t);
    const alone = run(names, before);
    const [first, second] = hunters.map((m) => m.index);
    alone.edit(first, "rule style bow if friends==0");
    alone.edit(first, "move style 2 1");
    Object.assign(alone.t.crew[second], { direction: -1, load: 1, progress: 100 });
    alone.advance(1296);
    assert.equal(alone.t.crew[first].basinStyle, "Bow");
    assert(!alone.last(second));
    party.resume(1295);
    assert(!party.last(other.index));
    assert.equal(other.basinStyle, undefined);
    for (const m of hunters) {
      assert.equal(m.basinStyle, "Musket");
      assert.deepEqual(party.last(m.index), {
        at: 1296,
        action: "musket",
        applied: "musket",
        rule: 1,
      });
    }
    const manual = run(names, r.packWorld(party.t));
    assert(r.issueOrder(manual.t, hunters[0].name, "bow"));
    manual.resume(1300);
    manual.advance(1470);
    assert.equal(manual.t.crew[first].basinStyle, "Bow");
    assert.equal(manual.last(first).at, 1296);
    party.resume(1450);
    party.advance(1805);
    assert(party.t.packs[0].spent);
    assert.equal(party.t.packs[0].flankers[0].cast, undefined);
    assert.doesNotMatch(r.packWorld(party.t, true), /haste==|"plans"|"applied"/);
  }
  {
    const roster = Array.from({ length: 100 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
    const city = r.valley(roster, true);
    city.voyage = true;
    for (const m of city.crew) {
      assert(p.edit(m, "rule style bow if rare==1"));
      assert(p.edit(m, "else style sword"));
    }
    while (city.tick < 5200) r.stepVoyage(city);
    const copy = r.unpackWorld(r.packWorld(city), roster);
    assert.doesNotMatch(r.packWorld(copy, true), /rare==1/);
    while (copy.tick < 5433) r.stepVoyage(copy);
    const den = copy.packs[2];
    assert.equal(den.flankers.length, 6);
    assert(rules.frost.shockwave(den));
    assert.equal(copy.tick, den.entry + rules.frost.shockDelay);
    const party = copy.crew.filter((m) => m.role === 7 && m.fighting);
    assert(party.length > 0);
    assert(party.every((m) => m.basinStyle === "Bow" && m.knock !== copy.tick));
  }
  const base = run();
  base.advance(20070);
  const before = r.packWorld(base.t),
    kitty = base.t.crew[13].name;
  const trial = () => run(names, before);
  const auto = trial(),
    manual = trial(),
    sword = trial();
  for (const { t } of [auto, manual, sword]) assert(r.issueOrder(t, kitty, "wear 39"));
  auto.edit(13, "rule style match if level==8");
  auto.resume(20499);
  assert.deepEqual(auto.last(13), { at: 20500, action: "match", applied: "bow", rule: 1 });
  auto.resume(20500);
  manual.advance(20702);
  assert(r.issueOrder(manual.t, kitty, "bow"));
  const override = run(names, r.packWorld(auto.t));
  override.advance(20702);
  assert(r.issueOrder(override.t, kitty, "sword"));
  auto.edit(13, "clear style");
  auto.edit(13, "else style musket");
  auto.resume(21013);
  assert.equal(auto.t.crew[13].basinStyle, "Bow");
  assert(!r.issueOrder(auto.t, kitty, "sword"));
  for (const at of [21015, 21016, 21038, 21039]) {
    auto.advance(at);
    manual.advance(at);
    assert.equal(r.packWorld(auto.t, true), r.packWorld(manual.t, true));
    assert.equal(auto.t.packs[2].health <= 0, at === 21039);
    if (at === 21016) assert.equal(auto.t.crew[13].contact, at);
  }
  for (const at of [21033, 21048, 21049]) {
    sword.advance(at);
    override.advance(at);
    assert.equal(r.packWorld(override.t, true), r.packWorld(sword.t, true));
    assert.equal(sword.t.packs[2].health <= 0, at === 21049);
    if (at === 21033) assert.equal(sword.t.crew[13].contact, at);
  }
  for (const mode of ["stored", "offered", "accepted"]) {
    const { t, edit, last, advance } = trial();
    const recipient = t.crew[8].name;
    if (mode !== "stored") assert(r.issueOrder(t, kitty, "give 39 " + recipient));
    if (mode === "accepted") {
      assert(r.issueOrder(t, recipient, "accept 39"));
      assert(r.issueOrder(t, recipient, "wear 39"));
    }
    for (const i of [8, 13]) {
      edit(i, "rule style match if level>=0");
      edit(i, "rule style briar if level==0");
    }
    advance(20500);
    assert.equal(last(13).applied, "briar");
    assert.equal(last(8).applied, mode === "accepted" ? "bow" : "briar");
  }
  const basin = run(),
    direct = run();
  basin.advance(2283);
  basin.edit(2, "rule style bow if destination==0");
  basin.resume(2283);
  direct.advance(2284);
  assert(r.fieldCommand(direct.t.expedition, names[5], "bow", direct.t));
  basin.resume(2284);
  basin.resume(2545);
  for (const at of [2547, 2548, 3023, 4935]) {
    basin.advance(at);
    direct.advance(at);
    assert.equal(r.packWorld(basin.t, true), r.packWorld(direct.t, true));
    if (at === 2548) assert.equal(basin.t.expedition.crew[2].site.hp, 9);
    if (at === 3023) assert.equal(basin.last(2).at, at);
  }
  assert.equal(basin.t.crew[2].basinStyle, "Bow");
  // A recovered scout can leave camp before settlement removes the lost
  // weapon from the owner's bag.
  const twenty = names.concat(["A", "B", "C", "D", "E"]);
  const trip = run(twenty);
  trip.advance(5000);
  const hunter = trip.t.crew.find((m) => m.name === "joshyboy88");
  assert(r.issueOrder(trip.t, hunter.name, "wear 4"));
  while (!trip.t.expedition && trip.t.tick < 14788) r.stepVoyage(trip.t);
  for (const ally of trip.t.expedition.crew) r.basinOrder(ally, null);
  for (const order of ["bow", "gather Opal", "push"])
    assert(r.fieldCommand(trip.t.expedition, hunter.name, order, trip.t), order);
  trip.edit(hunter.index, "rule style match if level>=1");
  trip.edit(hunter.index, "rule style musket if level>0");
  trip.edit(hunter.index, "rule style match if level==0");
  trip.edit(hunter.index, "else style briar");
  trip.advance(14788);
  const camp = r.packWorld(trip.t);
  for (const attempt of [trip, run(twenty, camp)]) {
    const scout = attempt.t.expedition.crew[hunter.index];
    assert.equal(scout.state, "home");
    assert.equal(scout.lostKit["#4 short blade"], 1);
    assert.equal(rules.loot.weapon(attempt.t.crew[hunter.index]).id, 4);
    assert.equal(rules.loot.weapon(scout), undefined);
    assert(r.fieldCommand(attempt.t.expedition, hunter.name, "gather Bog oak", attempt.t));
    assert.equal(scout.style, "Briar");
    assert.equal(attempt.last(hunter.index).applied, "briar");
  }
  const group = run();
  group.advance(2283);
  for (const i of [0, 14]) {
    group.edit(i, "else site silver");
    group.edit(i, "rule style musket if friends>0");
  }
  group.advance(2284);
  for (const i of [0, 14]) assert.equal(group.last(i).applied, "musket");
  group.edit(0, "else style briar");
  const field = group.t.expedition,
    who = group.t.crew[0].name;
  assert(r.fieldCommand(field, who, "recall", group.t));
  assert(r.fieldCommand(field, who, "gather Opal", group.t));
  assert.equal(field.crew[0].style, "Briar");
  assert(r.fieldCommand(field, who, "sword", group.t));
  assert.equal(field.crew[0].style, "Sword");
  const solo = run(["Solo"]);
  solo.advance(100);
  solo.edit(0, "rule style bow if friends==0");
  while (!solo.t.expedition && solo.t.tick < 5000) r.stepVoyage(solo.t);
  assert.equal(solo.last(0).applied, "bow");
  const crowd = run(Array.from({ length: 64 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0")));
  crowd.advance(4550);
  for (const m of crowd.t.crew) crowd.edit(m.index, "rule style bow if destination==3");
  crowd.resume(4838);
  for (const m of crowd.t.crew) {
    if (m.role === 7) assert.equal(crowd.last(m.index).applied, "bow");
    else if (m.role === 5) assert.equal(crowd.last(m.index).action, "default");
    else assert.equal(crowd.last(m.index), undefined);
  }
  crowd.resume(5360);
  crowd.advance(5396);
  assert.equal(crowd.t.crew[9].direction, -1);
  return r.packWorld(crowd.t);
}
const bundled = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();
assert.equal(check(require("./rules.ts")), check(bundled));
console.log("Trail and Basin style decisions matched manual orders and resumed in both builds");
