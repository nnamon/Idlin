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
  company.slice(0, 1),
);
for (const r of [native, bundle]) {
  const { call, active, advance, note, validate, rows } = r.spotlight;
  const names = Array.from({ length: 64 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
  const crew = names.map((name) => ({ name }));
  for (const seats of [
    [0, 1, 2, 3],
    [0, 16, 32, 48],
    [60, 61, 62, 63],
  ]) {
    const world = { crew, tick: 10 };
    const totals = seats.map(() => 0);
    const runs = seats.map(() => 0);
    for (; world.tick <= 3840; world.tick += 10) {
      advance(world, (i) => (seats.includes(i) ? "danger" : undefined));
      for (const [k, seat] of seats.entries()) {
        const seen = world.highlights.some((e) => e.name === names[seat]);
        if (seen) totals[k] += 10;
        runs[k] = seen ? runs[k] + 10 : 0;
        assert(runs[k] <= 80);
      }
    }
    assert(Math.max(...totals) - Math.min(...totals) <= 60);
  }
  const quiet = { crew, tick: 10 };
  advance(quiet, () => "quiet");
  const first = quiet.highlights[0].name;
  quiet.tick = 20;
  advance(quiet, (i) => (i > 60 ? "danger" : "quiet"));
  assert(quiet.highlights.every((e) => e.reason === "danger"));
  const seen = new Set();
  for (quiet.tick = 30; quiet.tick <= 1450; quiet.tick += 10) {
    const prior = quiet.highlights;
    advance(quiet, () => "quiet");
    validate(quiet);
    const fresh = quiet.highlights.filter((e) => !prior.some((p) => p.name === e.name));
    assert(fresh.length <= 1);
    for (const e of fresh) {
      if (!seen.size) assert.equal(e.name, first);
      seen.add(e.name);
    }
    for (const e of quiet.highlights) {
      const p = prior.find((p) => p.name === e.name);
      if (p) assert.equal(p.slot, e.slot);
    }
  }
  assert.equal(seen.size, 64);
  for (const entry of quiet.highlights) {
    const promoted = structuredClone(quiet);
    call(promoted, entry.name);
    assert.equal(rows(promoted)[entry.slot].name, entry.name);
  }
  const overlap = { crew, tick: 1 };
  for (; overlap.tick <= 61; overlap.tick++) {
    advance(overlap, () => "quiet");
    if (overlap.tick === 1) call(overlap, names[63]);
    if (overlap.tick === 24) call(overlap, names[62]);
    validate(overlap);
    if (overlap.tick < 61) assert.equal(rows(overlap)[0].name, names[63]);
    if (overlap.tick >= 24) assert.equal(rows(overlap)[2].name, names[62]);
  }
  const burst = { crew, tick: 10 };
  for (const name of names.slice(0, 4)) call(burst, name);
  advance(burst, (i) => (i === 3 ? "danger" : "quiet"));
  assert.equal(rows(burst).find((e) => e?.name === names[3])?.reason, "danger");
  const growing = { crew: crew.slice(0, 21), tick: 10 };
  advance(growing, (i) => (i === 5 ? "quiet" : undefined));
  growing.crew.push(crew[21]);
  growing.tick++;
  advance(growing, () => "quiet");
  validate(growing);
  assert.equal(growing.rotation.at(-1), names[21]);
  growing.tick = 20;
  advance(growing, (i) => (i >= 19 ? "danger" : "quiet"));
  growing.tick = 30;
  advance(growing, () => "quiet");
  assert.equal(growing.rotation[0], names[5]);
  for (const damage of [
    (w) => w.rotation.pop(),
    (w) => w.rotation.push(w.rotation[0]),
    (w) => (w.highlights[0].slot = 3),
    (w) => (w.highlights[0].slot = w.highlights[1].slot),
    (w) => delete w.rotation,
    (w) => (w.highlights[0].at = w.tick - 60),
  ]) {
    const bad = structuredClone(quiet);
    damage(bad);
    assert.throws(() => validate(bad), /crowd|Expired quiet/);
  }
  const small = r.valley(names.slice(0, 20), true);
  r.stepVoyage(small);
  assert(call(small, names[0]));
  const savedSmall = r.unpackWorld(r.packWorld(small), names.slice(0, 20));
  assert.equal(active(savedSmall)[0].name, names[0]);
  for (let i = 0; i < 60; i++) r.stepVoyage(savedSmall);
  assert.deepEqual(active(savedSmall), []);
  assert(!savedSmall.highlights && !savedSmall.rotation);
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
    (w) => (w.calls[0].slot = 3),
    (w) => (w.calls[1].slot = w.calls[0].slot),
    (w) => (w.calls[2].slot = 2),
    (w) => (w.news = [{ name: names[0], reason: "rare", at: t.tick, slot: 1 }]),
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
  const plain = r.valley(names, true);
  let called = r.valley(names, true);
  const named = new Set();
  const gameplay = (world) => {
    const copy = { ...world };
    for (const key of ["rotation", "highlights", "calls"]) delete copy[key];
    return r.packWorld(copy);
  };
  while (plain.tick < 4647) {
    r.stepVoyage(plain);
    r.stepVoyage(called);
    if (plain.tick % 97 === 1) call(called, names[plain.tick % names.length]);
    for (const e of plain.highlights ?? []) named.add(e.name);
    if (plain.tick === 1665) assert.equal(named.size, names.length);
    if (plain.tick === 75 || plain.tick === 2115) {
      const saved = r.packWorld(called);
      const resumed = r.unpackWorld(saved, names);
      assert.equal(r.packWorld(resumed), saved);
      for (let i = 0; i < 60; i++) {
        r.stepVoyage(resumed);
        r.stepVoyage(called);
        assert.deepEqual(resumed.highlights, called.highlights);
        r.stepVoyage(plain);
        for (const e of plain.highlights) named.add(e.name);
      }
      assert.equal(r.packWorld(resumed), r.packWorld(called));
      called = resumed;
    }
    if (plain.tick % 500 === 0 || plain.tick === 4647)
      assert.ok(gameplay(plain) === gameplay(called), "Calls changed the voyage at " + plain.tick);
  }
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
