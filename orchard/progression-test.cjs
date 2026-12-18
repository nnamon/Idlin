const assert = require("node:assert/strict");
const fs = require("node:fs");
const { MAX_XP, XP_TABLE } = require("../packages/sim/src/skills.ts");
const rules = require("./progression.ts");
const browser = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules.progression",
)();
const { valley, stepTown, packWorld, unpackWorld } = require("./runtime.cjs");
const { names } = require("./crew.cjs").readCrew();

for (let level = 1; level <= 99; level++) {
  for (const trade of ["hunting", "engineering", "hauling"]) {
    const m = { xp: { [trade]: XP_TABLE[level] } };
    const message = "!skills " + trade;
    const reply = rules.skillReply(m, message);
    assert.deepEqual(reply, browser.skillReply(m, message));
    assert(reply.accepted && (reply.help + " " + reply.example).length <= 280);
    assert.doesNotMatch(reply.help, /undefined|NaN|Infinity/);
    if (level === 99) assert.match(reply.help, /Max level/);
    if (level === 39)
      assert(reply.help.includes("at 40 in " + (XP_TABLE[40] - XP_TABLE[39]) + " XP"));
  }
  const sample = { xp: { hunting: XP_TABLE[level] } };
  assert.deepEqual(browser.ledger(sample), rules.ledger(sample));
  assert.equal(rules.ledger(sample)[0][0], "Hunting " + level);
  assert.equal(
    browser.damage(sample),
    Math.floor(level / 10) + Math.max(0, Math.floor((level - 90) / 3)),
  );
}
for (const api of [rules, browser]) {
  assert.match(
    api.skillReply({ xp: { hauling: XP_TABLE[40] - 1 } }, "!skills hauling").help,
    /Fast delivery at 40 in 1 XP/,
  );
  assert(!api.skillReply({}, "!skills constructor").accepted);
  assert.equal(api.skillReply({}, "!skills hunting").example, "!help hunt");
  const loaded = { state: "back", recall: true, bundle: 15 };
  const veteran = { xp: { hauling: XP_TABLE[30] } };
  assert(!api.fastReturn({ xp: { hauling: XP_TABLE[30] - 1 } }, loaded));
  assert(api.fastReturn(veteran, loaded));
  assert.match(api.ledger(veteran)[2][2], /!recall full pace/);
  for (const change of [{ recall: false }, { state: "out" }, { bundle: 0 }])
    assert(!api.fastReturn(veteran, { ...loaded, ...change }));
  assert(!api.fastReturn(undefined, loaded));
  const transfer = { ...loaded, recall: false, site: { stock: 1 }, nextSite: { stock: 1 } };
  const master = { xp: { hauling: XP_TABLE[40] } };
  assert.equal(api.fastReturn(master, transfer), "Fast delivery");
  assert.equal(api.fastReturn(master, loaded), "Fast recall");
  assert(!api.fastReturn({ xp: { hauling: XP_TABLE[40] - 1 } }, transfer));
  for (const change of [
    { nextSite: null },
    { nextSite: transfer.site },
    { nextSite: { stock: 0 } },
    { bundle: 0 },
    { state: "out" },
  ])
    assert(!api.fastReturn(master, { ...transfer, ...change }));
  const capped = { xp: { hauling: MAX_XP - 1, engineering: MAX_XP - 1 } };
  api.settleBasin(capped, { saved: 1, pendingHunting: 0 }, true);
  api.award(capped, "engineering", api.strokeXP);
  assert.deepEqual(capped.xp, { hauling: MAX_XP, engineering: MAX_XP });
  for (const skill of [0, 3, 4, 8, 12, 99]) {
    for (const level of [1, 10, 50, 90, 99]) {
      const old = { skill, xp: { hunting: XP_TABLE[level], hauling: 600 } };
      api.migrate(old);
      assert.ok(!Object.hasOwn(old, "skill"));
      assert.ok(api.damage(old) >= Math.floor(level / 10) + Math.min(3, Math.floor(skill / 4)));
      assert.ok(old.xp.hunting >= XP_TABLE[level]);
      assert.equal(old.xp.hauling, 600);
      const once = structuredClone(old);
      api.migrate(old);
      assert.deepEqual(old, once);
    }
  }
  for (const skill of [null, -1, 1.5, Number.MAX_SAFE_INTEGER + 1])
    assert.throws(() => api.migrate({ skill }), /Invalid skill/);
  const citizen = {};
  api.award(citizen, "hauling", MAX_XP);
  assert.equal(api.damage(citizen), 0);
  api.award(citizen, "engineering", XP_TABLE[10]);
  api.validate(citizen);
  assert.equal(api.mastery(citizen, "engineering"), 1);
  citizen.xp.engineering = -1;
  assert.throws(() => api.validate(citizen), /Invalid experience/);
}
for (const api of [rules, browser]) {
  for (const pending of [-1, 0.5, null, Number.MAX_SAFE_INTEGER]) {
    const member = { skill: 7 };
    assert.throws(() => api.migrate(member, pending), /Invalid pending skill/);
    assert.deepEqual(member, { skill: 7 });
  }
}
const old = valley(names, true);
stepTown(old);
for (const citizen of old.crew) delete citizen.xp;
old.crew[0].skill = 8;
const bytes = packWorld(old);
const restored = unpackWorld(bytes, names);
assert.ok(!Object.hasOwn(restored.crew[0], "skill"));
assert.equal(restored.crew[0].xp.hunting, XP_TABLE[20]);
const worker = restored.crew[0];
rules.award(worker, "engineering", 82);
assert.equal(rules.ledger(worker)[1][0], "Engineering 1");
rules.award(worker, "engineering", 1);
assert.equal(rules.ledger(worker)[1][0], "Engineering 2");
assert.equal(rules.damage(worker), 2);
rules.award(worker, "engineering", MAX_XP);
assert.equal(worker.xp.engineering, MAX_XP);
restored.crew[1].xp = worker.xp;
assert.throws(() => unpackWorld(packWorld(restored), names), /Shared experience/);
delete restored.crew[1].xp;
for (const xp of [
  null,
  [],
  { hunting: -1 },
  { hauling: 1.5 },
  { engineering: MAX_XP + 1 },
  { smith: 1 },
]) {
  worker.xp = xp;
  assert.throws(() => unpackWorld(packWorld(restored), names), /Invalid experience/);
}

