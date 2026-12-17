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
  const fall = 799;
  advance(t, fall - 1);
  const full = r.unpackWorld(r.packWorld(t), names);
  const hunter = full.crew[43];
  for (let i = 0; i < 6; i++) assert.notEqual(rules.loot.drop(full, hunter), undefined);
  advance(full, fall);
  assert.equal(hunter.loot.length, 6);
  assert.equal(full.packs[2].contacts.filter((c) => c.serial).length, 11);
  assert.ok(!full.packs[2].contacts.some((c) => c.serial && c.name === hunter.name));
  advance(t, fall);
  const events = t.packs[2].contacts;
  const awards = events.filter((c) => c.serial);
  assert.deepEqual(
    awards.map((c) => c.rare),
    [false, false, false, false, false, false, false, false, true, false, true, true],
  );
  for (const c of awards) {
    const item = t.crew.find((m) => m.name === c.name).loot.find((p) => p.id === c.serial).item;
    assert.equal(c.rare, item.rarity === "rare");
  }
  const saved = r.packWorld(t);
  const replay = r.unpackWorld(saved, names);
  assert.equal(r.packWorld(replay, true), r.packWorld(t, true));
  const old = JSON.parse(saved);
  for (const c of old.town.packs[2].contacts) {
    delete c.damage;
    delete c.finish;
  }
  const legacy = r.unpackWorld(JSON.stringify(old), names);
  const earlier = events.find((c) => c.damage);
  assert.equal(rules.combat.followedHit(legacy.packs[2], earlier.name, earlier.at), undefined);
  const hitIndex = events.findIndex((c) => c.damage);
  for (const bad of [
    { damage: 0 },
    { damage: -1 },
    { damage: 1.5 },
    { damage: "2" },
    { finish: false },
    { damage: undefined, finish: true },
  ]) {
    const data = JSON.parse(saved);
    Object.assign(data.town.packs[2].contacts[hitIndex], bad);
    assert.throws(() => r.unpackWorld(JSON.stringify(data), names), /combat/);
  }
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
    { damage: 1 },
    { finish: true },
    { at: fall + 1 },
    { at: fall - rules.combat.lifetime },
    { crit: false },
    { serial: 0 },
    { rare: null },
  ]) {
    const data = JSON.parse(saved);
    Object.assign(data.town.packs[2].contacts.at(-1), bad);
    assert.throws(() => r.unpackWorld(JSON.stringify(data), names), /combat/);
  }
  advance(t, fall + rules.combat.lifetime);
  advance(replay, fall + rules.combat.lifetime);
  assert.equal(t.packs[2].contacts, undefined);
  assert.equal(r.packWorld(replay), r.packWorld(t));
  advance(t, 7679);
  assert.deepEqual(
    t.packs[2].contacts.filter((c) => c.at === 7679).map((c) => c.name),
    [
      "Demo02",
      "Demo03",
      "Demo17",
      "Demo24",
      "Demo55",
      "Demo02",
      "Demo03",
      "Demo08",
      "Demo09",
      "Demo14",
      "Demo17",
      "Demo24",
      "Demo45",
      "Demo46",
      "Demo54",
      "Demo55",
    ],
  );

  const pack = t.packs[2];
  const hitAt = (name, at) => rules.combat.followedHit(pack, name, at);
  assert.equal(hitAt("Demo02", 7679).damage, 6);
  assert.equal(hitAt("Demo03", 7679).damage, 3);
  assert.equal(hitAt("Demo08", 7679)?.at === 7679, false);
  assert.equal(hitAt("Demo55", 7679).damage, 2);
  assert.equal(hitAt("Demo55", 7679).finish, true);
  assert.equal(hitAt("Demo55", 7687).at, 7679);
  assert.equal(hitAt("Demo55", 7688), undefined);
  assert.equal(hitAt("Demo55", 7678)?.at === 7679, false);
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
  rules.combat.impact(trip.packs[0], trip.tick, archer.name, false, 1, 1);
  assert.ok(r.fieldCommand(trip.expedition, archer.name, "gather Opal"));
  advance(trip, 2794);
  assert.equal(trip.packs[0].contacts, undefined);
  const shot = trip.expedition.shots.find((s) => s.shooter === archer.name && s.arrival === 513);
  assert.equal(shot.crit, true);
  assert.equal(shot.damage, 5);
  const missed = r.unpackWorld(r.packWorld(trip), roster);
  const late = missed.expedition.shots.find((s) => s.shooter === archer.name && s.arrival === 513);
  late.site.hp = 0;
  advance(missed, 2797);
  assert.equal(rules.combat.followedHit(late.site, archer.name, 513), undefined);
  const before = shot.site.hp;
  const reload = r.unpackWorld(r.packWorld(trip), roster);
  for (const run of [trip, reload]) {
    advance(run, 2796);
    const site = run.expedition.sites.find((s) => s.id === "opal");
    assert.equal(site.hp, before);
    assert.equal(site.contacts, undefined);
    r.stepVoyage(run);
    assert.equal(site.hp, before - 5);
    assert.equal(rules.combat.followedHit(site, archer.name, 513).crit, true);
    assert.deepEqual(site.contacts, [{ at: 513, name: archer.name, crit: true, damage: 5 }]);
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
