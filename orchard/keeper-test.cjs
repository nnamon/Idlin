const assert = require("node:assert/strict");
const fs = require("node:fs");
const native = require("./runtime.cjs");
const { names } = require("./crew.cjs").readCrew();
const { OP, runDecision } = require("../packages/sim/src/vm.ts");
const bundle = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();

for (const combat of [require("./combat.ts"), bundle.combat]) {
  for (const [journeys, engine, hits, fighters, expected] of [
    [30, "reaper", 2, 1, 27],
    [36, "reaper", 1, 1, 27],
    [36, "sower", 2, 1, 27],
    [36, "reaper", 2, 2, 27],
    [36, "reaper", 2, 1, 26],
  ]) {
    const site = { engine, hits, charge: 0, rootUntil: 8 };
    assert.equal(combat.basinStrike(journeys, site, fighters, 7), false);
    assert.equal(site.charge, 28);
    combat.basinStrike(journeys, site, fighters, 8);
    assert.equal(site.charge, expected);
    site.charge = 11;
    combat.basinStrike(journeys, site, fighters, 9);
    assert.equal(site.charge, 10);
  }
  const drill = { engine: "sower", hits: 0, hp: 10 };
  const bow = { site: drill, style: "Bow", state: "fight" };
  const sword = { ...bow, style: "Sword" };
  const pair = [bow, { ...bow, style: "Briar" }];
  assert.equal(combat.drillGuard(24, drill, pair), 0);
  assert.equal(combat.drillGuard(30, drill, [bow]), 0);
  assert.equal(combat.drillGuard(30, drill, pair), 2);
  assert.equal(combat.drillGuard(30, drill, [...pair, sword]), 0);
  const arrow = { site: drill, style: "Bow", shooter: "Archer", arrival: 20 };
  const field = {
    tick: 19,
    crew: pair,
    sites: [drill],
    shots: [arrow, { ...arrow, damage: 1 }, { ...arrow, arrival: 7 }],
  };
  const damage = [];
  const resolve = () =>
    combat.basinShots(field, 30, { Bow: { damage: 5 } }, (...args) => damage.push(args[5]));
  resolve();
  assert.deepEqual(damage, []);
  assert.equal(field.shots.length, 3);
  field.tick++;
  resolve();
  assert.deepEqual(damage, [3, 1]);
  assert.equal(field.shots.length, 2);
  drill.hits = 1;
  assert.equal(combat.drillGuard(30, drill, [...pair, { ...sword, state: "hurt" }]), 2);
  assert.equal(combat.drillGuard(30, drill, [...pair, { ...sword, site: {} }]), 2);
  drill.engine = "reaper";
  assert.equal(combat.drillGuard(30, drill, pair), 0);
  drill.engine = "sower";
  drill.hits = 2;
  assert.equal(combat.drillGuard(30, drill, pair), 0);
}
for (const api of [require("./tactics.ts"), bundle.tactics]) {
  const range = (n) => n.range;
  const group = [82, 0, 48, 0].map((range) => ({ range }));
  const pick = (hits, program) => api.keeperTarget(group, hits, range, program);
  assert.equal(pick(0), group[1]);
  assert.equal(pick(1), group[3]);
  assert.equal(pick(2), group[1]);
  assert.equal(api.keeperTarget([], 0, range), undefined);
  assert.equal(api.keeperTarget([group[2]], 7, range), group[2]);
  assert.equal(api.keeperTarget([group[0], group[2]], 0, range), group[0]);
  assert.throws(() => api.compileHunt("otherwise -> flee(nearest)", "keeper"), /Unsupported/);
  const base = api.compileHunt("otherwise -> attack(nearest)", "keeper");
  const loop = { ...base, code: [OP.JMP, 0] };
  for (const enemy of ["drake", "reaper"]) {
    const pick = (group, hits, program) => api.basinTarget(enemy, group, hits, range, program);
    const rivals = [48, 138, 0, 138, 0].map((range) => ({ range }));
    assert.equal(pick([], 0), undefined);
    assert.equal(pick([rivals[0]], 7), rivals[0]);
    assert.equal(pick(rivals, 0), rivals[enemy === "drake" ? 1 : 2]);
    assert.equal(pick(rivals, 1), rivals[enemy === "drake" ? 3 : 4]);
    for (const bad of [loop, { ...base, code: [9999] }, null])
      assert.equal(pick(rivals, 0, bad), rivals[0]);
  }
  assert.equal(runDecision(loop, [], () => 0).fault, "out_of_gas");
  for (const bad of [
    loop,
    api.compileHunt("when hp == 0 -> attack(nearest)\notherwise -> attack(quarry)", "pack"),
    { ...base, code: [9999] },
    { ...base, code: [OP.ACT, 9999] },
    api.compileHunt("otherwise -> flee(nearest)", "citizen"),
    api.compileHunt("when 1 / 0 > 0 -> attack(nearest)\notherwise -> attack(nearest)", "keeper"),
  ])
    assert.equal(pick(0, bad), group[0]);
}

