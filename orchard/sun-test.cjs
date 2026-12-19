const assert = require("node:assert/strict");
const r = require("./runtime.cjs");
const loot = require("./loot.ts");
const names = require("./crew.cjs").readCrew().names;
const t = r.valley(names, true, false, true);
t.voyage = true;
const hero = t.crew[0];
assert(r.heroes.equip(hero, "hero sun"));
const group = () => ({ flankers: Array.from({ length: 5 }, () => ({ health: 10, windup: 0 })) });
const target = group(),
  actor = { school: "sun" };
const first = r.heroes.cast(actor, 1, target, 1, 2);
assert.deepEqual(
  target.flankers.map((m) => m.health),
  [10, 8, 10, 8, 10],
);
assert.equal(first.damage, 4);
assert(!r.heroes.cast(actor, 32, target, 32, 2));
for (let n = 1; n < 25; n++) r.heroes.cast(actor, 1 + 32 * n, group(), n, 2);
assert.match(r.heroes.describe(actor), /Twin Cleave/);
const trained = r.heroes.cast(actor, 801, group(), 801, 2);
assert(trained.mark.twin && trained.damage > first.damage && trained.bonus > first.bonus);
for (const rarity of ["rare", "unique"]) {
  const town = r.valley(names, true);
  town.phase = "travel";
  town.journeys = 12;
  const m = town.crew[0];
  m.school = "frost";
  let item;
  for (let n = 0; n < 500; n++) {
    loot.drop(town, m);
    loot.bank(m);
    item = m.loot.at(-1);
    if (item.item.rarity === rarity) break;
    assert(loot.order(town, m, "discard " + item.id));
  }
  assert.equal(item.item.rarity, rarity);
  const before = r.heroes.cast(m, 1, group(), 1, 2);
  assert(!before.mark.ember);
  assert(loot.order(town, m, "wear " + item.id));
  assert.match(r.heroes.describe(m), rarity === "unique" ? /Unique embers/ : /Rare embers/);
  const proc = r.heroes.cast(m, 33, group(), 33, 2);
  assert.equal(proc.mark.ember, rarity === "rare" ? 1 : 2);
  assert(proc.bonus > before.bonus);
  assert.equal(proc.damage, rarity === "rare" ? 0 : 8);
}
let trail = false,
  basin = false;
while (!basin && t.tick < 4000) {
  r.stepVoyage(t);
  const b = t.expedition?.breach;
  const cast = b
    ? b.effects.find((e) => e.spell === "sun")
    : t.packs.flatMap((p) => p.contacts ?? []).find((c) => c.spell === "sun");
  if (!cast || (!b && trail)) continue;
  const save = r.packWorld(t),
    copy = r.unpackWorld(save, names);
  assert.equal(r.packWorld(copy) === save, true);
  const air = r.unpackWorld(r.packWorld(t, true), names, [], true);
  assert.equal(air.crew[0].sunCasts, hero.sunCasts);
  if (b) basin = true;
  else trail = true;
}
assert(trail && basin);
console.log("Cleave reaches both fights, gains a second sweep and checks worn gear");
