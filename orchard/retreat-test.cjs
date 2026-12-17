const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { readCrew } = require("./crew.cjs");
const { orderInput } = require("./input.cjs");
const { openVoyage } = require("./clock.cjs");
const runtime = require("./runtime.cjs");
const bundled = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();
const { names } = readCrew();

for (const rules of [require("./tactics.ts"), bundled.tactics]) {
  const scout = { wounds: 2, push: false };
  for (const invalid of [
    "",
    "hp > 0 -> flee(quarry)",
    "hp\notherwise",
    "(".repeat(50),
    "threat_friends",
    "constructor",
    "hp > 0 #",
    "hp > 0; set a = 1",
  ])
    assert.equal(rules.configureRetreat(scout, invalid), false);
  const limit = "hp <= 3".padEnd(39);
  assert.ok(rules.configureRetreat(scout, limit));
  assert.equal(rules.configureRetreat(scout, limit + " "), false);
  assert.equal(scout.retreatRule, limit);
  assert.ok(rules.configureRetreat(scout, "friends_near(1) == 0 or lift_eta < 60"));
  assert.ok(rules.retreat(scout, 10, 70, 0));
  assert.equal(rules.retreat(scout, 10, 70, 1), false);
  assert.ok(rules.retreat(scout, 10, 59, 1));
  for (const change of [{ returnLength: 10 }, { recall: true }, { nextSite: {} }]) {
    const ordered = { ...scout, ...change };
    assert.ok(rules.retreat(ordered, 10, 70, 1));
    assert.equal(ordered.lastRecovery.reason, "ordered");
  }
  scout.wounds = 4;
  assert.ok(rules.retreat(scout, 10, 70, 1));
  assert.equal(scout.lastRecovery.reason, "wounded");
  scout.push = true;
  assert.ok(rules.retreat(scout, 10, 70, 0));
  assert.equal(scout.lastRecovery.reason, "rule");
  assert.equal(rules.retreat(scout, 10, 70, 1), false);
  assert.ok(rules.configureRetreat(scout, "1 / 0"));
  assert.ok(rules.retreat(scout, 11, 69, 1));
  assert.equal(scout.lastRecovery.reason, "fault");
  assert.ok(rules.configureRetreat(scout, "default"));
  assert.equal(scout.retreatRule, undefined);
  assert.equal(scout.lastRecovery, undefined);
}