// A drake commits at five ticks. Once airborne it cannot redirect a
// missed dive to a fighter who happens to be at the deposit.
for (const { basinCombat } of [require("./rules.ts"), bundle]) {
  const strike = (charge, run, beat) => {
    const site = {
      hp: 10,
      guard: "drake",
      danger: "drake",
      springDrake: true,
      road: { length: 100 },
      charge,
      hits: 0,
      rootUntil: 0,
    };
    const runner = { site, state: "back", style: "Bow", run, beat, wounds: 0 };
    const fighter = { site, state: "fight", style: "Sword", run: 100, beat: 1, wounds: 0 };
    site.target = runner;
    const field = { sites: [site], crew: [runner, fighter], tick: 101 };
    basinCombat.strikes(
      field,
      undefined,
      () => [3, 4],
      () => assert.fail("Unexpected loss"),
    );
    return { site, runner, fighter };
  };
  const tracking = strike(6, 28, 7);
  assert.equal(tracking.site.target, tracking.fighter);
  assert.equal(tracking.site.charge, 20);
  const committed = strike(5, 28, 7);
  assert.equal(committed.site.target, committed.runner);
  assert.equal(committed.site.charge, 4);
  const missed = strike(1, 27, 7);
  assert.equal(missed.site.target, null);
  assert.equal(missed.site.charge, 0);
  assert.equal(missed.fighter.wounds, 0);
  for (const [beat, recovery] of [
    [6, 0],
    [7, 14],
    [13, 14],
    [14, 0],
  ]) {
    const { site, runner } = strike(1, 28, beat);
    assert.equal(runner.wounds, 1);
    assert.equal(runner.returnLength, 28);
    assert.equal(runner.recovery, recovery);
    assert.equal(runner.beat, 0);
    assert.deepEqual(site.landing, [3, 4]);
  }
}

