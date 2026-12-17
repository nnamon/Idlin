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

const rule = "banked(glass) > 1";
for (const rules of [require("./tactics.ts"), bundled.tactics]) {
  const m = { stash: 1 };
  assert.ok(rules.configureFit(m, rule.padEnd(43)));
  assert.equal(rules.takeFitting(m), false);
  assert.equal(m.fitDecision, "held");
  for (const source of [
    "",
    rule.padEnd(44),
    "hp",
    "lift_eta",
    "banked(logs)",
    "banked(1)",
    "1 -> idle",
    "1 #",
    "1\notherwise",
    "set a = 1",
    "constructor",
    "(".repeat(43),
    "work",
    "unknown",
    null,
    {},
  ]) {
    assert.equal(rules.configureFit(m, source), false);
    assert.equal(m.fitRule, rule.padEnd(43));
    assert.equal(m.fitDecision, "held");
  }
  m.stash = 2;
  assert.ok(rules.takeFitting(m));
  assert.equal(m.fitDecision, "accepted");
  assert.ok(rules.configureFit(m, "1 mod 0"));
  assert.equal(rules.takeFitting(m), false);
  assert.equal(m.fitDecision, "fault");
  assert.ok(rules.configureFit(m, "default"));
  assert.deepEqual(m, { stash: 2 });
}
function compare(r) {
  const town = r.valley(names, true);
  town.voyage = true;
  const advance = (t, n) => {
    while (t.tick < n) r.stepVoyage(t);
  };
  advance(town, 2283);
  const reload = (t) => r.unpackWorld(r.packWorld(t), names);
  const by = (t, name) => t.crew.find((m) => m.name === name);
  const a = "SirNapsAlot",
    b = "brb_snacks",
    c = "frogsong_";
  const control = reload(town);
  for (const name of [a, b]) assert.ok(r.issueOrder(town, name, "fit " + rule));
  assert.ok(r.issueOrder(town, c, "fit 1 / 0"));
  assert.equal(by(town, b).fitDecision, "pending");
  const mantle = reload(town);
  by(mantle, b).fur = 2;
  by(mantle, a).fur = 2;
  advance(mantle, 2284);
  assert.ok(by(mantle, a).tailoring);
  assert.equal(by(mantle, b).tailoring, false);
  assert.equal(by(mantle, b).booking, null);
  const booked = reload(town);
  advance(booked, 2284);
  assert.equal(by(booked, a).fitDecision, "accepted");
  assert.equal(by(booked, b).fitDecision, "held");
  assert.equal(by(booked, c).fitDecision, "fault");
  assert.equal(by(booked, c).booking, null);
  for (const patch of [
    { fitRule: "hp" },
    { fitRule: undefined },
    { fitDecision: undefined },
    { fitDecision: "invalid" },
  ]) {
    const bad = reload(booked);
    Object.assign(by(bad, a), patch);
    assert.throws(() => reload(bad), /Invalid fitting rule/);
  }
  assert.throws(
    () => r.unpackWorld(r.packWorld(booked), names, [], true),
    /Unsupported world schema/,
  );
  // A change of kit can use an existing inlay with no glass in storage.
  const swap = reload(town);
  for (const name of [a, b])
    Object.assign(by(swap, name), { stash: 0, inlay: 1, bootsFirst: true });
  assert.ok(r.issueOrder(swap, a, "fit banked(glass) == 0"));
  advance(swap, 2284);
  assert.equal(by(swap, a).fitDecision, "accepted");
  assert.equal(by(swap, b).fitDecision, "held");
  advance(swap, 5163);
  assert.deepEqual(
    [by(swap, a).grip, by(swap, a).stash, by(swap, b).inlay, by(swap, b).stash],
    [true, 0, 1, 0],
  );

  // Neither hand qualifies for a personal fitting. Their separate loan goes ahead.
  const loan = r.valley(names, true, true);
  while (loan.journeys < 4 && loan.tick < 8800) r.stepTown(loan);
  const maker = loan.crew[10],
    client = loan.crew[0];
  maker.lend = true;
  Object.assign(client, { requestFit: true, preference: 1, bootsFirst: true });
  for (const hand of [maker, client]) assert.ok(r.issueOrder(loan, hand.name, "fit 0"));
  while (loan.tick < 9017) r.stepTown(loan);
  for (const hand of [maker, client]) assert.equal(hand.fitDecision, "pending");
  assert.equal(client.creditor, maker.name);
  assert.ok(client.grip);
  assert.equal(maker.stash, 2);
  const after = reload(booked);
  advance(after, 4935);
  assert.ok(r.issueOrder(after, a, "fit 0"));
  assert.ok(r.issueOrder(after, b, "fit default"));
  const updated = reload(after);
  advance(updated, 5163);
  advance(control, 5163);
  advance(town, 5163);
  assert.equal(by(control, b).stash, 0);
  assert.ok(by(control, b).grip);
  for (const t of [town, updated]) {
    assert.equal(by(t, b).stash, 1);
    assert.equal(by(t, b).grip, false);
    assert.equal(by(t, a).stash, 1);
    assert.ok(by(t, a).grip);
  }
  assert.equal(by(updated, a).fitDecision, "pending");
  assert.equal(by(updated, b).fitDecision, undefined);
  return r.packWorld(town);
}
assert.equal(compare(runtime), compare(runtime.createRuntime(bundled)));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fit-"));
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

  const id = citizens.findIndex((m) => m.name === "brb_snacks");
  const command = event("fit-receipt", "!fit " + rule, citizens[id].id);
  assert.equal(send(event("unknown", "!fit 1", "private:no")), false);
  assert.ok(send(command));
  assert.equal(send(event("bad", "!fit attack", citizens[id].id)), false);
  assert.equal(state().crew[id].fitDecision, "pending");
  assert.equal(state().crew[0].fitDecision, undefined);
  let frame;
  const detach = owner.attach((s) => {
    frame = s;
  });
  assert.equal(frame, owner.snapshot());
  assert.doesNotMatch(frame, /fitRule|banked\(glass\)|private:|fit-receipt/);
  assert.throws(() => runtime.unpackWorld(frame, names), /Unsupported world schema/);
  detach();
  step(2283);
  owner.stop();
  owner = open();
  assert.equal(orderInput(crew, owner)(command), false);
  step(2284);
  assert.equal(owner.chat("brb_snacks", "!fit default"), false);
  assert.equal(state().crew[id].fitDecision, "held");
  assert.doesNotMatch(owner.snapshot(), /fitRule|banked\(glass\)|private:|fit-receipt/);
  owner.stop();
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log("Fitting conditions, fault fallback, sealed bookings and owner restart matched");
