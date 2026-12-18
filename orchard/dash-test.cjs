const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createRuntime } = require("./runtime.cjs");
const { XP_TABLE } = require("../packages/sim/src/skills.ts");
const names = Array.from({ length: 12 }, (_, i) => "Demo" + (i + 1));

function check(rules) {
  const r = createRuntime(rules),
    p = r.programs;
  const skill = rules.progression.ledger({ xp: { hauling: XP_TABLE[2] } })[2];
  assert.deepEqual(skill.slice(3), [
    "Dash ready · 1 glass · +25% with loot",
    "!rule haul dash if ticks<=150",
  ]);
  const help = p.help("haul");
  assert.match(help.help, /Hauling 2.*1 banked glass.*25%/);
  assert.equal(help.example, skill[4]);
  for (const [xp, glass, open, expected] of [
    [XP_TABLE[2] - 1, 1, 150, false],
    [XP_TABLE[2], 0, 150, false],
    [XP_TABLE[2], 1, 151, false],
    [XP_TABLE[2], 1, 0, false],
    [XP_TABLE[2], 1, 150, true],
  ]) {
    const runner = { xp: { hauling: xp }, stash: glass };
    const town = { tick: 75, open, setGlass: 3 };
    assert(p.edit(runner, skill[4].slice(1)));
    assert(p.edit(runner, "rule haul default if level>=1"));
    p.haulDrop(town, runner, 8);
    assert.equal(runner.dash, expected ? 8 : undefined);
    assert.equal(runner.stash, glass - Number(expected));
    assert.equal(town.setGlass, 3 + Number(expected));
    assert.equal(p.inspect(runner, "haul").last.rule, expected ? 1 : 2);
  }
  let t = r.valley(names, true);
  t.voyage = true;
  const runner = () => t.crew.find((m) => m.name === "Demo11");
  const advance = (to) => {
    while (t.tick < to) r.stepVoyage(t);
  };
  const reload = () => {
    const save = r.packWorld(t);
    t = r.unpackWorld(save, names);
    assert.equal(r.packWorld(t), save);
  };
  assert(p.edit(runner(), "else hunt stay"));
  advance(7751);
  // Leave 120 ticks to bank the drop. Walking takes 136 and Dash takes 109.
  t.open = 121;
  const start = r.packWorld(t);
  const spent = t.setGlass;
  assert.equal(runner().stash, 1);
  advance(7872);
  assert(runner().rescue.lostGear);
  assert.match(Object.keys(runner().rescue.lostGear).join(), /#10/);
  assert.equal(runner().losses, 1);

  t = r.unpackWorld(start, names);
  assert(p.edit(runner(), "else haul dash"));
  for (let i = 0; i < 6; i++) rules.loot.drop(t, runner());
  assert.equal(rules.loot.load(runner().loot), 6);
  advance(7752);
  assert.equal(runner().stash, 1);
  assert.equal(t.setGlass, spent);
  assert.equal(p.inspect(runner(), "haul").last, undefined);

  t = r.unpackWorld(start, names);
  assert(p.edit(runner(), help.example.slice(1)));
  reload();
  advance(7752);
  assert.equal(runner().dash, 10);
  assert.equal(runner().stash, 0);
  assert.equal(t.setGlass, spent + 1);
  assert.equal(p.inspect(runner(), "haul").last.applied, "dash");
  const paid = r.packWorld(t);
  for (const frame of [true, false]) {
    const record = r.packWorld(t, frame);
    assert.equal(r.packWorld(r.unpackWorld(record, names, [], frame), frame), record);
    if (frame) assert.doesNotMatch(record, /ticks<=150|"plans"/);
    runner().dash = 1;
    assert.throws(() => r.unpackWorld(r.packWorld(t, frame), names, [], frame), /Invalid dash/);
    runner().dash = 10;
  }
  // A late flood still takes the piece and ends the boost.
  t.open = 1;
  advance(7753);
  assert(runner().rescue.lostGear);
  assert.equal(runner().dash, undefined);
  reload();
  t = r.unpackWorld(paid, names);
  const uninterrupted = r.unpackWorld(paid, names);
  advance(7830);
  assert(p.edit(runner(), "clear haul"));
  reload();
  advance(7860);
  assert.equal(runner().dash, 10);
  advance(7861);
  assert.equal(runner().dash, undefined);
  assert.equal(runner().stash, 1);
  assert.equal(runner().loot.find((p) => p.id === 10).state, "stored");
  assert.equal(runner().loot.find((p) => p.id === 12).state, "worn");
  reload();
  advance(7872);
  assert(!runner().rescue);
  assert.equal(runner().losses, 0);
  while (uninterrupted.tick < t.tick) r.stepVoyage(uninterrupted);
  assert.equal(r.packWorld(t, true), r.packWorld(uninterrupted, true));
  return r.packWorld(t);
}
const bundle = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + ";return orchardRules",
)();
assert.equal(check(require("./rules.ts")), check(bundle));
console.log(
  "Dash brought charm #10 home at 7861. Full bags, flood loss, payment and resume matched in both builds.",
);