function study(r, style) {
  const t = r.valley(names, true);
  t.voyage = true;
  while (t.tick < 2284) r.stepVoyage(t);
  const f = t.expedition,
    [archer, other] = f.crew;
  const order = (m, text) => assert.ok(r.fieldCommand(f, m.name, text), text);
  order(archer, "bow");
  order(archer, "recall");
  order(other, style);
  order(other, "gather Silver");
  const site = other.site;
  for (const m of f.crew.slice(2)) if (m.site === site) order(m, "recall");
  const advance = (tick) => {
    while (f.tick < tick) r.stepVoyage(t);
  };
  advance(10);
  order(archer, "gather Silver");
  const close = style === "sword";
  const victim = close ? other : archer;
  const hit = close ? 255 : 250;
  if (close) {
    advance(239);
    assert.equal(site.target, archer);
    advance(240);
    assert.equal(site.target, other);
    assert.equal(site.charge, 15);
    const recall = r.unpackWorld(r.packWorld(t), names);
    assert.ok(r.fieldCommand(recall.expedition, other.name, "recall"));
    r.stepVoyage(recall);
    const [one, two] = recall.expedition.crew;
    assert.equal(two.state, "back");
    assert.equal(one.site.target, one);
    assert.equal(one.site.charge, 14);
  } else {
    advance(237);
    assert.equal(site.rootUntil, 242);
    advance(241);
    assert.equal(site.charge, 9);
  }
  advance(hit - 4);
  assert.equal(site.charge, 4);
  assert.equal(site.target, victim);
  const saved = r.packWorld(t);
  const copy = r.unpackWorld(saved, names);
  assert.equal(copy.expedition.crew[0].site.target, copy.expedition.crew[victim.index]);
  advance(hit);
  assert.equal(site.rush, hit);
  assert.equal(site.target, victim);
  assert.equal(victim.state, "hurt");
  assert.equal(victim.wounds, 1);
  const landing = site.landing;
  advance(hit + 1);
  assert.equal(site.target, close ? archer : other);
  advance(hit + 9);
  assert.equal(site.landing, landing);
  if (close) assert.equal(site.target, other);
  advance(close ? 272 : 277);
  assert.equal(site.fall, f.tick);
  assert.equal(site.lastShove.beat, close ? -5 : 1);
  assert.deepEqual(site.lastShove.target, close ? [0, 0] : site.landing);
  const fallen = r.unpackWorld(r.packWorld(t), names);
  assert.deepEqual(fallen.expedition.crew[0].site.lastShove, site.lastShove);
  advance(290);
  assert.ok(!("lastShove" in site));
  while (fallen.tick < t.tick) r.stepVoyage(fallen);
  assert.equal(r.packWorld(fallen), r.packWorld(t));
  assert.equal(site.hp, 0);
  assert.deepEqual([archer.wounds, other.wounds], close ? [0, 1] : [1, 1]);
  advance(800);
  assert.deepEqual([archer.saved, other.saved], [10, 10]);
  while (copy.tick < t.tick) r.stepVoyage(copy);
  assert.equal(r.packWorld(copy), r.packWorld(t));
  return [saved, r.packWorld(t)];
}
for (const style of ["sword", "briar"])
  assert.deepEqual(study(native, style), study(native.createRuntime(bundle), style));
console.log("Silver keeper switched at 240, hit at 255 and returned to the front scout at 264");

