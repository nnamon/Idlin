const assert = require("node:assert/strict");
const r = require("./runtime.cjs");
const loot = require("./loot.ts");
const { localClock } = require("./clock.cjs");
const names = require("./crew.cjs").readCrew().names;
const account = localClock(names, null, null, undefined, true, undefined, undefined, true);
assert(account.chat(names[0], "!rule defence guard if hp<=35"));
assert(!account.chat(names[1], "!rule defence guard if unknown<=35"));
assert.equal(
  r.unpackWorld(account.snapshot(), names).crew.find((m) => m.name === names[0]).plans[0].context,
  "defence",
);
function run(mode) {
  let t = r.valley(names, true, false, true);
  t.voyage = true;
  for (const m of t.crew) {
    m.guarding = mode === "guard";
    if (mode === "edge") m.zone = "edge";
    if (mode === "rules") assert(r.programs.edit(m, "rule defence guard if hp<=35"));
    if (mode === "kit")
      for (let i = 0; i < 5; i++) {
        assert.notEqual(loot.drop(t, m, true), undefined);
        loot.bank(m);
        assert(loot.order({ ...t, phase: "travel" }, m, "wear " + m.loot.at(-1).id));
      }
  }
  const checkpoints = new Set();
  let clone;
  while (!t.expedition && t.tick < 3000) {
    r.stepVoyage(t);
    if (clone) r.stepVoyage(clone);
    const moment = t.crew.some((m) => m.fallenAt === t.tick)
      ? "death"
      : t.crew.some((m) => m.blockAt > t.tick)
        ? "warning"
        : null;
    if (moment && !checkpoints.has(moment)) {
      checkpoints.add(moment);
      const s = r.packWorld(t);
      if (clone) assert.equal(r.packWorld(clone) === s, true);
      clone = r.unpackWorld(s, names);
      const air = r.unpackWorld(r.packWorld(t, true), names, [], true);
      for (const m of t.crew) {
        assert.equal(air.crew[m.index].life, m.life);
        assert.equal(air.crew[m.index].blockAt, m.blockAt);
        assert.equal(air.crew[m.index].fallenAt, m.fallenAt);
      }
    }
    for (const m of t.crew)
      if (m.fallenAt) {
        assert(!m.fighting && !m.load);
        assert(!m.loot?.some((p) => p.state === "carried"));
        assert.equal(m.deaths, 1);
      }
  }
  assert(t.expedition);
  if (clone) assert.equal(r.packWorld(t) === r.packWorld(clone), true);
  if (mode === "rules") assert.equal(checkpoints.size, 2);
  return t.crew.filter((m) => m.fallenAt).length;
}
function firstHunt(order) {
  const solo = ["Demo01"];
  const town = r.valley(solo, true, false, true);
  town.voyage = true;
  const hero = town.crew[0];
  if (order === "press") hero.guarding = false;
  if (order === "rule") assert(r.programs.edit(hero, "rule defence press if friends==0"));
  let restored;
  while (town.phase === "landing" && town.tick < 1500) {
    r.stepVoyage(town);
    if (restored) r.stepVoyage(restored);
    else if (hero.blockAt > town.tick) restored = r.unpackWorld(r.packWorld(town), solo);
  }
  assert.equal(town.phase, "boarding");
  if (!order) {
    assert(restored);
    assert.equal(r.packWorld(restored) === r.packWorld(town), true);
    assert(hero.life > 0);
    assert(hero.loot.some((piece) => piece.state === "stored"));
  } else assert(hero.fallenAt);
}
const { onTrail } = require("./breach.ts");
for (const [friends, depth] of [
  [0, 1],
  [1, 0],
]) {
  const hero = { life: 55 };
  assert.equal(onTrail(hero, 60, 10, friends, depth, "fire"), "press");
  hero.life = 35;
  assert.equal(onTrail(hero, 124, 10, friends, depth, "fire"), "guard");
}
firstHunt();
firstHunt("press");
firstHunt("rule");
const reckless = run("press");
assert(reckless > 0);
for (const mode of ["guard", "kit", "rules", "edge"]) assert(run(mode) < reckless);
console.log("Defence rules, elite casualty, recovery and resumed gear checks passed");

// Choose a replacement in a full stash during combat. The current fight
// still uses the old piece, even after a restart.
{
  const town = r.valley(names, true, false, true);
  town.voyage = true;
  const m = town.crew[0];
  for (let i = 0; i < 18; i++) {
    assert.notEqual(loot.drop(town, m, true, "titan"), undefined);
    loot.bank(m);
  }
  const old = m.loot[0];
  assert(loot.order({ ...town, phase: "travel" }, m, "wear " + old.id));
  while (!m.fighting && town.tick < 700) r.stepVoyage(town);
  assert(m.fighting);
  const candidate = m.loot.find(
    (p) => p.state === "stashed" && loot.order(town, m, "ready " + p.id),
  );
  assert(candidate);
  assert(loot.order(town, m, "ready cancel"));
  const owner = localClock(names, r.packWorld(town), null, undefined, true);
  assert.match(owner.inventory(m.name, "!risk").hint, /No room for Titan drops/);
  const cmd = "!ready " + candidate.id;
  assert(!owner.chat(town.crew[1].name, cmd));
  assert(!owner.chat(m.name, "!ready " + old.id));
  assert(owner.chat(m.name, "!ready " + m.loot[1].id));
  assert(owner.chat(m.name, cmd));
  assert(!owner.chat(m.name, "!ready 9999"));
  assert.match(owner.inventory(m.name, "!item " + candidate.id).help, /next hunt/);
  assert(!owner.frame().includes("readyGear"));
  const again = localClock(names, owner.snapshot(), null, undefined, true);
  const pending = r.unpackWorld(again.snapshot(), names);
  assert.equal(pending.crew[0].readyGear, candidate.id);
  assert.equal(pending.crew[0].loot[0].state, "worn");
  pending.crew[0].readyGear = old.id;
  assert.throws(() => r.unpackWorld(r.packWorld(pending), names), /Invalid ready gear/);
  const next = r.unpackWorld(owner.snapshot(), names);
  const restored = r.unpackWorld(again.snapshot(), names);
  while (next.phase !== "travel" && next.tick < 3000) {
    r.stepVoyage(next);
    r.stepVoyage(restored);
  }
  assert.equal(next.phase, "travel");
  assert.equal(r.packWorld(next) === r.packWorld(restored), true);
  const result = r.unpackWorld(r.packWorld(next), names).crew[0];
  assert.equal(result.readyGear, undefined);
  assert.equal(result.loot.find((p) => p.id === candidate.id).state, "worn");
  assert.equal(result.loot.find((p) => p.id === old.id).state, "stashed");
  assert.equal(loot.stashed(result.loot), 12);
  assert.equal(loot.load(result.loot), 6);
}