// Same first lift and quay delivery, either side of the first trade bonus.
function trip(xp) {
  const town = valley(names, true);
  for (const worker of town.crew) worker.xp = { engineering: xp, hauling: xp };
  let duration;
  for (let tick = 0; tick < 1600; tick++) {
    stepTown(town);
    if (town.raises && !duration) duration = town.duration;
    const carrier = town.crew.find((m) => m.action === "Unloading" && m.hold && m.delivered);
    if (duration && carrier) return [duration, carrier.hold];
  }
  throw Error("Expected a lift and a delivery");
}
const [duration, delay] = trip(0);
assert.deepEqual(trip(XP_TABLE[10]), [duration + 10, delay - 1]);
console.log("Shared skill curve, legacy saves, lift duration and unloading passed");

const runtime = require("./runtime.cjs");
const bundleRuntime = runtime.createRuntime(
  Function(fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules")(),
);
// Both berths are within reach. Preference comes first, then less Engineering XP.
for (const r of [runtime, bundleRuntime]) {
  const first = { index: 0, preference: 0, xp: { engineering: 200 } };
  const second = { index: 7, preference: 0, xp: { hunting: 1200, hauling: 900 } };
  const smith = () => {
    const town = { crew: [first, second], freight: { pickup: 40 } };
    r.staffAnvil(town);
    return town.freight.smith;
  };
  assert.equal(smith(), second);
  second.xp.engineering = 300;
  assert.equal(smith(), first);
  second.preference = -1;
  assert.equal(smith(), second);
}
function riskTrip(r) {
  const town = r.valley(names, true);
  town.voyage = true;
  while (town.tick < 2284) r.stepVoyage(town);
  const field = town.expedition;
  for (const scout of field.crew) assert.ok(r.fieldCommand(field, scout.name, "recall"));
  for (const text of ["sword", "gather Opal", "push"])
    assert.ok(r.fieldCommand(field, field.crew[0].name, text));
  while (town.tick < 3584) r.stepVoyage(town);
  const scout = field.crew[0];
  assert.equal(scout.pendingHunting, 0);
  assert.equal(scout.bundle, 15);
  r.stepVoyage(town);
  assert.equal(scout.pendingHunting, 1200);
  assert.equal(town.crew[0].xp.hunting, undefined);
  const saved = r.packWorld(town);
  for (const bad of [1, -1200, 1200.5, 1200 * (scout.saved + 1), null]) {
    scout.pendingHunting = bad;
    assert.throws(() => r.unpackWorld(r.packWorld(town), names), /Incompatible expedition/);
  }
  scout.pendingHunting = 1200;
  scout.earnedSkill = 1;
  assert.throws(() => r.unpackWorld(r.packGraph(town), names), /Incompatible expedition/);
  delete scout.pendingHunting;
  for (const bad of [-1, 0.5, null, scout.saved + 1]) {
    scout.earnedSkill = bad;
    assert.throws(() => r.unpackWorld(r.packGraph(town), names), /Incompatible expedition/);
  }
  scout.earnedSkill = 1;
  town.crew[0].skill = 7;
  const migrated = r.unpackWorld(r.packGraph(town), names);
  const xp = migrated.crew[0].xp.hunting;
  assert.equal(rules.damage(migrated.crew[0]), 1);
  assert.equal(xp + 1200, XP_TABLE[20]);
  assert.equal(migrated.expedition.crew[0].pendingHunting, 1200);
  assert.ok(!Object.hasOwn(migrated.expedition.crew[0], "earnedSkill"));
  const fresh = r.unpackWorld(saved, names);
  for (const run of [fresh, migrated]) {
    while (run.tick < 4934) r.stepVoyage(run);
    const before = r.unpackWorld(r.packWorld(run), names);
    for (const test of [run, before]) {
      r.stepVoyage(test);
      assert.ok(!test.expedition);
      assert.equal(test.crew[0].xp.hunting, run === fresh ? 1200 : XP_TABLE[20]);
      const after = r.unpackWorld(r.packWorld(test), names);
      r.stepVoyage(after);
      assert.equal(after.crew[0].xp.hunting, test.crew[0].xp.hunting);
    }
    assert.equal(r.packWorld(run), r.packWorld(before));
  }
  return [saved, r.packWorld(fresh), r.packWorld(migrated)];
}
assert.deepEqual(riskTrip(runtime), riskTrip(bundleRuntime));
function machine(r) {
  const city = r.valley(names, true);
  while (city.tick < 4793) r.stepTown(city);
  const crew = city.crew.filter((m) => m.role === 5);
  assert.equal(crew.length, 2);
  const prior = crew.map((m) => m.xp.hunting ?? 0);
  assert.ok(prior.every((n) => n < 4500));
  r.stepTown(city);
  assert.equal(city.packs[0].fall, 4794);
  for (const [i, m] of crew.entries()) {
    assert.ok(m.xp.hunting - prior[i] >= 4500);
    assert.equal(rules.damage(m), 2);
  }
  while (city.tick < 5200) r.stepTown(city);
  assert.ok(crew.every((m) => m.xp.hunting < 9000));
  assert.equal(city.governor, "stored");
  return r.packWorld(city);
}
assert.equal(machine(runtime), machine(bundleRuntime));