function charge(r, stop, style, warning, hit, victim) {
  const town = r.valley(names, true);
  town.voyage = true;
  const advance = (tick) => {
    while (town.tick < 2284 + tick) r.stepVoyage(town);
  };
  advance(0);
  const field = town.expedition;
  const [first, second] = field.crew;
  const order = (m, text) => assert.ok(r.fieldCommand(field, m.name, text));
  order(first, style);
  order(first, "recall");
  order(second, "sword");
  order(second, "gather " + stop);
  order(second, "retreat hp <= 4");
  const site = second.site;
  for (const m of field.crew.slice(2)) if (m.site === site) order(m, "recall");
  advance(15);
  order(first, "gather " + stop);
  advance(warning);
  assert.equal(site.target, field.crew[victim]);
  assert.equal(site.charge, hit - warning);
  if (site.springDrake) {
    const returning = r.unpackWorld(r.packWorld(town), names);
    const field = returning.expedition;
    const [archer, sword] = field.crew;
    const drake = sword.site;
    while (field.tick < 534) r.stepVoyage(returning);
    assert.ok(r.fieldCommand(field, sword.name, "recall"));
    while (field.tick < 539) r.stepVoyage(returning);
    assert.equal(drake.target, archer);
    assert.ok(r.fieldCommand(field, archer.name, "recall"));
    while (field.tick < 558) {
      r.stepVoyage(returning);
      assert.equal(drake.target, null);
      assert.equal(drake.charge, 0);
    }
    assert.ok(drake.road.length - sword.run > 72);
    assert.equal(sword.wounds, 0);
  }
  advance(hit - 1);
  assert.equal(site.target, field.crew[victim]);
  const saved = r.packWorld(town);
  const resumed = r.unpackWorld(saved, names);
  const other = resumed.expedition.crew[1 - victim];
  assert.equal(other.site.target, resumed.expedition.crew[victim]);
  const recall = r.unpackWorld(saved, names);
  assert.ok(r.fieldCommand(recall.expedition, field.crew[victim].name, "recall"));
  r.stepVoyage(recall);
  const next = recall.expedition.crew[1 - victim];
  if (site.springDrake) {
    assert.equal(next.site.target, recall.expedition.crew[victim]);
    assert.equal(next.site.target.state, "hurt");
    assert.equal(next.site.charge, 0);
  } else {
    assert.equal(next.site.target, next);
    assert.equal(next.site.charge, site.engine ? 27 : 20);
  }
  assert.equal(next.wounds, 0);
  // A graph file or frame can name any record as the target.
  const forged = r.unpackWorld(saved, names);
  forged.expedition.crew[0].site.target = forged.crew[0];
  for (const frame of [false, true])
    assert.throws(
      () => r.unpackWorld(r.packGraph(forged, frame), names, [], frame),
      /Invalid Basin target/,
    );
  if (site.springDrake) {
    // A committed dive at a departing archer cannot land on the sword scout.
    const departure = r.unpackWorld(saved, names);
    const [archer, sword] = departure.expedition.crew;
    const drake = sword.site;
    assert.equal(archer.state, "fight");
    drake.target = archer;
    assert.ok(r.fieldCommand(departure.expedition, archer.name, "recall"));
    assert.ok(drake.road.length - archer.run > 72);
    r.stepVoyage(departure);
    assert.equal(drake.target, null);
    assert.equal(drake.charge, 0);
    assert.deepEqual([archer.wounds, sword.wounds], [0, 0]);
  }
  if (site.engine) {
    const legacy = r.unpackWorld(saved, names);
    delete legacy.expedition.crew[0].site.target;
    for (const frame of [false, true]) {
      const old = r.unpackWorld(r.packWorld(legacy, frame), names, [], frame).expedition;
      assert.equal(old.crew[0].site.target, old.crew[0]);
    }
  }
  advance(hit);
  assert.equal(field.crew[victim].state, "hurt");
  assert.equal(field.crew[victim].wounds, 1);
  advance(800);
  while (resumed.tick < town.tick) r.stepVoyage(resumed);
  assert.equal(r.packWorld(resumed), r.packWorld(town));
  if (site.engine) assert.equal(second.saved, victim === 0 ? 14 : 0);
  return saved;
}
for (const args of [
  ["Amber", "bow", 187, 207, 1],
  ["Copper", "bow", 277, 304, 1],
  ["Copper", "musket", 266, 293, 0],
  ["Opal", "bow", 528, 548, 1],
])
  assert.equal(charge(native, ...args), charge(native.createRuntime(bundle), ...args));
// Force a choice between two active fighters. At one hit, the old
// rotation takes the second eligible scout in each encounter.
for (const r of [native, native.createRuntime(bundle)]) {
  for (const [stop, tick, expected] of [
    ["Amber", 191, 0],
    ["Copper", 285, 1],
  ]) {
    const town = r.valley(names, true);
    town.voyage = true;
    while (!town.expedition && town.tick < 2300) r.stepVoyage(town);
    const field = town.expedition;
    const order = (m, text) => assert.ok(r.fieldCommand(field, m.name, text));
    for (const [i, style] of ["bow", "sword", "briar"].entries()) {
      order(field.crew[i], style);
      order(field.crew[i], "gather " + stop);
    }
    const site = field.crew[0].site;
    for (const m of field.crew.slice(3)) if (m.site === site) order(m, "recall");
    while (field.tick < tick - 1) r.stepVoyage(town);
    if (stop === "Amber") order(field.crew[2], "recall");
    const group = field.crew.filter((m) => m.site === site && m.state === "fight");
    assert.equal(group.length, 2);
    assert.equal(site.hits, 1);
    r.stepVoyage(town);
    assert.equal(site.target.index, expected);
    assert.equal(site.target, group[0]);
  }
}
console.log("Basin targets, Copper returns and Opal pursuit matched across both builds");