function advance(r, town, tick) {
  while (town.tick < tick) r.stepVoyage(town);
}
function compare(r) {
  const town = r.valley(names, true);
  town.voyage = true;
  advance(r, town, 1);
  const name = town.crew[0].name;
  assert.ok(r.issueOrder(town, name, "bow"));
  advance(r, town, 2284);
  assert.ok(r.fieldCommand(town.expedition, name, "gather Opal"));
  const reload = (t) => r.unpackWorld(r.packWorld(t), names);
  // The same rule sends a lone scout home but lets a pair finish the fight.
  for (const paired of [false, true]) {
    const run = reload(town);
    const field = run.expedition;
    const [first, second] = field.crew;
    assert.ok(r.fieldCommand(field, first.name, "retreat friends_near(1)==0"));
    if (paired) {
      assert.ok(r.fieldCommand(field, second.name, "bow"));
      assert.ok(r.fieldCommand(field, second.name, "gather Opal"));
    }
    if (paired) {
      advance(r, run, 2815);
      // Model a runner caught during retreat as the other scout recovers.
      const pursuit = reload(run);
      const [scout, runner] = pursuit.expedition.crew;
      runner.state = "hurt";
      runner.beat = 0;
      runner.returnLength = runner.run;
      advance(r, pursuit, 2816);
      assert.equal(scout.lastRecovery.allies, 0);
      assert.equal(scout.lastRecovery.action, "return");
    }
    advance(r, run, 2816);
    assert.equal(first.lastRecovery.allies, paired ? 1 : 0);
    assert.equal(first.lastRecovery.action, paired ? "resume" : "return");
    advance(r, run, 3010);
    assert.equal(first.bundle, paired ? 15 : 0);
  }
  // A companion finishes the drake during stagger. The health order
  // still applies when the scout recovers, before collecting any cargo.
  const cleared = reload(town);
  const field = cleared.expedition;
  assert.ok(r.fieldCommand(field, field.crew[1].name, "gather Opal"));
  assert.ok(r.fieldCommand(field, name, "retreat hp <= 3"));
  advance(r, cleared, 2854);
  assert.equal(field.crew[0].state, "hurt");
  assert.equal(field.crew[0].site.hp, 0);
  advance(r, cleared, 2861);
  assert.equal(field.crew[0].state, "back");
  assert.equal(field.crew[0].lastRecovery.reason, "rule");

  // Recall during a second stagger with the same HP as the previous trip.
  const twice = reload(town);
  const outing = twice.expedition;
  const bow = outing.crew[0];
  assert.ok(r.fieldCommand(outing, name, "retreat 1 / 0"));
  advance(r, twice, 2284 + 532);
  while (bow.state === "back") {
    assert.equal(r.fieldActivity(bow, outing), "Rule fault");
    assert.equal(r.fieldDelivery(bow, outing), "0 banked");
    r.stepVoyage(twice);
  }
  assert.equal(outing.tick, 1035);
  assert.ok(r.fieldCommand(outing, name, "gather Opal"));
  advance(r, twice, 2284 + 1559);
  assert.equal(bow.state, "hurt");
  assert.equal(bow.lastRecovery.hp, 5 - bow.wounds);
  assert.ok(r.fieldCommand(outing, name, "recall"));
  assert.equal(bow.state, "back");
  while (bow.state === "back") {
    assert.equal(r.fieldActivity(bow, outing), "Recalled");
    assert.equal(r.fieldDelivery(bow, outing), "0 banked");
    r.stepVoyage(twice);
  }
  assert.equal(bow.state, "home");

  const early = reload(town);
  assert.ok(r.fieldCommand(early.expedition, name, "retreat hp <= 3"));
  advance(r, early, 2840);
  const resumed = reload(early);
  assert.equal(resumed.expedition.crew[0].state, "hurt");
  for (const run of [town, early, resumed]) advance(r, run, 2845);
  const scout = early.expedition.crew[0];
  assert.equal(town.expedition.crew[0].state, "fight");
  assert.equal(scout.state, "back");
  assert.equal(scout.wounds, 2);
  assert.deepEqual(scout.lastRecovery, {
    tick: 561,
    hp: 3,
    allies: 0,
    action: "return",
    reason: "rule",
  });
  assert.equal(r.fieldActivity(scout, early.expedition), "Rule return");
  assert.equal(r.fieldDelivery(scout, early.expedition), "0 banked");
  const returning = { ...scout, wounds: 0, recall: false };
  assert.equal(r.fieldActivity(returning, early.expedition), "Site empty");
  returning.recall = true;
  assert.equal(r.fieldActivity(returning, early.expedition), "Recalled");
  assert.equal(r.fieldDelivery(returning, early.expedition), "0 banked");
  const queued = { ...scout, wounds: 4, nextSite: early.expedition.sites[0] };
  assert.equal(r.fieldActivity(queued, early.expedition), "Changing routes");
  assert.equal(r.fieldDelivery(queued, early.expedition), "Next: pears · 0 banked");
  assert.equal(r.packWorld(resumed), r.packWorld(early));
  for (const patch of [
    { retreatRule: undefined },
    { retreatRule: "?" },
    { retreatRule: 3 },
    { lastRecovery: { ...scout.lastRecovery, tick: 562 } },
    { lastRecovery: { ...scout.lastRecovery, action: "resume" } },
  ]) {
    const invalid = reload(early);
    Object.assign(invalid.expedition.crew[0], patch);
    assert.throws(() => reload(invalid), /Incompatible expedition/);
  }
  advance(r, town, 2903);
  const normal = town.expedition.crew[0];
  assert.equal(normal.state, "back");
  assert.equal(normal.wounds, 4);
  for (const run of [early, resumed]) {
    advance(r, run, 3348);
    assert.equal(run.expedition.crew[0].state, "home");
    advance(r, run, 4935);
  }
  assert.equal(r.packWorld(early), r.packWorld(resumed));
}
compare(runtime);
compare(runtime.createRuntime(bundled));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "retreat-"));
try {
  const config = path.join(dir, "crew.json");
  const save = path.join(dir, "save.json");
  const citizens = [...names].sort().map((name, i) => ({ name, id: "private:" + i }));
  fs.writeFileSync(config, JSON.stringify({ streamer: citizens[1].id, citizens }));
  const crew = readCrew(config);
  const open = () => openVoyage(crew.names, save, undefined, crew);
  let owner = open();
  const send = orderInput(crew, owner);
  const event = (id, text, account = citizens[0].id) => ({ type: "message", account, id, text });
  const state = () => runtime.unpackWorld(owner.snapshot(), names, [], true);
  const step = (tick) => {
    for (let i = state().tick; i < tick; i++) owner.step();
  };
  assert.ok(send(event("style", "!bow")));
  assert.equal(send(event("outside", "!retreat hp <= 3")), false);
  step(2284);
  assert.ok(send(event("opal", "!gather Opal")));
  assert.equal(send(event("unknown", "!retreat hp <= 3", "private:no")), false);
  assert.equal(send(event("invalid", "!retreat hp > 0 -> flee(quarry)")), false);
  const rule = event("retreat-receipt", "!retreat hp <= 3");
  assert.ok(send(rule));
  assert.equal(state().expedition.crew[1].retreatRule, undefined);
  assert.equal(send(event("replace", "!retreat ???")), false);
  assert.equal(state().expedition.crew[0].retreatRule, true);
  assert.match(fs.readFileSync(save, "utf8"), /hp <= 3/);
  assert.doesNotMatch(owner.snapshot(), /hp\s*<=/);
  assert.throws(() => runtime.unpackWorld(owner.snapshot(), names), /Unsupported world schema/);
  step(2840);
  owner.stop();
  owner = open();
  assert.equal(orderInput(crew, owner)(rule), false);
  step(2845);
  assert.equal(state().expedition.crew[0].lastRecovery.reason, "rule");
  assert.doesNotMatch(owner.snapshot(), /private:|retreat-receipt/);
  owner.stop();
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log("Opal return after two wounds at 2845, default four at 2903, restart matched");
