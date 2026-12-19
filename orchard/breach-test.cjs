const assert = require("node:assert/strict");
const { localClock } = require("./clock.cjs");
const r = require("./runtime.cjs");
const loot = require("./loot.ts");
const names = require("./crew.cjs").readCrew().names;
const owner = localClock(names, null, null, undefined, true);
owner.prepareHeroes();
assert(!owner.chat(names[0], "!risk unknown"));
assert(!owner.chat("unknown", "!risk titan"));
assert(owner.chat(names[0], "!risk edge"));
assert(owner.chat(names[0], "!risk guard"));
assert.match(owner.inventory(names[0], "!risk").hint, /edge · guard/);
assert.match(owner.inventory(names[1], "!risk").hint, /press/);
const t = r.unpackWorld(owner.snapshot(), names);
while (!t.expedition && t.tick < 5000) r.stepVoyage(t);
const atRisk = t.crew[0];
const prior = atRisk.deaths ?? 0;
for (const i of [0, 3]) {
  const m = t.crew[i];
  assert.notEqual(loot.drop(t, m), undefined);
  loot.bank(m);
  assert(loot.order({ ...t, expedition: null }, m, "wear " + m.loot.at(-1).id));
  t.expedition.crew[i].loot = loot.worn(m);
}
const protectedId = loot.worn(t.crew[3])[0].id;
const stake = loot.worn(atRisk)[0].id;
assert(r.breach.order(atRisk, "risk titan"));
while (!t.expedition?.breach && t.tick < 5000) r.stepVoyage(t);
const b = t.expedition.breach;
const seat = t.crew.findIndex((m) => m.name === names[0]);
assert.equal(b.party[seat].zone, 0);
assert(r.breach.order(t.crew[seat], "risk titan"));
assert.equal(b.party[seat].zone, 0);
assert(!r.fieldCommand(t.expedition, names[0], "home", t));
while (b.bands[2].charge > 10 && b.tick < 160) r.stepVoyage(t);
assert.equal(b.bands[2].charge, 10);
assert(r.breach.order(atRisk, "risk edge"));
assert(b.party[0].wager && !b.party[3].wager);
const saved = r.packWorld(t);
const privateRun = localClock(names, saved, null, undefined, true);
const other = privateRun.inventory(t.crew[3].name, "!risk").hint;
assert.match(other, /gear protected/);
assert(privateRun.chat(atRisk.name, "!risk guard"));
assert.match(
  privateRun.inventory(atRisk.name, "!risk").hint,
  /Now · titan .* HP · gear at stake.*Next breach · edge · guard/,
);
assert(privateRun.chat(atRisk.name, "!risk auto"));
const reset = localClock(names, privateRun.snapshot(), null, undefined, true);
assert.match(
  reset.inventory(atRisk.name, "!risk").hint,
  /gear at stake.*Next breach · titan \(auto\) · press/,
);
assert.equal(reset.inventory(t.crew[3].name, "!risk").hint, other);
const resetWorld = r.unpackWorld(reset.snapshot(), names);
assert.equal(resetWorld.crew[0].guarding, undefined);
assert.equal(resetWorld.crew[0].zone, undefined);
assert.deepEqual(resetWorld.expedition.breach, b);
const veteran = r.unpackWorld(saved, names);
const field = veteran.expedition;
field.breach = r.breach.start(veteran.crew, 12);
assert.equal(field.breach.tier, 1);
while (field.breach.bands[2].charge > 10 && field.breach.tick < 160) r.stepVoyage(veteran);
const warning = r.unpackWorld(r.packWorld(veteran), names);
assert.equal(warning.expedition.breach.tier, 1);
assert.equal(r.unpackWorld(r.packWorld(veteran, true), names, [], true).expedition.breach.tier, 1);
for (let i = 0; i < 40; i++) {
  r.stepVoyage(veteran);
  r.stepVoyage(warning);
}
assert.equal(r.packWorld(veteran) === r.packWorld(warning), true);
assert.throws(
  () => r.breach.validate({ ...b, tier: 5 }, names.length, t.expedition.tick, t.tick),
  /Invalid breach/,
);
// The arrival chooses the Titan. Restoring a previous encounter must never reroll it.
for (const trip of [12, 18, 24, 30, 36]) {
  const world = r.unpackWorld(saved, names);
  const raid = r.breach.start(world.crew, trip);
  world.expedition.breach = raid;
  const ice = trip === 24 || trip === 36;
  assert.equal(!!raid.rime, ice);
  while (raid.bands[2].charge > 10 && raid.tick < 160) r.stepVoyage(world);
  assert(raid.tick < 160);
  const restored = r.unpackWorld(r.packWorld(world), names);
  assert.equal(!!restored.expedition.breach.rime, ice);
  assert.equal(
    !!r.unpackWorld(r.packWorld(world, true), names, [], true).expedition.breach.rime,
    ice,
  );
  if (ice) {
    const old = r.unpackWorld(r.packWorld(world), names);
    delete old.expedition.breach.rime;
    assert.equal(r.unpackWorld(r.packWorld(old), names).expedition.breach.rime, undefined);
  }
  for (let n = 0; n < 100; n++) {
    r.stepVoyage(world);
    r.stepVoyage(restored);
  }
  assert(r.packWorld(world) === r.packWorld(restored));
}
assert.throws(
  () => r.breach.validate({ ...b, tier: 4, rime: false }, names.length, t.expedition.tick, t.tick),
  /Invalid breach/,
);
function iceHit(attack, adds) {
  const town = r.valley(names, true, false, true);
  for (const m of town.crew) {
    m.zone = "titan";
    m.guarding = false;
  }
  const raid = r.breach.start(town.crew, 24),
    queen = raid.bands[2];
  raid.tick = 80;
  queen.charge = 1;
  queen.attack = attack;
  for (const h of raid.party) h.strike = 80;
  for (const f of queen.flankers.slice(adds)) {
    f.health = 0;
    f.fall = 80;
  }
  town.tick = 81;
  r.breach.step(town, raid);
  return [raid.party[0].max - raid.party[0].hp, queen.charge];
}
assert.deepEqual(iceHit(0, 0), [21, 36]);
assert.deepEqual(iceHit(0, 6), [39, 36]);
assert.deepEqual(iceHit(1, 6), [27, 54]);
const copy = r.unpackWorld(saved, names);
assert.deepEqual(r.unpackWorld(r.packWorld(t, true), names, [], true).expedition.breach, b);
for (const change of [
  (x) => (x.party[0].hp = -1),
  (x) => (x.bands[2].charge = 0),
  (x) => x.bands[1].flankers.pop(),
  (x) => x.effects.push({ at: x.tick, index: 500 }),
]) {
  const invalid = structuredClone(b);
  change(invalid);
  assert.throws(
    () => r.breach.validate(invalid, names.length, t.expedition.tick, t.tick),
    /Invalid breach/,
  );
}
const awards = new Set();
while (t.expedition && t.tick < 7000) {
  r.stepVoyage(t);
  r.stepVoyage(copy);
  for (const e of b.effects)
    if (e.serial) {
      const item = t.crew[e.index].loot.find((p) => p.id === e.serial);
      assert.equal(item.item.rarity, e.rarity);
      assert.equal(item.state, "stored");
      awards.add(e.serial);
    }
}
assert(!t.expedition && awards.size);
assert.equal(r.packWorld(t) === r.packWorld(copy), true);
assert(b.party.some((h) => !h.hp));
assert(b.party[seat].hp);
assert.equal(atRisk.deaths, prior + 1);
assert(t.lastBasin.fallen.includes(atRisk.name));
assert.equal(loot.worn(atRisk).length, 0);
assert(Object.keys(atRisk.lastKitLoss).some((k) => k.startsWith("#" + stake + " ")));
assert.equal(loot.worn(t.crew[3])[0].id, protectedId);
assert.deepEqual(
  t.lastBasin.fallen,
  t.crew.filter((m) => !b.party[m.index].hp).map((m) => m.name),
);
r.unpackWorld(r.packWorld(t), names);
function battle(n, guarding, kit, trained, journeys = 6) {
  const town = r.valley(
    Array.from({ length: n }, (_, i) => "Demo" + String(i + 1).padStart(2, "0")),
    true,
  );
  town.phase = "travel";
  town.journeys = 6;
  town.tick = 20000;
  for (const m of town.crew) {
    m.zone = "titan";
    m.guarding = guarding;
    if (kit)
      for (let i = 0; i < 5; i++) {
        assert.notEqual(loot.drop(town, m, true), undefined);
        loot.bank(m);
        assert(loot.order(town, m, "wear " + m.loot.at(-1).id));
      }
    if (trained) {
      m.xp = { hunting: 500000 };
      m.stormCasts = m.frostCasts = 80;
      m.castAt = 10000;
    }
  }
  const fight = r.breach.start(town.crew, journeys);
  while (!fight.end && fight.tick <= r.breach.limit) {
    town.tick++;
    r.breach.step(town, fight);
  }
  assert(fight.end);
  r.breach.validate(fight, n, r.breach.opening, town.tick);
  return fight;
}
for (const n of [15, 100]) {
  const winter = battle(n, true, false, true, 36);
  assert(winter.rime);
  assert.equal(winter.bands[2].phase, 3);
  assert.equal(winter.bands[2].hp, 0);
  const deep = battle(n, false, false, true, 600);
  assert.equal(deep.tier, 4);
  if (n === 15) assert(deep.bands[2].hp > 0);
  assert(deep.party.every((h) => h.hp < 20));
  const defended = battle(n, true, false, true, 30);
  assert.equal(defended.bands[2].hp, 0);
  assert(defended.party.every((h, i) => h.hp > deep.party[i].hp));
  const bare = battle(n, false, false, false);
  assert(bare.party.every((h) => !h.hp));
  const guarded = battle(n, true, false, false);
  assert(guarded.tick > bare.tick);
  assert(guarded.bands[2].hp < bare.bands[2].hp);
  assert(battle(n, false, true, false).bands[2].hp < bare.bands[2].hp);
  const win = battle(n, false, false, true);
  assert.equal(win.bands[2].phase, 3);
  assert.equal(win.bands[2].hp, 0);
  assert.equal(win.effects.filter((e) => e.serial).length, 3 * n);
}
// A return trip earns its power and fills the bags through actual hunts.
const trip = r.valley(names, true, false, true);
trip.voyage = true;
for (let attempt = 1; attempt <= 2; attempt++) {
  while (!trip.expedition?.breach && trip.tick < 24000) r.stepVoyage(trip);
  const fight = trip.expedition.breach;
  if (attempt === 1) {
    while (trip.expedition) r.stepVoyage(trip);
    assert(fight.bands[2].hp > 0);
    continue;
  }
  const before = r.packWorld(trip);
  const restored = r.unpackWorld(before, names);
  const start = trip.nextLoot;
  while (!fight.end && fight.tick <= r.breach.limit) {
    r.stepVoyage(trip);
    r.stepVoyage(restored);
  }
  assert.equal(fight.bands[2].hp, 0);
  assert.equal(r.packWorld(restored) === r.packWorld(trip), true);
  const beams = fight.effects.filter((e) => e.zone === 2 && e.serial);
  const winners = fight.party.filter((h) => h.zone === 2 && h.hp);
  assert(winners.length);
  assert.equal(beams.length, winners.length * 3);
  assert.equal(new Set(beams.map((e) => e.serial)).size, beams.length);
  const after = r.unpackWorld(r.packWorld(trip), names);
  for (const e of beams) {
    assert(e.serial >= start);
    const piece = after.crew[e.index].loot.find((p) => p.id === e.serial);
    assert.equal(piece.item.rarity, e.rarity);
    assert.equal(piece.state, "stashed");
  }
  while (trip.expedition) {
    r.stepVoyage(trip);
    r.stepVoyage(after);
  }
  assert.equal(r.packWorld(after) === r.packWorld(trip), true);
  const m = trip.crew[beams[0].index];
  assert.equal(loot.load(m.loot), loot.capacity);
  assert.equal(loot.drop(trip, m), undefined);
  while (loot.stashed(m.loot) < loot.stashCapacity)
    assert.notEqual(loot.drop(trip, m, true, "titan"), undefined);
  const full = r.packWorld(trip);
  assert.equal(loot.drop(trip, m, true, "titan"), undefined);
  assert.equal(r.packWorld(trip) === full, true);
  r.unpackWorld(full, names);
}
// Two guards can save a wounded attacker from lightning. Fire ignores cover.
function volley(attack, guards) {
  const squad = r.valley(names.slice(0, 4), true, false, true);
  for (const m of squad.crew) {
    m.zone = "titan";
    m.school = "sun";
    m.guarding = m.index < guards;
  }
  const fight = r.breach.start(squad.crew);
  fight.tick = 80;
  const king = fight.bands[2];
  king.attack = attack;
  king.charge = 1;
  king.phase = 2;
  for (const [i, h] of fight.party.entries()) h.strike = i < guards ? 50 : 80;
  fight.party[3].hp = 18;
  squad.tick = 81;
  r.breach.step(squad, fight);
  assert.equal(king.slam, 81);
  assert.equal(fight.party.filter((h) => h.guard === 81).length, guards);
  return fight.party[3];
}
assert.equal(volley(1, 0).hp, 0);
assert.equal(volley(1, 2).hp, 3);
assert.equal(volley(2, 2).hp, 0);
console.log("Basin risk, warning resume, deaths and Titan rewards passed");