// The same Bog oak attack on visit six, with only the second style rule changed.
const boarding = native.valley(names, true);
boarding.voyage = true;
while (boarding.tick < 61350) native.stepVoyage(boarding);
const departure = native.packWorld(boarding);
for (const api of [native, native.createRuntime(bundle)]) {
  for (const sword of [false, true]) {
    const town = api.unpackWorld(departure, names);
    for (const m of town.crew.slice(0, 2)) assert(api.programs.edit(m, "else style bow"));
    if (sword) assert(api.programs.edit(town.crew[1], "rule style sword if drill==1"));
    const advance = (t, tick) => {
      while (t.tick < tick) api.stepVoyage(t);
    };
    advance(town, 61353);
    const field = town.expedition;
    assert.equal(town.journeys, 30);
    for (const m of field.crew.slice(0, 2))
      assert(api.fieldCommand(field, m.name, "gather Bog oak", town));
    assert.equal(field.crew[1].style, sword ? "Sword" : "Bow");
    const site = field.sites.find((s) => s.id === "bog-oak");
    for (const m of field.crew.slice(2))
      if (m.site === site) assert(api.fieldCommand(field, m.name, "recall", town));
    advance(town, 61620);
    const shot = field.shots.find((q) => q.site === site && q.arrival === 270);
    assert.equal(shot.damage, 3);
    const resumed = api.unpackWorld(api.packWorld(town), names);
    advance(town, 61622);
    assert.equal(
      site.contacts.find((c) => c.at === 270 && c.name === shot.shooter).damage,
      sword ? 3 : 1,
    );
    for (const t of [town, resumed]) advance(t, 61700);
    assert.equal(site.fall, sword ? 320 : 333);
    assert.equal(site.hits, sword ? 2 : 3);
    assert.equal(api.packWorld(town), api.packWorld(resumed));
  }
}
console.log("Bog oak guard and Sword escort matched after an in-flight restart");

while (boarding.tick < 73000) native.stepVoyage(boarding);
const beforeCopper = native.packWorld(boarding);
for (const api of [native, native.createRuntime(bundle)]) {
  for (const armed of [false, true]) {
    const town = api.unpackWorld(beforeCopper, names);
    const owner = town.crew.find((m) => m.name === "joshyboy88");
    if (armed) assert(api.programs.edit(owner, "rule style musket if reaper==1"));
    while (town.tick < 73167) api.stepVoyage(town);
    const resumed = api.unpackWorld(api.packWorld(town), names);
    for (const run of [town, resumed]) {
      const scout = run.expedition.crew[owner.index];
      assert.equal(scout.site.id, "copper");
      assert.equal(scout.style, armed ? "Musket" : "Sword");
      while (run.tick < 73580) api.stepVoyage(run);
      assert.equal(scout.wounds, armed ? 2 : 4);
      assert.equal(scout.site.hp, armed ? 0 : 7);
      while (run.tick < 73950) api.stepVoyage(run);
      assert.equal(scout.saved, armed ? 14 : 0);
    }
    assert.equal(api.packWorld(town), api.packWorld(resumed));
  }
}
while (boarding.tick < 73167) native.stepVoyage(boarding);
const copper = native.packWorld(boarding);
for (const api of [native, native.createRuntime(bundle)]) {
  for (const relief of [false, true]) {
    const town = api.unpackWorld(copper, names);
    const field = town.expedition;
    const site = field.sites.find((s) => s.id === "copper");
    if (relief) assert(api.fieldCommand(field, "LuckyLuka_", "gather Copper", town));
    while (town.tick < 73507) api.stepVoyage(town);
    assert.equal(site.hits, 2);
    assert.equal(site.charge, 22);
    const resumed = api.unpackWorld(api.packWorld(town), names);
    const target = site.target;
    const hit = relief ? 73527 : 73523;
    while (town.tick < hit) {
      api.stepVoyage(town);
      api.stepVoyage(resumed);
      if (town.tick === 73510) assert.equal(site.charge, relief ? 17 : 16);
      if (town.tick >= hit - 10) assert.equal(site.charge, hit - town.tick);
      assert.equal(site.target, target);
    }
    assert.equal(site.hits, 3);
    assert.equal(target.wounds, 3);
    assert.equal(api.packWorld(town), api.packWorld(resumed));
  }
}
console.log("Copper relief slows a locked reaper swing through reload");

