const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const native = require("./runtime.cjs");
const { readCrew } = require("./crew.cjs");
const { orderInput } = require("./input.cjs");
const { openVoyage } = require("./clock.cjs");
const bundled = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();
const names = Array.from({ length: 64 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
const orders = [
  "rule hunt stay if friends>=0",
  "rule hunt leave if ticks>0",
  "rule bench bank if glass>=1",
  "rule bench fit if glass>0",
  "rule site silver if ticks>0",
  "rule site iron if saved==0",
  "rule hurt return if hp<5",
  "rule job third if parts>=0",
  "rule job quay if fuel>=0",
  "else work forge",
];
function voyage(r, reverse) {
  const { programs: p } = r;
  let t = r.valley(names, true);
  t.voyage = true;
  r.stepVoyage(t);
  const citizen = () => t.crew[52];
  assert.equal(citizen().name, "Demo53");
  for (const order of orders) assert.ok(p.edit(citizen(), order), order);
  if (reverse)
    for (const c of ["hunt", "bench", "site", "job"])
      assert.ok(p.edit(citizen(), "move " + c + " 2 1"));
  const inspect = (c) => p.inspect(citizen(), c).last;
  // Keep a conflicting single order through a restart before the first hunt.
  const single = reverse ? "second" : "first";
  assert.ok(r.issueOrder(t, citizen().name, "hunt " + single));
  const before = r.packWorld(t);
  for (const bad of [
    "move hunt 2 3",
    "else hunt forge",
    "remove hunt 0",
    "rule job forge if hp>1",
    "set hunt 1 10000",
    "rule site mill if saved>0",
    "rule hunt stay if friends>=0\notherwise -> idle",
    "rule job first if fuel>0 -> idle",
    "rule site tin if saved>-1",
    "else __proto__ default",
    "clear unknown",
  ]) {
    assert.equal(p.edit(citizen(), bad), false, bad);
    assert.equal(r.packWorld(t), before);
  }
  for (const damage of [
    (m) => m.plans.push(m.plans[0]),
    (m) => (m.plans[0].rows[0] = "stay if friends>0\notherwise -> idle"),
    (m) => (m.plans[0].fallback = "bogus"),
    (m) => (m.plans[0].last = { rule: 0, action: "stay", at: 1 }),
    (m) => (m.plans[0].rows = new Array(5).fill("stay if friends>0")),
  ]) {
    const broken = r.unpackWorld(before, names);
    damage(broken.crew[52]);
    assert.throws(() => r.unpackWorld(r.packWorld(broken), names));
  }
  const control = r.unpackWorld(before, names);
  assert.equal(control.crew[52].huntPlan, single);
  for (const tick of [1120, 2150, 2400, 5250]) {
    while (t.tick < tick) {
      r.stepVoyage(t);
      r.stepVoyage(control);
    }
    const save = r.packWorld(t);
    assert.equal(save, r.packWorld(control));
    const frame = r.packWorld(t, true);
    assert.ok(!frame.includes('"plans"') && !frame.includes("friends>=0"));
    r.unpackWorld(frame, names, [], true);
    t = r.unpackWorld(save, names);
    assert.equal(r.packWorld(t), save);
    if (tick === 1120) {
      assert.equal(inspect("hunt").applied, reverse ? "leave" : "stay");
      assert.equal(citizen().stash, reverse ? 1 : 2);
    }
    if (tick === 2150) {
      assert.equal(!!citizen().booking, reverse);
      assert.equal(citizen().stash, reverse ? 2 : 4);
      assert.equal(t.expedition.crew[52].site.id, reverse ? "iron" : "silver");
      assert.equal(inspect("site").rule, 1);
    }
  }
  assert.equal(citizen().role, reverse ? 3 : 7);
  assert.equal(inspect("job").applied, reverse ? "forge" : "third");
  if (reverse) assert.equal(inspect("work").applied, "forge");
  return r.packWorld(t);
}

// Two scouts reach the same guarded yard without a legacy retreat rule.
// Their friend counts must be read before either recovery mutates the party.
function recovery(r) {
  const town = r.valley(names, true);
  town.voyage = true;
  for (const [i, m] of town.crew.entries()) {
    for (const order of [
      "else site " + (i < 2 ? "silver" : "iron"),
      "rule hurt return if friends>0",
      "else hurt resume",
    ])
      assert.ok(r.programs.edit(m, order));
  }
  while (!r.programs.inspect(town.crew[0], "hurt").last) {
    assert(town.tick < 2410);
    r.stepVoyage(town);
  }
  const scout = town.expedition.crew[0];
  assert.equal(scout.state, "back");
  assert.equal(scout.recall, true);
  assert.deepEqual(r.programs.inspect(town.crew[0], "hurt").last, {
    rule: 1,
    action: "return",
    applied: "return",
    at: town.tick,
  });
  assert.equal(r.fieldActivity(scout, town.expedition), "Rule return");
  const checkpoint = r.packWorld(town);
  const copy = r.unpackWorld(checkpoint, names);
  // A damaged hurt record must not load.
  for (const damage of [
    { hurt: false },
    { hurt: undefined },
    { reason: "fault" },
    { reason: "ordered" },
    { reason: "wounded" },
    { action: "resume", reason: "continue" },
  ]) {
    const broken = r.unpackWorld(checkpoint, names);
    Object.assign(broken.expedition.crew[0].lastRecovery, damage);
    assert.throws(() => r.unpackWorld(r.packWorld(broken), names), /Incompatible expedition/);
  }
  const changed = r.unpackWorld(checkpoint, names);
  assert.ok(r.programs.edit(changed.crew[0], "clear hurt"));
  const edited = r.unpackWorld(r.packWorld(changed), names);
  const field = edited.expedition;
  const returning = field.crew[0];
  r.basinOrder(returning, null);
  assert.equal(r.fieldActivity(returning, field), "Rule return");
  r.basinOrder(
    returning,
    field.sites.find((s) => s.name === "Pears"),
  );
  assert.equal(returning.lastRecovery, undefined);
  assert.equal(r.fieldActivity(returning, field), "Changing routes");
  for (let i = 0; i < 200; i++) {
    r.stepVoyage(copy);
    r.stepVoyage(town);
  }
  assert.equal(r.packWorld(copy), r.packWorld(town));
  return checkpoint;
}
function stockRoute(api) {
  const crew = readCrew().names,
    who = "LuckyLuka_";
  const town = api.valley(crew, true);
  town.voyage = true;
  const plan = town.crew.find((m) => m.name === who);
  for (const command of [
    "rule site reeds if stock<4",
    "rule site salt if stock<6",
    "rule site flax if stock<6",
    "rule site pears if stock<10",
    "else site copper",
  ])
    assert(api.programs.edit(plan, command));
  const advance = (t, tick) => {
    while (t.tick < tick) api.stepVoyage(t);
  };
  const scout = (t) => t.expedition.crew[plan.index];
  advance(town, 2500);
  assert.equal(scout(town).bundle, 4);
  assert.equal(scout(town).site.banked, 0);
  const save = api.packWorld(town);
  const manual = api.unpackWorld(save, crew);
  assert(api.fieldCommand(manual.expedition, who, "gather Iron", manual));
  advance(manual, 2611);
  assert.equal(scout(manual).site.id, "iron");
  for (const t of [town, api.unpackWorld(save, crew)]) {
    for (const [tick, destination, row] of [
      [2611, "salt", 2],
      [3136, "pears", 4],
      [14488, "pears", 4],
      [14979, "copper", 5],
    ]) {
      advance(t, tick);
      assert.equal(scout(t).site.id, destination);
      assert.equal(api.programs.inspect(t.crew[plan.index], "site").last.rule, row);
      if (tick === 3136) {
        assert.equal(scout(t).deliveries.Flax, undefined);
        assert(t.expedition.sites.find((s) => s.id === "flax").banked >= 6);
      }
      if (tick === 14488) assert(t.stores.Reeds >= 4 && t.stores.Salt >= 6);
    }
    assert.equal(api.packWorld(t), api.packWorld(town));
  }
  return api.packWorld(town);
}
assert.equal(stockRoute(native), stockRoute(native.createRuntime(bundled)));
assert.equal(recovery(native), recovery(native.createRuntime(bundled)));
for (const reverse of [false, true]) {
  assert.equal(voyage(native, reverse), voyage(native.createRuntime(bundled), reverse));
}
{
  const crew = readCrew().names;
  const clock = require("./clock.cjs").localClock(crew, null, null, undefined, true);
  const advance = (tick) => {
    while (clock.currentTick() < tick) clock.step();
  };
  const who = "tinytoaster";
  const runner = () =>
    native.unpackWorld(clock.snapshot(), crew).expedition.crew.find((m) => m.name === who);
  assert(clock.chat("LuckyLuka_", "!rule site reeds if stock<4"));
  advance(2284);
  assert.equal(clock.inspect("LuckyLuka_", "site").last.applied, "reeds");
  assert(!clock.frame().includes("stock<4"));
  assert(clock.chat(who, "!mill"));
  assert(clock.chat(who, "!rule cargo recall if load>=8"));
  advance(3010);
  assert.equal(runner().bundle, 8);
  assert.equal(clock.inspect(who, "cargo").last, undefined);
  advance(3862);
  assert.equal(runner().bundle, 12);
  assert.match(clock.inventory(who, "!stock flour").hint, /0 stored .* 0 banked/);
  assert(runner().recall);
  assert.equal(clock.inspect(who, "cargo").last.applied, "recall");
  assert(!clock.frame().includes("load>=8"));
  advance(3985);
  assert.equal(runner().deliveries.Flour, 12);
  const lookup = () => clock.inventory(who, "!stock starch");
  assert.match(lookup().hint, /Flour 0\/8 .*12 banked/);
  const copy = require("./clock.cjs").localClock(crew, clock.snapshot(), null, undefined, true);
  assert.deepEqual(copy.inventory(who, "!stock starch"), lookup());
  assert.deepEqual(
    clock.inventory(who, "!stock River glass"),
    clock.inventory(who, "!stock river-glass"),
  );
  for (const key of ["constructor", "__proto__", "unknown", "bind LuckyLuka_"])
    assert(!clock.inventory(who, "!stock " + key).accepted);
  advance(4935);
  assert.match(lookup().hint, /Flour 12\/8/);
  assert.doesNotMatch(lookup().hint, /banked/);
}
for (const r of [require("./rules.ts"), bundled]) {
  const p = r.programs;
  for (const context of [
    "job",
    "work",
    "lift",
    "haul",
    "cargo",
    "hunt",
    "bench",
    "make",
    "style",
    "site",
    "hurt",
  ]) {
    const help = p.help(context);
    assert(help.accepted);
    assert(help.example.startsWith("!rule " + context + " "));
    assert(help.example.length <= 48);
    assert(p.edit({}, help.example.slice(1)), help.example);
    assert.match(help.help, /or default/);
  }
  const carrier = {};
  const trip = { tick: 41, crew: [carrier] };
  const runner = { state: "gather", index: 0, saved: 15, bundle: 15, recall: false };
  assert(p.edit(carrier, "rule cargo default if saved<15"));
  assert(p.edit(carrier, "rule cargo default if load<15"));
  assert(p.edit(carrier, "rule cargo default if level<1"));
  assert(p.edit(carrier, "rule cargo recall if ticks<=700"));
  for (const patch of [{ millOrder: true }, { nextSite: {} }, { bundle: 0 }, { recall: true }]) {
    const scout = { ...runner, ...patch };
    p.carryHome(trip, scout, 700);
    assert.equal(scout.state, "back");
    assert.equal(p.inspect(carrier, "cargo").last, undefined);
  }
  for (const [patch, ticks, rule] of [
    [{ saved: 14 }, 700, 1],
    [{ bundle: 14 }, 700, 2],
    [{}, 701, 5],
    [{}, 700, 4],
  ]) {
    const scout = { ...runner, ...patch };
    p.carryHome(trip, scout, ticks);
    assert.equal(scout.recall, rule === 4);
    assert.equal(p.inspect(carrier, "cargo").last.rule, rule);
  }
  for (const [message, rows, pattern] of [
    ["!rules missing", 0, /Decisions/],
    ["!rule style secret if level>0", 0, /Choose sword/],
    ["!rule style bow if secret>0", 0, /destination, friends, level/],
    ["!rule style bow if level=0", 0, /0 to 9999/],
    ["!rule style bow if level>0", 4, /4 rows are full/],
    ["!move style 1 4", 2, /rows 1 to 2/],
    ["!set hunt 1 -1", 1, /0 to 9999/],
    ["!remove hunt 2", 0, /Add a row/],
  ]) {
    const hint = p.hint(message, rows);
    assert.match(hint, pattern);
    assert.doesNotMatch(hint, /secret|missing/);
  }
  {
    const actor = {};
    assert(p.edit(actor, "rule hunt stay if friends>=1"));
    assert(p.edit(actor, "rule hunt leave if ticks<=90"));
    assert(!p.edit(actor, "set hunt 2 -1"));
    const correction = p.hint("!set hunt 2 -1", 2).split("!")[1];
    assert(p.edit(actor, correction));
    assert.deepEqual(p.inspect(actor, "hunt").rows, ["stay if friends>=1", "leave if ticks<=150"]);
    for (const command of ["!set hunt 3 50", "!move hunt 2 4", "!remove hunt 4"])
      assert.match(p.hint(command, 2), /!rules hunt$/);
  }
  {
    const actor = {};
    assert.ok(p.edit(actor, "else hurt return"));
    for (const forced of [
      { recall: true },
      { nextSite: {} },
      { wounds: 4 },
      { returnLength: 12 },
    ]) {
      for (const source of [{}, { retreatRule: "hp <= 3" }]) {
        const member = { wounds: 2, ...source, ...forced };
        const control = { ...member };
        assert.ok(r.tactics.retreat(member, 12, 100, 0, actor));
        assert.ok(r.tactics.retreat(control, 12, 100, 0));
        assert.deepEqual(member, control);
      }
    }
    const scout = { wounds: 2 };
    assert.ok(r.tactics.retreat(scout, 12, 100, 0, actor));
    const first = { ...scout.lastRecovery };
    Object.assign(scout, { recall: true, returnLength: 120, wounds: 3 });
    assert.ok(r.tactics.retreat(scout, 26, 86, 0, actor));
    assert.deepEqual(scout.lastRecovery, first);
    assert.equal(
      native.fieldActivity(
        { ...scout, state: "back", site: { name: "Silver" }, run: 98 },
        { tick: 27 },
      ),
      "Rule return",
    );
  }
  const t = native.valley(names, true);
  for (const m of t.crew) {
    for (const cmd of [
      "else job quay",
      "rule work forge if parts<10",
      "rule work lift if fuel<10",
      "else work oil",
    ])
      assert.ok(p.edit(m, cmd));
  }
  const { ordered } = r.occupations.allocate(t);
  assert.deepEqual(
    ordered.slice(0, 3).map((m) => m.role),
    [3, 4, 0],
  );
  assert.deepEqual(
    ordered.slice(0, 3).map((m) => p.inspect(m, "work").last.rule),
    [1, 2, 3],
  );
  for (const role of [2, 3, 4]) assert.equal(t.crew.filter((m) => m.role === role).length, 1);
  const m = {};
  for (const cmd of [
    "rule site silver if ticks>10",
    "rule site iron if saved==0",
    "else site amber",
    "set site 1 20",
  ])
    assert.ok(p.edit(m, cmd));
  const facts = { ticks: 30, wounds: 0, saved: 0 };
  const stocker = {};
  assert(!p.edit(stocker, "rule site default if stock<4"));
  assert(!p.edit(stocker, "rule cargo recall if stock<4"));
  assert(p.edit(stocker, "rule site river-glass if stock<6"));
  assert(p.edit(stocker, "rule site bog-oak if stock<9"));
  assert(p.edit(stocker, "rule site salt if wounds==0"));
  const river = { id: "river-glass", name: "River glass", stock: 16, banked: 2 };
  const oak = { id: "bog-oak", name: "Bog oak", stock: 8, banked: 0 };
  const salt = { id: "salt", name: "Salt", stock: 6, banked: 0 };
  const member = { site: salt, saved: 0, wounds: 0 };
  const pick = (stores, allowed = () => true) => {
    p.chooseSite(stocker, 50, stores, member, [river, oak, salt], 500, allowed);
    return member.site.id;
  };
  assert.equal(pick(undefined), "river-glass");
  assert.equal(pick({ "River glass": 4 }), "bog-oak");
  assert.equal(pick({ "River glass": 2 ** 32, "Bog oak": 9 }), "salt");
  assert.equal(
    pick({}, (s) => s !== river),
    "bog-oak",
  );
  river.stock = 0;
  assert.equal(pick({}), "bog-oak");
  assert.equal(
    pick({}, () => false),
    "bog-oak",
  );
  assert.equal(p.inspect(stocker, "site").last.applied, "home");
  assert.match(p.help("site").help, /stock.*banked/);
  assert.equal(
    p.decide(m, "site", 1, facts, (id) => id !== "silver"),
    "iron",
  );
  assert.equal(
    p.decide(m, "site", 2, facts, () => false),
    "default",
  );
  assert.equal(p.inspect(m, "site").last.rule, 0);
  assert.ok(p.edit(m, "remove site 2"));
  assert.equal(p.decide(m, "site", 3, { ...facts, ticks: 20 }), "amber");
  for (const cmd of ["rule hurt resume if hp>0", "rule hurt return if hp<5"])
    assert.ok(p.edit(m, cmd));
  const scout = { wounds: 2, returnLength: null, recall: false, nextSite: null, push: false };
  assert.equal(r.tactics.retreat(scout, 50, 500, 1, m, 100), false);
  assert.ok(p.edit(m, "move hurt 2 1"));
  assert.equal(r.tactics.retreat(scout, 50, 500, 1, m, 100), true);
  assert.ok(p.edit(m, "move hurt 1 2"));
  assert.equal(r.tactics.retreat({ ...scout, wounds: 4 }, 50, 500, 1, m, 100), true);
  assert.equal(r.tactics.retreat({ ...scout, recall: true }, 50, 500, 1, m, 100), true);
  assert.ok(p.edit(m, "clear hurt"));
  assert.ok(p.edit(m, "clear all"));
  assert.equal(m.plans, undefined);
  for (const n of [1, 2, 3, 4]) assert.ok(p.edit(m, "rule hunt leave if load==" + n));
  assert.equal(p.edit(m, "rule hunt stay if load==5"), false);
  assert.equal(p.decide(m, "hunt", 15, { load: 4, ticks: 80, friends: 2 }), "leave");
  assert.equal(p.inspect(m, "hunt").last.rule, 4);
  const tied = [{ load: 1 }, { load: 1 }];
  assert.equal(
    r.tactics.target(true, 8, tied, () => 1),
    tied[1],
  );
  assert.equal(
    r.tactics.keeperTarget(tied, 1, () => 1),
    tied[1],
  );
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "plans-"));
try {
  const file = path.join(dir, "owner"),
    config = path.join(dir, "crew.json");
  const citizens = names.map((name, i) => ({ name, id: "local:" + i }));
  const reports = [];
  const open = () => {
    fs.writeFileSync(config, JSON.stringify({ streamer: citizens[0].id, citizens }));
    const crew = readCrew(config);
    const owner = openVoyage(crew.names, file, undefined, crew);
    const send = orderInput(crew, owner, (account, p) => reports.push([account, p]));
    return { send, owner };
  };
  const first = open();
  const msg = {
    type: "message",
    id: "rule",
    account: "local:3",
    text: "!rule hunt stay if ticks>137",
  };
  assert.ok(first.send(msg));
  assert.ok(!first.send({ ...msg, id: "foreign", account: "unknown" }));
  assert.ok(!first.owner.snapshot().includes("ticks>137"));
  assert.deepEqual(reports.splice(0), [["local:3", { accepted: true }]]);
  assert.ok(
    first.send({ ...msg, id: "make", account: "local:5", text: "!rule make weave if orders>0" }),
  );
  assert.deepEqual(reports.splice(0), [["local:5", { accepted: true }]]);
  assert.ok(!first.owner.snapshot().includes("orders>0"));
  const request = { ...msg, id: "help", text: "!help style" };
  const bytes = fs.readFileSync(file, "utf8"),
    frame = first.owner.snapshot();
  assert(first.send(request));
  assert(!first.send(request));
  assert(first.send({ ...request, id: "intro", text: "!help" }));
  assert(!first.send({ ...request, id: "bad", text: "!help secret" }));
  assert(!first.send({ ...request, id: "rate" }));
  assert(first.send({ ...request, account: "local:4" }));
  assert.equal(reports.length, 4);
  assert.equal(reports[0][1].example, "!rule style match if level>=1");
  assert.match(reports[1][1].help, /!help city/);
  assert.match(reports[1][1].help, /!help style/);
  assert.equal(reports[2][1].accepted, false);
  assert.equal(reports[3][0], "local:4");
  const intro = reports[1][1];
  assert.equal(reports[1][0], msg.account);
  assert.match(intro.help, /^!hero.*!risk edge.*!help defence.*!help recipes/);
  assert((intro.help + " " + intro.example).length <= 280);
  assert.equal(intro.example, "!rule defence guard if hp<=35");
  assert.doesNotMatch(JSON.stringify(reports), /secret|ticks>137/);
  reports.length = 0;
  assert.equal(fs.readFileSync(file, "utf8"), bytes);
  assert.equal(first.owner.snapshot(), frame);
  assert(first.send({ ...msg, id: "pack-help", account: "local:7", text: "!help packs" }));
  const [[reader, advice]] = reports.splice(0);
  assert.equal(reader, "local:7");
  assert.match(advice.help, /nova.*carts/);
  assert(first.send({ ...msg, id: "pack-rule", account: reader, text: advice.example }));
  assert.equal(reports.shift()[0], reader);
  assert.doesNotMatch(first.owner.snapshot(), /nova==1/);
  assert(first.send({ ...msg, account: "local:8", id: "guard", text: intro.example }));
  assert.equal(reports.shift()[0], "local:8");
  first.owner.stop();
  citizens[3].name = "Elder";
  citizens[5].name = "Beech";
  const second = open();
  assert(second.send({ ...msg, account: "local:8", id: "check", text: "!rules defence" }));
  assert.deepEqual(
    reports.splice(0).map(([id, plan]) => [id, plan.rows]),
    [["local:8", ["guard if hp<=35"]]],
  );
  assert(second.send({ ...msg, account: "local:9", id: "recipes", text: "!help recipes" }));
  assert.match(reports.shift()[1].help, /temper.*hoist/);
  for (const account of ["local:7", "local:8"])
    assert(second.send({ ...msg, id: "pack-read", account, text: "!rules style" }));
  assert.deepEqual(
    reports.splice(0).map(([id, plan]) => [id, plan.rows]),
    [
      ["local:7", ["musket if nova==1"]],
      ["local:8", []],
    ],
  );
  assert.ok(second.send({ ...msg, id: "maker", account: "local:5", text: "!rules make" }));
  assert.ok(second.send({ ...msg, id: "peer", account: "local:6", text: "!rules make" }));
  assert.deepEqual(
    reports.splice(0).map(([key, plan]) => [key, plan.rows]),
    [
      ["local:5", ["weave if orders>0"]],
      ["local:6", []],
    ],
  );
  assert.ok(!second.send(msg));
  assert.ok(second.send({ ...msg, id: "inspect", text: "!rules hunt" }));
  assert.ok(second.send({ ...msg, id: "other", account: "local:4", text: "!rules hunt" }));
  assert.deepEqual(reports[0][1].rows, ["stay if ticks>137"]);
  assert.deepEqual(reports[1][1].rows, []);
  assert.equal(reports[0][0], "local:3");
  assert.ok(!second.send({ ...msg, id: "invalid", text: "!rule hunt bad" }));
  assert.equal(reports[2][0], "local:3");
  assert.equal(reports[2][1].accepted, false);
  assert.match(reports[2][1].hint, /Choose stay, leave/);
  reports[0][1].rows.length = 0;
  const ask = (id, account = "local:3") =>
    second.send({ ...msg, id, account, text: "!rules hunt" });
  assert.ok(ask("copy"));
  assert.deepEqual(reports[3][1].rows, ["stay if ticks>137"]);
  assert.ok(ask("fourth"));
  assert.ok(!ask("fifth"));
  assert.ok(ask("other-copy", "local:4"));
  assert.deepEqual(reports[5], ["local:4", reports[1][1]]);
  assert.ok(second.send({ ...msg, id: "edit", text: "!clear hunt" }));
  assert.equal(reports.length, 6);
  const nextWindow = () => {
    const until = second.owner.playedMillis() + 1000;
    // Quiet lift setup is the shortest step at 20 ms.
    for (let i = 0; i < 50 && second.owner.playedMillis() < until; i++) second.owner.step();
    assert(second.owner.playedMillis() >= until);
  };
  nextWindow();
  assert.ok(ask("renew"));
  assert.deepEqual(reports[6][1].rows, []);
  // Read-only inspections must not evict the receipt for the edit.
  for (let i = 0; i < 128; i++) {
    if (i % 4 === 0) nextWindow();
    assert.ok(ask("inspection-" + i));
  }
  assert.ok(!second.send(msg));
  second.owner.stop();
  const third = open();
  assert.ok(!third.send(msg));
  reports.length = 0;
  assert(third.send(request));
  assert(!third.send({ ...request, id: "badrules", text: "!rules secret" }));
  assert.equal(reports[0][0], "local:3");
  assert.equal(reports[0][1].example, "!rule style match if level>=1");
  assert.match(reports[1][1].hint, /Decisions/);
  assert.doesNotMatch(reports[1][1].hint, /secret/);
  third.owner.stop();
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(
  "Ordered jobs, trails, hunt, bench, sites, recovery, private chat and 64-person reload passed",
);

// Benchmark identical voyages. Every condition misses, so every action must match the defaults.
if (process.argv.includes("--cost")) {
  const r = native;
  const times = [[], []];
  for (let run = 0; run < 6; run++) {
    const pair = [];
    for (const full of run % 2 ? [1, 0] : [0, 1]) {
      const t = r.valley(names, true);
      t.voyage = true;
      if (full)
        for (const m of t.crew)
          for (const [context, sensor, action] of [
            ["hunt", "ticks", "stay"],
            ["site", "ticks", "silver"],
            ["hurt", "hp", "resume"],
            ["style", "friends", "bow"],
            ["bench", "glass", "bank"],
            ["job", "parts", "quay"],
            ["work", "parts", "oil"],
          ]) {
            for (let n = 0; n < 4; n++)
              if (
                !r.programs.edit(
                  m,
                  "rule " + context + " " + action + " if " + sensor + ">" + (9000 + n),
                )
              )
                throw Error(context);
          }
      const start = performance.now();
      while (t.tick < 5400) r.stepVoyage(t);
      const elapsed = performance.now() - start;
      if (run) times[full].push(Math.round(elapsed));
      if (run === 1)
        console.log(
          full ? "programmed" : "default",
          r.packWorld(t).length,
          "checkpoint characters",
        );
      for (const m of t.crew) delete m.plans;
      pair.push(r.packWorld(t));
    }
    if (pair[0] !== pair[1]) throw Error("fallback changed voyage");
  }
  console.log(
    "Default and programmed ms for 5400 ticks",
    times.map((a) => a.sort((a, b) => a - b)),
  );
}

// One hoist reservation on visit thirteen, with the same grain on either side of the last mill tick.
{
  const crew = readCrew().names;
  const { XP_TABLE } = require("../packages/sim/src/skills.ts");
  const town = native.valley(crew, true);
  town.voyage = true;
  const advance = (api, t, to) => {
    while (t.tick < to) api.stepVoyage(t);
  };
  advance(native, town, 14489);
  assert(native.orderWheel(town));
  advance(native, town, 144598);
  const who = "OatmilkOtis";
  const field = town.expedition;
  const index = field.crew.findIndex((m) => m.name === who);
  assert(native.fieldCommand(field, "tinytoaster", "recall", town));
  assert(native.fieldCommand(field, who, "gather Barley", town));
  assert(native.fieldCommand(field, who, "mill", town));
  assert(native.programs.edit(town.crew[index], "rule cargo recall if load>=16"));
  advance(native, town, 146115);
  assert.equal(field.crew[index].state, "mill");
  assert.equal(field.crew[index].bundle, 8);
  const save = native.packWorld(town);
  for (const api of [native, native.createRuntime(bundled)]) {
    for (const [recall, amount] of [
      [false, 16],
      [true, 8],
    ]) {
      const t = api.unpackWorld(save, crew),
        worker = t.crew[index],
        runner = t.expedition.crew[index];
      const xp = worker.xp.hauling;
      assert(xp >= XP_TABLE[35]);
      if (recall) assert(api.fieldCommand(t.expedition, who, "recall", t));
      api.stepVoyage(t);
      assert.equal(runner.bundle, amount);
      assert.equal(runner.recall, true);
      assert.equal(runner.milled, !recall);
      const copy = api.unpackWorld(api.packWorld(t), crew);
      for (const city of [t, copy]) advance(api, city, 147248);
      assert.equal(api.packWorld(copy), api.packWorld(t));
      const cargo = recall ? "Barley" : "Flour";
      assert.deepEqual(worker.basinReceipt, { [cargo]: amount });
      assert.equal(worker.xp.hauling, xp + amount * 80);
      assert.equal((t.stores.Flour ?? 0) - (town.stores.Flour ?? 0), recall ? 0 : 16);
    }
  }
  for (const rules of [require("./rules.ts"), bundled]) {
    assert.equal(rules.progression.flourYield({ xp: { hauling: XP_TABLE[35] - 1 } }, 8), 12);
    assert.equal(rules.progression.flourYield({ xp: { hauling: XP_TABLE[35] } }, 8), 16);
    assert.match(rules.programs.help("cargo").help, /16 at Hauling 35/);
  }
}

for (const rules of [require("./rules.ts"), bundled]) {
  const barley = { id: "barley", name: "Barley", road: { length: 5 }, banked: 0, stock: 8 };
  const mill = { name: "Mill", road: { length: 3 }, banked: 0, stock: 0 };
  const iron = { ...barley, id: "iron", name: "Iron" };
  const field = { tick: 450, sites: [barley, iron], mill, banked: 3 };
  const owner = {};
  assert(rules.programs.edit(owner, "rule site iron if saved>=19"));
  const town = { tick: 3000, crew: [owner] };
  const m = {
    index: 0,
    state: "back",
    run: 1,
    site: barley,
    millOrder: true,
    saved: 3,
    bundle: 8,
    wounds: 4,
    push: true,
    pendingHunting: 0,
  };
  const step = () => rules.basinDelivery.step(field, m, town, () => true);
  assert.equal(step(), false);
  assert.equal(m.site, mill);
  assert.deepEqual(
    [m.state, m.bundle, m.saved, field.banked, m.pendingHunting],
    ["out", 8, 3, 3, 0],
  );
  Object.assign(m, { state: "back", run: 1, milled: true, bundle: 16 });
  field.tick = 500;
  assert.equal(step(), true);
  assert.equal(m.site, iron);
  assert.deepEqual(
    [field.banked, barley.banked, mill.banked, mill.firstDelivery],
    [19, 0, 16, 500],
  );
  assert.deepEqual(m.deliveries, { "Earlier cargo": 3, Flour: 16 });
  assert.deepEqual(
    [m.pendingHunting, m.wounds, m.bundle, m.delay],
    [rules.progression.riskXP, 0, 0, 14],
  );
}
