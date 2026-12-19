const assert = require("node:assert/strict");
const { localClock } = require("./clock.cjs");
const r = require("./runtime.cjs");
const names = require("./crew.cjs").readCrew().names;
const actor = {};
assert(r.heroes.equip(actor, "hero storm"));
const pack = { flankers: [9, 3, 8, 9].map((health) => ({ health, windup: 4 })) };
const chain = r.heroes.cast(actor, 100, pack, 13, 0);
assert.equal(chain.mark.arcs, 6);
assert.deepEqual(
  pack.flankers.map((m) => m.health),
  [9, 0, 5, 9],
);
assert.equal(pack.flankers[1].fall, 13);
assert(r.heroes.equip(actor, "hero frost"));
assert.equal(r.heroes.cast(actor, 131, pack, 44, 0), undefined);
assert.equal(r.heroes.cast(actor, 132, pack, 45, 0).mark.spell, "frost");
assert.equal(pack.rootUntil, 51);
assert.deepEqual(
  pack.flankers.map((m) => m.windup),
  [9, 4, 9, 9],
);
r.heroes.cast({ school: "frost" }, 132, pack, 45, 0);
assert.equal(pack.flankers[0].windup, 9);
r.heroes.equip(actor, "hero storm");
for (let i = 1; i <= 7; i++) r.heroes.cast(actor, 132 + 32 * i, {}, i);
assert.match(r.heroes.describe(actor), /Lightning 2/);
assert.equal(r.heroes.cast(actor, 400, {}, 1).bonus, 4);
assert.throws(() => r.heroes.validate({ ...actor, castAt: 401 }, 400), /practice/);
assert.throws(
  () => r.heroes.validate({ school: "storm", stormCasts: 42, castAt: 50 }, 50),
  /practice/,
);

const owner = localClock(names, null, null, undefined, true);
const legacy = owner.snapshot();
assert(!owner.chat(names[0], "!hero fire"));
assert(!owner.chat("unknown", "!hero frost"));
assert.equal(owner.snapshot(), legacy);
for (const m of r.unpackWorld(legacy, names).crew) {
  assert(owner.chat(m.name, m.index % 2 ? "!hero storm" : "!hero frost"));
  assert.match(owner.inventory(m.name, "!hero").hint, m.index % 2 ? /Stormcaller/ : /Frostbinder/);
}
let t = r.unpackWorld(owner.snapshot(), names);
const uninterrupted = r.unpackWorld(owner.snapshot(), names);
const seen = new Set();
while (t.tick < 5000 && seen.size < 4) {
  // A saved farm expedition already in progress keeps its original rules.
  for (const world of [t, uninterrupted]) {
    if (world.expedition?.tick === 0) {
      const schools = world.crew.map((m) => m.school);
      for (const m of world.crew) delete m.school;
      r.stepVoyage(world);
      world.crew.forEach((m, i) => {
        m.school = schools[i];
      });
    }
  }
  r.stepVoyage(t);
  r.stepVoyage(uninterrupted);
  const f = t.expedition;
  for (const enemy of f?.sites ?? t.packs) {
    if (!(t.expedition?.sites ?? t.packs).includes(enemy)) break;
    for (const hit of enemy.contacts ?? []) {
      if (!hit.spell || hit.at !== (f ?? t).tick) continue;
      const key = (f ? "field" : "trail") + hit.spell;
      if (seen.has(key)) continue;
      seen.add(key);
      const member = t.crew.find((m) => m.name === hit.name);
      assert.equal(member.castAt, t.tick);
      assert.equal(member.school, hit.spell);
      const saved = r.packWorld(t);
      const resumed = r.unpackWorld(saved, names);
      const air = r.unpackWorld(r.packWorld(t, true), names, [], true);
      const target = f
        ? air.expedition.sites[f.sites.indexOf(enemy)]
        : air.packs[t.packs.indexOf(enemy)];
      assert(
        target.contacts.some(
          (c) => c.name === hit.name && c.spell === hit.spell && c.arcs === hit.arcs,
        ),
      );
      assert.equal(r.packWorld(uninterrupted) === r.packWorld(resumed), true);
      t = resumed;
      break;
    }
  }
}
assert.equal(seen.size, 4);
console.log("Storm and frost casts reached the trails, Basin and broadcast");
