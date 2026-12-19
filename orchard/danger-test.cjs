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
for (const mixed of [false, true]) {
  const town = r.valley(names, true, false, true);
  town.voyage = true;
  for (const m of town.crew) m.zone = "edge";
  if (mixed) town.crew.find((m) => m.role === 5).zone = "titan";
  const opening = town.packs[0];
  while (!opening.rank && town.tick < 1000) r.stepVoyage(town);
  assert(opening.rank);
  const award = opening.contacts.find((c) => c.serial);
  assert(award);
  const winner = town.crew.find((m) => m.name === award.name);
  assert.equal(winner.zone, "edge");
  assert.equal(winner.loot.find((p) => p.id === award.serial).item.rarity, "magic");
  const restored = r.unpackWorld(r.packWorld(town), names);
  for (let i = 0; i < 25; i++) {
    r.stepVoyage(town);
    r.stepVoyage(restored);
  }
  assert.equal(r.packWorld(town) === r.packWorld(restored), true);
  assert.equal(town.packs[0] === opening, mixed);
  if (!mixed) {
    while (town.phase === "landing" && town.tick < 1600) r.stepVoyage(town);
    assert.equal(town.phase, "boarding");
    assert(
      town.crew.every(
        (m) => !m.fallenAt && (m.loot ?? []).filter((p) => p.item.rarity === "magic").length <= 1,
      ),
    );
    assert(winner.loot.some((p) => p.id === award.serial && p.state === "stored"));
  }
}
const reckless = run("press");
assert(reckless > 0);
for (const mode of ["guard", "kit", "rules", "edge"]) assert(run(mode) < reckless);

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
  assert.match(owner.inventory(m.name, "!bag").help, /Full.*!salvage N destroys/);
  const bag = localClock(names, owner.snapshot(), null, undefined, true);
  assert(bag.chat(m.name, "!salvage " + candidate.id));
  assert.match(bag.inventory(m.name, "!risk").hint, /Trail bag full.*Room for 1\/3 Titan/);
  const queued = m.loot[1];
  assert(bag.chat(m.name, "!ready " + queued.id));
  assert(!bag.chat(m.name, "!stash " + queued.id));
  const advice = bag.inventory(m.name, "!bag");
  const long = m.loot.map((p, i) => ({ ...p, id: Number.MAX_SAFE_INTEGER - i }));
  const compact = loot.inventory({ ...m, loot: long }, false, "!bag");
  assert(compact.help.length + 1 + compact.example.length <= 280);
  for (const p of long.slice(-3)) assert(compact.help.includes("#" + p.id));
  const move = advice.help.match(/!stash (\d+)/);
  assert(move);
  assert(!bag.chat(town.crew[1].name, move[0]));
  assert(bag.chat(m.name, move[0]));
  assert(!bag.chat(m.name, move[0]));
  assert.doesNotMatch(bag.inventory(m.name, "!risk").hint, /Trail bag full/);
  assert.doesNotMatch(bag.inventory(m.name, "!bag").help, /Full/);
  const saved = r.unpackWorld(bag.snapshot(), names);
  const hunter = saved.crew[m.index];
  assert.equal(hunter.readyGear, queued.id);
  const stashed = hunter.loot.find((p) => p.id === Number(move[1]));
  assert.equal(stashed.state, "stashed");
  assert.deepEqual(stashed.item, m.loot.find((p) => p.id === stashed.id).item);
  assert.notEqual(loot.drop(saved, hunter), undefined);
  assert.equal(loot.load(hunter.loot), loot.capacity);
  assert.equal(loot.drop(saved, hunter), undefined);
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

// Find an actual rare pulse, then compare identical warnings with and
// without its interrupt. Only the first pulse can draw on the escorts.
{
  const frost = require("./frost.ts");
  const t = r.valley(names, true, false, true);
  t.voyage = true;
  let leader;
  while (t.tick < 12000 && !leader) {
    r.stepVoyage(t);
    if (t.phase !== "landing" || t.expedition) continue;
    leader = t.packs.find(
      (p) => p.rank && !p.spent && t.tick === p.entry + 49 && frost.shockwave(p),
    );
  }
  assert(leader);
  const role = t.packs.indexOf(leader) + 5;
  const index = t.crew.findIndex((m) => m.role === role && m.fighting);
  assert(index >= 0);
  const before = r.packWorld(t);
  const pulse = (mode) => {
    const town = r.unpackWorld(before, names);
    const m = town.crew[index];
    const pack = town.packs[role - 5];
    if (mode === "snare") pack.snare = index;
    if (mode === "guard") assert(r.programs.edit(m, "rule defence guard if rare==1"));
    r.stepVoyage(town);
    assert.equal(m.blockAt === pack.entry + 64, mode === "guard");
    const copy = mode === "guard" ? r.unpackWorld(r.packWorld(town), names) : null;
    for (let tick = 0; tick < 14; tick++) {
      r.stepVoyage(town);
      if (copy) r.stepVoyage(copy);
    }
    if (copy) assert.equal(r.packWorld(town) === r.packWorld(copy), true);
    assert.equal(m.woundedAt, town.tick);
    return m.life;
  };
  const exposed = pulse("press");
  assert.equal(pulse("snare") - exposed, 16);
  assert(pulse("guard") > pulse("snare"));
  const m = { life: 55, identity: 1 };
  assert(r.programs.edit(m, "rule defence guard if rare==1"));
  assert.equal(onTrail(m, 114, 0, 1, 4, "fire", true), "press");
}
console.log("Defence rules, rare pulses, casualties and departure gear passed");