const { XP_TABLE } = require("../packages/sim/src/skills.ts");
while (boarding.tick < 80500) native.stepVoyage(boarding);
const bladeTrip = native.packWorld(boarding);
for (const rules of [require("./rules.ts"), bundle]) {
  const api = native.createRuntime(rules);
  const town = api.unpackWorld(bladeTrip, names);
  const owner = town.crew.find((m) => m.name === "joshyboy88");
  assert(api.issueOrder(town, owner.name, "wear 53"));
  assert(api.programs.edit(owner, "else site lead"));
  assert.match(api.programs.help("style").help, /Hunting 40.*blade.*swing 3/);
  while (town.tick < 85783) api.stepVoyage(town);
  const target = town.expedition.crew[owner.index],
    site = target.site;
  assert.equal(site.target, target);
  assert.deepEqual([site.id, site.hits, site.charge, target.wounds], ["lead", 2, 1, 2]);
  const check = (patch = {}, gear = {}, journeys = 36) =>
    rules.styles.parries(journeys, owner, { ...target, ...gear, site: { ...site, ...patch } });
  assert(check());
  assert(!check({}, {}, 30));
  for (const hits of [0, 1, 3, 4]) assert(!check({ hits }));
  for (const engine of ["sower", null]) assert(!check({ engine }));
  for (const style of ["Musket", "Briar", "Bow"]) assert(!check({}, { style }));
  assert(!check({}, { loot: [] }));
  assert(!check({}, { loot: target.loot.map((p) => ({ ...p, state: "stored" })) }));
  const armed = api.packWorld(town);
  for (const learned of [false, true]) {
    const run = api.unpackWorld(armed, names);
    run.crew[owner.index].xp.hunting = XP_TABLE[40] - (learned ? 0 : 1);
    const resumed = api.unpackWorld(api.packWorld(run), names);
    for (const city of [run, resumed]) {
      api.stepVoyage(city);
      const m = city.expedition.crew[owner.index];
      assert.equal(m.site.hits, 3);
      assert.equal(m.site.charge, 0);
      assert.equal(m.wounds, learned ? 2 : 3);
      assert.equal(m.state, learned ? "fight" : "hurt");
      while (city.tick < 85800) api.stepVoyage(city);
      assert.equal(m.site.fall, (learned ? 85795 : 85798) - (city.tick - city.expedition.tick));
    }
    assert.equal(api.packWorld(run), api.packWorld(resumed));
  }
}
console.log("Hunting 40 parried the third Lead swing and preserved the killing blow after reload");

