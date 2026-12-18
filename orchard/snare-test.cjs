const assert = require("node:assert/strict");
const fs = require("node:fs");
const { names } = require("./crew.cjs").readCrew();
const { createRuntime } = require("./runtime.cjs");
const { XP_TABLE } = require("../packages/sim/src/skills.ts");
function check(rules) {
  const r = createRuntime(rules),
    p = r.programs;
  assert.equal(p.help("hunt").example, "!rule hunt snare if friends>=1");
  assert.match(p.help("hunt").help, /Hunting 20.*1 glass.*3 s/);
  function volunteer(xp) {
    const m = { xp: { hunting: xp } };
    assert(p.edit(m, "rule hunt snare if ticks>=0"));
    assert(p.edit(m, "rule hunt leave if ticks>=0"));
    return m;
  }
  const low = volunteer(XP_TABLE[20] - 1),
    first = volunteer(XP_TABLE[20]),
    late = volunteer(XP_TABLE[20] + 100);
  const paired = { huntPlan: "pair", huntMargin: 150 };
  const result = rules.tactics.continuing([low, first, late, paired], 200);
  assert.equal(result.snare, first);
  assert.deepEqual([...result.group], [first, paired]);
  for (const m of [low, late]) assert.equal(p.inspect(m, "hunt").last.rule, 2);
  assert.equal(p.inspect(first, "hunt").last.applied, "snare");
  let t = r.valley(names, true);
  t.voyage = true;
  const who = "xXxKittyKatxXx";
  const hunt = () => t.crew.find((m) => m.name === who);
  const pack = () => t.packs[0];
  function advance(n) {
    while (t.tick < n) r.stepVoyage(t);
  }
  function reload() {
    const frame = r.packWorld(t, true);
    assert(!/ticks>=0|"plans"|"applied"/.test(frame));
    assert.equal(r.packWorld(r.unpackWorld(frame, names, [], true), true), frame);
    const save = r.packWorld(t);
    t = r.unpackWorld(save, names);
    assert.equal(r.packWorld(t), save);
  }
  advance(7449);
  const start = r.packWorld(t);
  let finish;
  for (const use of [false, true]) {
    t = r.unpackWorld(start, names);
    if (use) assert(p.edit(hunt(), "rule hunt snare if ticks>=0"));
    advance(7450);
    assert(rules.progression.huntingLevel(hunt()) < 20);
    reload();
    advance(7451);
    assert.equal(rules.progression.huntingLevel(hunt()), 20);
    assert.equal(hunt().load, use ? 0 : 1);
    assert.equal(pack().rootUntil, use ? 7482 : undefined);
    if (use) {
      assert.equal(p.inspect(hunt(), "hunt").last.applied, "snare");
      assert.equal(pack().snare, hunt().index);
      pack().snare = names.length;
      assert.throws(() => r.unpackWorld(r.packWorld(t), names), /Invalid snare receipt/);
      pack().snare = hunt().index;
    }
    reload();
    assert.equal(pack().snare, use ? hunt().index : undefined);
    assert(p.edit(hunt(), use ? "clear hunt" : "else hunt snare"));
    let knocks = 0;
    while (!pack().spent && t.tick < 7700) {
      r.stepVoyage(t);
      if (pack().rush === t.tick) knocks++;
      if (use && t.tick === 7481) {
        assert.equal(pack().charge, 27);
        reload();
      }
      if (use && t.tick === 7482) {
        assert.equal(pack().charge, 26);
        reload();
      }
    }
    assert.equal(knocks, use ? 5 : 7);
    assert.equal(pack().fall, use ? 7635 : 7659);
    assert.equal(hunt().load, use ? 1 : 2);
    assert.equal(hunt().loot.at(-1).id, 20);
    advance(7960);
    assert.equal(hunt().stash, use ? 1 : 2);
    reload();
    finish = r.packWorld(t);
  }
  t = r.unpackWorld(start, names);
  assert(p.edit(hunt(), "else hunt snare"));
  pack().rootUntil = 7501;
  advance(7451);
  assert.equal(pack().rootUntil, 7501);
  // Both hunters unlock on the same shell. Only the first spends glass.
  t = r.unpackWorld(start, names);
  const pair = t.crew.filter((m) => m.fighting && m.role === 5);
  assert.deepEqual(
    pair.map((m) => m.name),
    ["frogsong_", who],
  );
  for (const hunter of pair) {
    assert(p.edit(hunter, "rule hunt snare if friends>0"));
    assert(p.edit(hunter, "else hunt stay"));
  }
  advance(7451);
  assert.deepEqual(
    pair.map((m) => p.inspect(m, "hunt").last.applied),
    ["snare", "stay"],
  );
  assert.deepEqual(
    pair.map((m) => m.load),
    [0, 1],
  );
  assert.equal(pack().rootUntil, 7482);
  reload();

  const { aimedShot } = rules.progression;
  const archer = volunteer(XP_TABLE[30]);
  const trap = { snare: 0, entry: 90, rootUntil: 160 };
  assert.equal(aimedShot(volunteer(XP_TABLE[30] - 1), "Bow", trap, 91), 0);
  for (const style of ["Sword", "Musket", "Briar", undefined])
    assert.equal(aimedShot(archer, style, trap, 91), 0);
  assert.equal(aimedShot(archer, "Bow", { entry: 90 }, 91), 0);
  for (const tick of [90, 91, 120, 121])
    assert.equal(aimedShot(archer, "Bow", trap, tick), tick > 90 && tick <= 120 ? 4 : 0);
  assert.match(p.help("hunt").help, /Hunting 30.*Bow \+4/);
  t = r.valley(names, true);
  t.voyage = true;
  advance(35000);
  for (const name of ["SirNapsAlot", "joshyboy88"]) {
    const hunter = t.crew.find((m) => m.name === name);
    assert(p.edit(hunter, "else hunt snare"));
    assert(p.edit(hunter, "else style bow"));
  }
  const control = createRuntime({
    ...rules,
    progression: { ...rules.progression, aimedShot: () => 0 },
  });
  const baseline = control.unpackWorld(r.packWorld(t), names);
  while (baseline.tick < 35844 && !baseline.packs[0].spent) control.stepVoyage(baseline);
  assert.equal(baseline.tick, 35844);
  assert(baseline.packs[0].spent);
  advance(35801);
  const archerLevel = () =>
    rules.progression.huntingLevel(t.crew.find((m) => m.name === "joshyboy88"));
  assert.equal(archerLevel(), 26);
  advance(35802);
  assert.equal(archerLevel(), 30);
  assert.equal(t.crew[pack().snare].name, "SirNapsAlot");
  reload();
  advance(35816);
  assert.deepEqual(
    pack()
      .contacts.slice(-2)
      .map((hit) => hit.damage),
    [17, 19],
  );
  assert.equal(pack().health, 18);
  reload();
  advance(35830);
  assert(pack().spent);
  assert.deepEqual(
    pack().contacts.find((hit) => hit.at === 35830 && hit.finish),
    { at: 35830, name: "joshyboy88", damage: 7, finish: true },
  );
  const { counterShot } = rules.progression;
  const gunner = volunteer(XP_TABLE[35]);
  const attack = { charge: 10, rootUntil: 100 };
  assert.equal(counterShot(volunteer(XP_TABLE[35] - 1), "Musket", attack, 100), 0);
  assert.equal(counterShot(gunner, "Musket", attack, 99), 0);
  for (const style of ["Bow", "Briar", "Sword", undefined])
    assert.equal(counterShot(gunner, style, attack, 100), 0);
  for (const charge of [0, 1, 10, 11])
    assert.equal(
      counterShot(gunner, "Musket", { charge }, 100),
      charge === 1 || charge === 10 ? 6 : 0,
    );
  assert.match(p.help("hunt").help, /Hunting 35.*Musket \+6/);
  t = r.valley(names, true);
  t.voyage = true;
  for (const m of t.crew) assert(p.edit(m, "else style musket"));
  advance(54872);
  assert.equal(t.packs[2].contacts.at(-1).damage, 26);
  advance(128359);
  const normal = createRuntime({
    ...rules,
    progression: { ...rules.progression, counterShot: () => 0 },
  });
  const save = r.packWorld(t);
  const exposed = normal.unpackWorld(save, names);
  const resumed = r.unpackWorld(save, names);
  const xp = () => t.crew.find((m) => m.name === "dunkmaster3000").xp.hunting;
  const before = xp();
  for (let tick = 128360; tick <= 128367; tick++) {
    advance(tick);
    r.stepVoyage(resumed);
    normal.stepVoyage(exposed);
    assert.equal(r.packWorld(resumed), r.packWorld(t));
  }
  assert.deepEqual(
    t.packs[0].contacts.find((c) => c.finish && c.at === 128360),
    {
      at: 128360,
      name: "dunkmaster3000",
      damage: 21,
      finish: true,
    },
  );
  assert.equal(xp() - before, 21 * 4);
  assert.equal(exposed.packs[0].contacts.at(-1).damage, 15);
  assert.equal(exposed.crew.find((m) => m.name === "dunkmaster3000").knock, 128367);
  assert.notEqual(t.crew.find((m) => m.name === "dunkmaster3000").knock, 128367);
  return finish;
}
const bundled = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();
assert.equal(check(require("./rules.ts")), check(bundled));
console.log("Snare unlock, competing rules, glass and charge timing matched both builds");
