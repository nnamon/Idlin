const assert = require("node:assert/strict");
const fs = require("node:fs");
const native = require("./runtime.cjs");
const bundle = native.createRuntime(
  Function(fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules")(),
);
const { localClock } = require("./clock.cjs");
const company = Array.from({ length: 21 }, (_, i) => "Hand" + i);
const clock = localClock(company);
const initial = clock.snapshot();
assert.ok(!clock.chat(company[0], "!where Hand1"));
assert.ok(!clock.chat("stranger", "!where"));
assert.equal(clock.snapshot(), initial);
assert.ok(clock.chat(company[0], "!where"));
assert.ok(clock.chat(company[1], "!hunt first"));
const restarted = localClock(company, clock.snapshot());
assert.equal(clock.frame(), restarted.frame());
assert.deepEqual(
  native.unpackWorld(clock.snapshot(), company).calls.map((c) => c.name),
  company.slice(0, 2),
);
for (const r of [native, bundle]) {
  const { call, active, advance, note, validate } = r.spotlight;
  const names = Array.from({ length: 64 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
  const small = r.valley(names.slice(0, 20), true);
  assert.equal(call(small, names[0]), false);
  const t = r.valley(names, true);
  r.stepVoyage(t);
  assert.equal(call(t, "absent"), false);
  for (const name of names.slice().reverse()) assert.ok(call(t, name));
  assert.ok(call(t, names[4]));
  assert.equal(t.calls.length, 64);
  const packed = r.packWorld(t);
  const restored = r.unpackWorld(packed, names);
  assert.equal(r.packWorld(restored), packed);
  assert.deepEqual(active(r.unpackWorld(r.packWorld(t, true), names, [], true)), active(t));
  for (const mutate of [
    (w) => w.calls[4].start--,
    (w) => (w.calls[1].name = names[0]),
    (w) => w.calls[0].at++,
    (w) => (w.news = [{ name: names[0], reason: "danger", at: t.tick }]),
  ]) {
    const bad = r.unpackWorld(packed, names);
    mutate(bad);
    assert.throws(() => r.unpackWorld(r.packWorld(bad), names));
  }
  for (let i = 0; i < 960; i++) {
    const first = Math.floor(i / 60) * 4;
    assert.deepEqual(
      active(restored).map((c) => c.name),
      names.slice(first, first + 4),
    );
    r.stepVoyage(restored);
  }
  assert.equal(active(restored).length, 0);
  for (const size of [21, 64, 128]) {
    const world = { crew: Array.from({ length: size }, (_, i) => ({ name: String(i) })), tick: 10 };
    const flood = { ...world };
    note(flood, "5", "rare");
    advance(flood, (i) => (i === 4 ? "fight" : "flood"));
    assert.deepEqual(flood.highlights.map((e) => e.reason).sort(), ["fight", "flood", "rare"]);
    note(world, "3", "rare");
    note(world, "3", "delivery");
    assert.equal(world.news[0].reason, "rare");
    advance(world, (i) => ["fight", "target", undefined, undefined, "danger"][i]);
    assert.deepEqual(world.highlights.map((e) => e.reason).sort(), ["danger", "fight", "target"]);
    for (; world.tick < 400; world.tick++) {
      advance(world, () => "danger");
      assert.equal(world.highlights.length, 3);
      validate(world);
    }
  }
}
console.log("Spotlight calls, priority, capacity and restart passed in both builds");
