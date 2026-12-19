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
function battle(n, guarding, kit, trained) {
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
  const fight = r.breach.start(town.crew);
  while (!fight.end && fight.tick <= r.breach.limit) {
    town.tick++;
    r.breach.step(town, fight);
  }
  assert(fight.end);
  r.breach.validate(fight, n, r.breach.opening, town.tick);
  return fight;
}
for (const n of [15, 100]) {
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
console.log("Basin risk, warning resume, deaths and Titan rewards passed");
