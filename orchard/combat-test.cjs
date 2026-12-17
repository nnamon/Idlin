const assert = require("node:assert/strict");
const fs = require("node:fs");
const runtime = require("./runtime.cjs");
const bundle = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();
const names = Array.from({ length: 64 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
for (const rules of [require("./rules.ts"), bundle]) {
  const r = runtime.createRuntime(rules);
  const t = r.valley(names, true);
  t.voyage = true;
  const advance = (town, tick) => {
    while (town.tick < tick) r.stepVoyage(town);
  };
  advance(t, 795);
  const full = r.unpackWorld(r.packWorld(t), names);
  const hunter = full.crew[43];
  for (let i = 0; i < 6; i++) assert.notEqual(rules.loot.drop(full, hunter), undefined);
  advance(full, 796);
  assert.equal(hunter.loot.length, 6);
  assert.equal(full.packs[2].contacts.filter((c) => c.serial).length, 5);
  assert.ok(!full.packs[2].contacts.some((c) => c.serial && c.name === hunter.name));
  advance(t, 796);
  const events = t.packs[2].contacts;
  const awards = events.filter((c) => c.serial);
  assert.deepEqual(
    awards.map((c) => c.rare),
    [true, false, false, false, false, false],
  );
  for (const c of awards) {
    const item = t.crew.find((m) => m.name === c.name).loot.find((p) => p.id === c.serial).item;
    assert.equal(c.rare, item.rarity === "rare");
  }
  const saved = r.packWorld(t);
  const replay = r.unpackWorld(saved, names);
  assert.equal(r.packWorld(replay, true), r.packWorld(t, true));
  const oversized = Array(names.length * 2 * rules.combat.lifetime + 1).fill(awards[0]);
  for (const [invalid, error] of [
    [{}, /checkpoint list/],
    [[], /Invalid combat history/],
    [[awards[0], awards[0]], /Duplicate combat contact/],
    [oversized, /Invalid combat history/],
  ]) {
    const data = JSON.parse(saved);
    data.town.packs[2].contacts = invalid;
    assert.throws(() => r.unpackWorld(JSON.stringify(data), names), error);
  }
  for (const bad of [
    { name: "ghost" },
    { at: 797 },
    { at: 776 },
    { crit: false },
    { serial: 0 },
    { rare: null },
  ]) {
    const data = JSON.parse(saved);
    Object.assign(data.town.packs[2].contacts.at(-1), bad);
    assert.throws(() => r.unpackWorld(JSON.stringify(data), names), /combat/);
  }
  advance(t, 816);
  advance(replay, 816);
  assert.equal(t.packs[2].contacts, undefined);
  assert.equal(r.packWorld(replay), r.packWorld(t));
  advance(t, 9351);
  assert.deepEqual(
    t.packs[2].contacts.filter((c) => c.at === 9351).map((c) => c.name),
    ["Demo07", "Demo11", "Demo22", "Demo26"],
  );

  // Take a snapshot while the projectile is still airborne. The crit was
  // rolled on release, and only landing it can make a contact.
  const roster = require("./crew.cjs").readCrew().names;
  const trip = r.valley(roster, true);
  trip.voyage = true;
  const archer = trip.crew.find((m) => m.name === "moss_and_mud");
  assert.ok(r.issueOrder(trip, archer.name, "bow"));
  advance(trip, 2283);
  // Exercise later landings from the same boarding tick.
  for (const [journeys, extra] of [
    [0, 0],
    [12, 2],
    [42, 8],
  ]) {
    const later = r.unpackWorld(r.packWorld(trip), roster);
    later.journeys = journeys;
    r.stepVoyage(later);
    const opal = later.expedition.sites.find((s) => s.id === "opal");
    assert.equal(opal.hp, opal.yieldSize + 3 + extra);
    assert.equal(later.expedition.sites.find((s) => !s.danger).hp, 0);
  }
  rules.loot.drop(trip, archer);
  const bow = archer.loot.at(-1);
  assert.equal(rules.loot.weaponStyle(bow), "Bow");
  bow.state = "worn";
  advance(trip, 2284);
  rules.combat.impact(trip.packs[0], trip.tick, archer.name);
  assert.ok(r.fieldCommand(trip.expedition, archer.name, "gather Opal"));
  advance(trip, 2794);
  assert.equal(trip.packs[0].contacts, undefined);
  const shot = trip.expedition.shots.find((s) => s.shooter === archer.name && s.arrival === 513);
  assert.equal(shot.crit, true);
  assert.equal(shot.damage, 5);
  const before = shot.site.hp;
  const reload = r.unpackWorld(r.packWorld(trip), roster);
  for (const run of [trip, reload]) {
    advance(run, 2796);
    const site = run.expedition.sites.find((s) => s.id === "opal");
    assert.equal(site.hp, before);
    assert.equal(site.contacts, undefined);
    r.stepVoyage(run);
    assert.equal(site.hp, before - 5);
    assert.deepEqual(site.contacts, [{ at: 513, name: archer.name, crit: true }]);
  }
  assert.equal(r.packWorld(trip, true), r.packWorld(reload, true));

  const sample = (id, base, lines = [], state = "stored") => ({
    id,
    state,
    item: { base, level: 20, lines, rarity: "magic" },
  });
  const actor = {
    name: "Taylor",
    identity: 3,
    style: "Sword",
    loot: [sample(1, "long_blade", [], "worn")],
  };
  const inspect = (p) => rules.loot.inspection(actor, p, 3, 24);
  const gain = inspect(sample(2, "long_blade", [{ line: "crit", value: 3, tier: 5 }]));
  assert.equal(gain.replaces, 1);
  const [hit, crit] = gain.stats;
  assert.equal(hit.previous, hit.value);
  assert.deepEqual([crit.previous, crit.value, crit.benefit], [5, 8, 1]);
  const wrong = inspect(sample(3, "long_bow", [{ line: "fire", value: 1, tier: 6 }]));
  assert.ok(
    wrong.inactive && wrong.stats.length && wrong.stats.every((row) => row.previous === undefined),
  );
  const mantle = inspect({
    id: 4,
    state: "stored",
    item: { base: "silver_mantle", rarity: "tailored", lines: [] },
  });
  assert.deepEqual(
    mantle.stats.map((row) => [row.value, row.benefit]),
    [
      [-4, 1],
      [7, 1],
    ],
  );
  actor.style = "Musket";
  const faster = inspect(sample(5, "musket")).stats.find((row) => row.label === "Cycle");
  assert.ok(faster.value < faster.previous && faster.benefit === 1);
}