while (boarding.tick < 84700) native.stepVoyage(boarding);
const opalTrip = native.packWorld(boarding);
for (const rules of [require("./rules.ts"), bundle]) {
  const api = native.createRuntime(rules);
  const advance = (t, n) => {
    while (t.tick < n) api.stepVoyage(t);
  };
  for (const mode of ["paired", "manual", "rules"]) {
    const pair = mode === "paired";
    let t = api.unpackWorld(opalTrip, names);
    for (const [i, m] of t.crew.slice(0, 2).entries()) {
      assert(api.programs.edit(m, "else site opal"));
      if (mode === "rules") assert(api.programs.edit(m, "rule style musket if sweep==2"));
      assert(
        api.programs.edit(m, mode !== "manual" || i === 0 ? "else style bow" : "else style musket"),
      );
    }
    if (mode === "rules") t = api.unpackWorld(api.packWorld(t), names);
    advance(t, 85322);
    assert.deepEqual(
      t.expedition.crew.slice(0, 2).map((m) => m.style),
      ["Bow", pair ? "Bow" : "Musket"],
    );
    const field = t.expedition,
      [first, second] = field.crew,
      site = first.site;
    const save = api.packWorld(t),
      resumed = api.unpackWorld(save, names);
    const sweep = rules.basinCombat.sweepTarget;
    assert.equal(sweep(t.journeys, site, field.crew), pair ? second : undefined);
    if (pair) {
      assert.equal(site.charge, 5);
      assert.equal(site.target, first);
      assert.equal(rules.follow.fieldDanger(field, second, t), "Incoming strike");
      assert.equal(rules.follow.fieldDetail(second, field, t), "Sweep · Mix styles");
      assert.equal(sweep(36, site, field.crew), undefined);
      site.springDrake = false;
      assert.equal(sweep(42, site, field.crew), undefined);
      site.springDrake = true;
      first.state = "back";
      assert.equal(sweep(42, site, field.crew), undefined);
      first.state = "fight";
      assert.equal(sweep(42, site, field.crew), second);
      const spare = { ...second };
      assert.equal(sweep(42, site, [first, spare, second]), spare);
      const recalled = api.unpackWorld(save, names);
      advance(recalled, 85326);
      assert(api.fieldCommand(recalled.expedition, second.name, "recall", recalled));
      api.stepVoyage(recalled);
      assert.deepEqual(
        recalled.expedition.crew.slice(0, 2).map((m) => m.wounds),
        [1, 0],
      );
      const interrupted = api.unpackWorld(save, names);
      advance(interrupted, 85326);
      const f = interrupted.expedition;
      f.shots.push({
        shooter: second.name,
        site: f.crew[0].site,
        style: "Bow",
        arrival: f.tick + 1,
        damage: 100,
      });
      api.stepVoyage(interrupted);
      assert.equal(f.crew[0].site.hp, 0);
      assert.deepEqual(
        f.crew.slice(0, 2).map((m) => m.wounds),
        [0, 0],
      );
    }
    for (const city of [t, resumed]) {
      advance(city, 85327);
      const [a, b] = city.expedition.crew;
      assert.equal(a.site.hits, 1);
      assert.deepEqual([a.wounds, b.wounds], pair ? [1, 1] : [0, 1]);
      advance(city, 85425);
      assert.deepEqual([a.wounds, b.wounds], pair ? [4, 4] : [1, 2]);
      advance(city, 86399);
      assert.deepEqual([a.saved, b.saved], pair ? [0, 0] : [15, 15]);
    }
    assert.equal(api.packWorld(resumed), api.packWorld(t));
  }
  const site = {
    springDrake: true,
    guard: "drake",
    danger: "drake",
    hp: 4,
    road: { length: 100 },
    hits: 0,
    charge: 1,
    rootUntil: 0,
  };
  const fighter = {
    site,
    state: "fight",
    style: "Bow",
    beat: 4,
    wounds: 4,
    casualties: 0,
    bundle: 7,
  };
  const a = { ...fighter },
    b = {
      ...fighter,
      loot: [{ id: 9, state: "worn", item: { rarity: "unique", unique: "hoist" } }],
    },
    c = { ...fighter };
  site.target = a;
  const field = { tick: 100, sites: [site], crew: [a, b, c], lost: 0 };
  rules.basinCombat.strikes(
    field,
    { journeys: 42, crew: [] },
    () => [0, 0],
    (m) => {
      assert.equal(m, a);
      return { coat: 1 };
    },
  );
  assert.deepEqual([a.state, a.casualties, a.bundle, field.lost], ["fallen", 1, 0, 7]);
  assert.deepEqual([b.state, b.hoisted, b.wounds, b.recall], ["hurt", 9, 4, true]);
  assert.equal(c.wounds, 4);
}
console.log("Opal sweep, recall, interruption, Hoist and split styles matched after reload");

