const assert = require("node:assert/strict");
const fs = require("node:fs");
const native = require("./runtime.cjs");
const { names } = require("./crew.cjs").readCrew();
const { OP, runDecision } = require("../packages/sim/src/vm.ts");
const bundle = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();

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
