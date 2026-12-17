const assert = require("node:assert/strict");
const fs = require("node:fs");
const { names } = require("./crew.cjs").readCrew();
const { createRuntime } = require("./runtime.cjs");
const { XP_TABLE } = require("../packages/sim/src/skills.ts");

function check(rules) {
  const r = createRuntime(rules),
    p = r.programs;
  assert.match(p.help("lift").help, /Engineering 2.*1 glass.*3 s/);
  for (const [level, glass, action] of [
    [1, 3, "default"],
    [2, 0, "default"],
    [2, 1, "brace"],
    [10, 2, "brace"],
  ]) {
    const operator = {
      index: 0,
      stash: glass,
      xp: { engineering: level === 1 ? XP_TABLE[2] - 1 : XP_TABLE[level] },
    };
    const town = { glass: 6, tick: 50, setGlass: 2 };
    assert(p.edit(operator, "rule lift brace if glass>=1"));
    assert(p.edit(operator, "rule lift default if level>=1"));
    const braced = action === "brace";
    assert.equal(
      p.openLift(town, operator, true),
      740 + (level === 10 ? 10 : 0) + (braced ? 30 : 0),
    );
    assert.equal(operator.stash, glass - Number(braced));
    assert.equal(town.setGlass, 2 + Number(braced));
    assert.equal(town.glass, 6);
    assert.equal(p.inspect(operator, "lift").last.rule, braced ? 1 : 2);
  }
  // A fast winch releases the operator ten ticks before the receipt expires.
  const solo = r.valley(["Solo"], true);
  solo.voyage = true;
  solo.winchDrum = "installed";
  solo.crew[0].xp.engineering = XP_TABLE[2];
  solo.crew[0].stash = 2;
  assert(p.edit(solo.crew[0], "else lift brace"));
  while (!solo.brace && solo.tick < 100) r.stepVoyage(solo);
  assert(solo.brace);
  for (let i = 0; i < 20; i++) r.stepVoyage(solo);
  assert.notEqual(solo.crew[0].role, 4);
  assert.equal(r.unpackWorld(r.packWorld(solo), ["Solo"]).brace.by, 0);
  let t = r.valley(names, true);
  t.voyage = true;
  const advance = (tick) => {
    while (t.tick < tick) r.stepVoyage(t);
  };
  const operator = () => t.crew.find((m) => m.name === "tinytoaster");
  advance(76478);
  const start = r.packWorld(t);
  // The opening XP can unlock the next brace, never the one just decided.
  operator().xp.engineering = XP_TABLE[2] - 1;
  assert(p.edit(operator(), "else lift brace"));
  const stash = operator().stash;
  advance(76479);
  assert.equal(rules.progression.engineeringLevel(operator()), 2);
  assert.equal(t.duration, 560);
  assert.equal(operator().stash, stash);
  assert.equal(p.inspect(operator(), "lift").last.applied, "default");
  assert.equal(r.packWorld(r.unpackWorld(r.packWorld(t), names)), r.packWorld(t));
  // Put a debtor one step from banking glass after the operator acts.
  t = r.unpackWorld(start, names);
  Object.assign(t.crew[14], { direction: -1, progress: 1, load: 1, creditor: t.crew[0].name });
  t.crew[0].client = t.crew[14].name;
  assert(p.edit(operator(), "else lift brace"));
  advance(76479);
  assert.deepEqual(t.award, { at: t.tick, notice: ["zzz_jen", "Repaid one glass to LuckyLuka_"] });
  assert.deepEqual(t.brace, { at: t.tick, by: operator().index });
  for (const frame of [true, false]) {
    const receipt = t.brace;
    for (const bad of [{ by: 15 }, { by: -1 }, { at: t.tick + 1 }, { at: t.tick - 30 }]) {
      t.brace = { ...receipt, ...bad };
      assert.throws(
        () => r.unpackWorld(r.packWorld(t, frame), names, [], frame),
        /Invalid brace receipt/,
      );
    }
    t.brace = receipt;
  }
  advance(76508);
  assert(t.brace);
  advance(76509);
  assert.equal(t.brace, undefined);
  const outcomes = [];
  for (const use of [false, true]) {
    t = r.unpackWorld(start, names);
    const before = [operator().stash, t.setGlass, t.glass];
    if (use) assert(p.edit(operator(), "rule lift brace if glass>=2"));
    t = r.unpackWorld(r.packWorld(t), names);
    advance(76479);
    assert.equal(t.open, use ? 590 : 560);
    assert.equal(t.duration, t.open);
    assert.deepEqual(
      [operator().stash, t.setGlass, t.glass],
      [before[0] - Number(use), before[1] + Number(use), before[2]],
    );
    if (use) {
      assert.equal(p.inspect(operator(), "lift").last.applied, "brace");
      assert.deepEqual(t.brace, { at: t.tick, by: operator().index });
    }
    const frame = r.packWorld(t, true);
    assert.doesNotMatch(frame, /"plans"|glass>=2|"applied"/);
    assert.equal(r.packWorld(r.unpackWorld(frame, names, [], true), true), frame);
    const saved = r.packWorld(t);
    const uninterrupted = t;
    t = r.unpackWorld(saved, names);
    assert.equal(r.packWorld(t), saved);
    assert(p.edit(operator(), use ? "clear lift" : "else lift brace"));
    const end = use ? 77269 : 77239;
    advance(end);
    while (uninterrupted.tick < end) r.stepVoyage(uninterrupted);
    assert.equal(r.packWorld(t, true), r.packWorld(uninterrupted, true));
    assert.equal(t.phase, "travel");
    for (const [name, id] of [
      ["Ravenclaw_Rae", 90],
      ["zzz_jen", 91],
    ]) {
      const hunter = t.crew.find((m) => m.name === name);
      assert.equal(
        hunter.loot.some((piece) => piece.id === id),
        use,
      );
    }
    outcomes.push(r.packWorld(t));
  }
  return outcomes;
}
const bundled = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + ";return orchardRules",
)();
assert.deepEqual(check(require("./rules.ts")), check(bundled));
console.log(
  "Lift threshold, spend, late edits, extra gear and resumed boarding matched in both builds",
);
