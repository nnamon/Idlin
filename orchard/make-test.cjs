const assert = require("node:assert/strict");
const fs = require("node:fs");
const native = require("./runtime.cjs");
const { names } = require("./crew.cjs").readCrew();
function check(rules) {
  const r = native.createRuntime(rules),
    p = r.programs;
  function run(roster = names) {
    const t = r.valley(roster, true);
    t.voyage = true;
    const advance = (at) => {
      while (t.tick < at) r.stepVoyage(t);
      assert.equal(t.tick, at);
    };
    const edit = (index, order) => assert(p.edit(t.crew[index], order), order);
    const last = (i) => p.inspect(t.crew[i], "make").last;
    function resume(at) {
      advance(at);
      const save = r.packWorld(t);
      const copy = r.unpackWorld(save, roster);
      assert.equal(r.packWorld(copy), save);
      r.stepVoyage(t);
      r.stepVoyage(copy);
      assert.equal(r.packWorld(t), r.packWorld(copy));
      const frame = r.packWorld(t, true);
      assert.equal(frame, r.packWorld(copy, true));
      assert.doesNotMatch(frame, /"plans"|weave if|glass if|"applied"/);
    }
    return { t, advance, edit, resume, last };
  }
  const maker = {};
  for (const bad of [
    "rule make glass if hp>0",
    "rule make bank if iron==1",
    "rule make glass if iron>10000",
    "else make kiln",
  ])
    assert(!p.edit(maker, bad));
  for (let i = 0; i < 530; i++) {
    assert(p.edit(maker, "rule make weave if orders>" + i));
    assert(p.edit(maker, "clear make"));
  }
  for (let i = 0; i < 4; i++) assert(p.edit(maker, "rule make weave if orders>" + i));
  assert(!p.edit(maker, "rule make glass if iron>0"));
  assert(p.edit(maker, "else make glass"));
  assert.equal(p.decide(maker, "make", 1, { orders: 0, iron: 1, held: 0 }), "glass");
  assert.equal(p.inspect(maker, "make").last.rule, 5);
  for (const volunteer of [false, true]) {
    const { t, advance, edit, resume, last } = run();
    advance(4935);
    assert(r.issueOrder(t, "quietkoala", "laurel"));
    edit(10, "else bench bank");
    if (volunteer) edit(9, "rule make weave if orders>0");
    resume(6462);
    const owner = t.crew[11],
      weaver = t.crew[volunteer ? 9 : 10];
    assert.equal(owner.loomOrder.maker, weaver.name);
    if (volunteer) {
      assert.deepEqual(last(9), { rule: 1, action: "weave", at: 6463, applied: "weave" });
      edit(9, "clear make");
      edit(9, "else make glass");
    }
    resume(6463);
    resume(6718);
    const item = owner.loot.find((x) => x.item.base === "laurel");
    assert.equal(item.item.maker, weaver.name);
    assert.equal(item.state, "worn");
    if (volunteer) {
      assert(!last(9));
      advance(8085);
      assert.equal(last(9).at, 8085);
    }
  }
  const demo = (n) => Array.from({ length: n }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
  function stocked(roster) {
    const game = run(roster);
    game.advance(1700);
    game.t.iron = game.t.oil = 10;
    // Edit after the first departure so the volunteer takes the next shift.
    game.advance(roster.length === 64 ? 2200 : 2000);
    for (const m of game.t.crew) m.preference = -1;
    return game;
  }
  for (const [roster, at, who] of [
    [names, 6233, 9],
    [demo(64), 7161, 9],
    [demo(1), 8217, 0],
  ]) {
    const { t, edit, advance, resume, last } = stocked(roster);
    edit(who, "rule make glass if iron>=1");
    resume(at - 1);
    assert.equal(t.kiln.maker, t.crew[who]);
    assert.equal(last(who).at, at);
    assert.equal(last(who).applied, "glass");
    const { oil, iron, cast } = t.kiln;
    for (const due of [oil, iron, cast]) {
      advance(at + due);
      const [stock, metal, city, stash] = [t.oil, t.iron, t.glass, t.crew[who].stash];
      resume(at + due);
      if (due === oil) assert.equal(t.oil, stock - 2);
      if (due === iron) assert.equal(t.iron, metal - 1);
      if (due === cast) {
        assert.equal(t.glass, city + 1);
        assert.equal(t.crew[who].stash, stash + 1);
      }
    }
    if (roster === names) {
      advance(7832);
      assert.equal(t.crew[who].stash, 1);
      assert(!t.crew[who].harness);
      resume(7832);
      assert.equal(t.crew[who].stash, 0);
      assert(t.crew[who].harness);
    }
  }
  for (const held of ["stock", "bench", "occupied"]) {
    const game = stocked(names);
    game.advance(6232);
    const index = held === "bench" ? 0 : 9;
    game.edit(index, "else make glass");
    if (held === "stock") game.t.oil = 0;
    if (held === "occupied") game.edit(1, "else make glass");
    game.resume(6232);
    assert.equal(game.last(index).applied, "default");
    if (held === "stock") assert(!game.t.kiln);
    if (held === "occupied") assert.equal(game.t.kiln.maker, game.t.crew[1]);
    if (held === "bench") assert(game.t.crew[0].booking);
  }
  // Without a caster, the volunteer can weave. The default caster
  // would hand the volunteer the hawk or a glass loan instead.
  for (const loan of [false, true]) {
    const game = run();
    const crew = game.t.crew;
    game.advance(5);
    for (const name of ["SirNapsAlot", "xXxKittyKatxXx"])
      for (let i = 0; i < 2; i++) assert(r.issueOrder(game.t, name, "duty"));
    game.advance(8221);
    assert(r.issueOrder(game.t, "LuckyLuka_", "laurel"));
    if (loan) {
      for (const client of crew.slice(0, 2))
        Object.assign(client, { preference: -1, requestFit: true });
      rules.glass.fit(game.t, crew[10], 3, true);
      crew[10].lend = true;
    }
    const index = loan ? 1 : 13;
    game.edit(index, "rule make weave if orders>0");
    game.edit(index, "rule make glass if held<3");
    game.resume(8221);
    assert.deepEqual(game.last(index), { rule: 2, action: "glass", applied: "glass", at: 8222 });
    assert.equal(game.t.kiln.maker, crew[index]);
    if (loan) assert.equal(game.t.commission.client, crew[0]);
    else assert.equal(game.t.hawk.keeper, crew[3]);
    game.resume(8222);
  }
  const { t, advance, edit, last, resume } = stocked(names);
  for (const m of t.crew) edit(m.index, "else bench bank");
  advance(4935);
  assert(r.issueOrder(t, "quietkoala", "laurel"));
  for (const i of [9, 11]) {
    edit(i, "rule make weave if orders>0");
    edit(i, "rule make glass if held<3");
  }
  resume(6232);
  assert.equal(t.crew[11].loomOrder.maker, t.crew[11].name);
  assert.equal(t.kiln.maker, t.crew[9]);
  assert.deepEqual(last(9), { rule: 2, action: "glass", applied: "glass", at: 6233 });
  assert.equal(last(11).applied, "weave");
  const saved = JSON.parse(r.packWorld(t));
  saved.town.crew[9].plans.find((plan) => plan.context === "make").last.applied = "stay";
  assert.throws(() => r.unpackWorld(JSON.stringify(saved), names), /Invalid Tactics trace/);
  return r.packWorld(t);
}
const bundled = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();
assert.equal(check(require("./rules.ts")), check(bundled));
console.log(
  "Workshop volunteers, contested shifts, late edits and handoffs matched in both builds",
);