while (boarding.tick < 96600) native.stepVoyage(boarding);
const quartzTrip = native.packWorld(boarding);
for (const rules of [require("./rules.ts"), bundle]) {
  const api = native.createRuntime(rules);
  const advance = (t, at) => {
    while (t.tick < at) api.stepVoyage(t);
  };
  const testSite = { id: "quartz", guard: "keeper", danger: "keeper", hp: 10, rootUntil: 0 };
  const party = ["Sword", "Sword", "Musket", "Musket"].map((style) => ({
    style,
    state: "fight",
    site: testSite,
  }));
  const aim = (hits, journeys = 48) => {
    Object.assign(testSite, { hits, charge: 10 });
    rules.basinCombat.strikes(
      { sites: [testSite], crew: party, tick: 100 },
      { journeys },
      assert.fail,
      assert.fail,
    );
    return party.indexOf(testSite.target);
  };
  assert.deepEqual(
    [0, 1, 2, 3].map((n) => aim(n)),
    [0, 2, 1, 3],
  );
  assert.equal(aim(1, 42), 1);
  testSite.id = "silver";
  assert.equal(aim(1), 1);
  testSite.id = "quartz";
  for (const m of party) m.style = "Bow";
  assert.deepEqual(
    [0, 1, 2, 3].map((n) => aim(n)),
    [0, 1, 2, 3],
  );
  for (const escort of [false, true]) {
    const t = api.unpackWorld(quartzTrip, names);
    for (const [i, style] of [[0, "sword"], [1, "bow"], ...(escort ? [[7, "musket"]] : [])]) {
      assert(api.programs.edit(t.crew[i], "else site quartz"));
      assert(api.programs.edit(t.crew[i], "else style " + style));
    }
    assert(api.programs.edit(t.crew[13], "else site flax"));
    advance(t, 97449);
    const f = t.expedition,
      site = f.crew[0].site;
    assert.equal(site.target, f.crew[0]);
    advance(t, 97464);
    const target = escort ? 7 : 1;
    assert.equal(site.target, f.crew[target]);
    assert.equal(site.hits, 1);
    const { backLineTarget } = rules.basinCombat;
    assert(backLineTarget(t.journeys, site.target, f.crew));
    assert.equal(rules.follow.fieldDetail(site.target, f, t), "Quartz · Back line");
    assert.equal(rules.follow.fieldDanger(f, site.target, t), "Incoming strike");
    assert(!backLineTarget(42, site.target, f.crew));
    assert(!backLineTarget(t.journeys, f.crew[0], f.crew));
    const saved = api.packWorld(t);
    const recall = api.unpackWorld(saved, names);
    assert(api.fieldCommand(recall.expedition, site.target.name, "recall", recall));
    api.stepVoyage(recall);
    assert.equal(recall.expedition.crew[0].site.target.index, escort ? 1 : 0);
    const copy = api.unpackWorld(saved, names);
    for (const run of [t, copy]) {
      const crew = run.expedition.crew;
      advance(run, 97471);
      assert.deepEqual(
        [crew[0].wounds, crew[1].wounds, crew[7].wounds],
        escort ? [1, 0, 1] : [1, 1, 0],
      );
      advance(run, 97472);
      assert.equal(crew[0].site.target, crew[0]);
      advance(run, 97506);
      assert.equal(crew[0].site.fall, (escort ? 97481 : 97506) - 96669);
    }
    assert.equal(api.packWorld(copy), api.packWorld(t));
  }
}
console.log("Quartz keeper changed ranks, redirected after recall and resumed mid-swing");
