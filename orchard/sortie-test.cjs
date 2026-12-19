const assert = require("node:assert/strict");
const { localClock } = require("./clock.cjs");
const r = require("./runtime.cjs");
for (const n of [15, 100]) {
  const names =
    n === 15
      ? require("./crew.cjs").readCrew().names
      : Array.from({ length: n }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
  const owner = localClock(names, null, null, undefined, true, undefined, undefined, true);
  let t = r.unpackWorld(owner.snapshot(), names);
  assert(t.open && t.drive && !t.post);
  assert(t.crew.every((m) => m.school && (m.role === 5 || m.role === 7)));
  if (n === 100) {
    const escorts = t.packs[0].flankers;
    assert(escorts.every((f) => f.max > 24 && f.health === f.max));
    escorts[0].max++;
    assert.throws(() => r.unpackWorld(r.packWorld(t), names), /Invalid frost spirit/);
    // A voyage saved before scaling keeps its existing herd.
    for (const f of escorts) f.max = f.health = 24;
    assert.equal(r.unpackWorld(r.packWorld(t), names).packs[0].flankers[0].max, 24);
    t = r.unpackWorld(owner.snapshot(), names);
  }
  const participants = new Set(),
    reinforced = new Set(),
    hit = new Set();
  let elapsed = 0,
    active = 0;
  while (!t.expedition && !t.journeys && t.tick < 4000) {
    const dt = r.stepMillis(t);
    elapsed += dt;
    if (t.crew.some((m) => m.fighting)) active += dt;
    for (const m of t.crew) if (m.fighting) participants.add(m.name);
    let reload = false;
    const packs = t.packs.slice();
    r.stepVoyage(t);
    for (const i of [0, 2]) {
      const pack = t.packs[i];
      if (pack !== packs[i] && t.phase === "landing") {
        assert(packs[i].spent);
        reinforced.add(i);
        const s = r.packWorld(t);
        reload = true;
        const restored = r.unpackWorld(s, names);
        assert.equal(r.packWorld(restored) === s, true);
        const frame = r.unpackWorld(r.packWorld(t, true), names, [], true);
        assert.equal(frame.packs[i].hunters, pack.hunters);
      }
      if (reinforced.has(i) && pack.lastHit === t.tick) hit.add(i);
    }
    if (reload) t = r.unpackWorld(r.packWorld(t), names);
  }
  assert(t.expedition);
  assert.equal(participants.size, n);
  assert.equal(hit.size, 2);
  assert(active * 2 > elapsed);
  console.log(n, "heroes fought both waves in both pockets", active, "ms of combat in", elapsed);
}
const names = require("./crew.cjs").readCrew().names;
const original = localClock(names, null, null, undefined, true);
const legacy = original.snapshot();
const resumed = localClock(names, legacy, null, undefined, true, undefined, undefined, true);
assert.equal(resumed.snapshot() === legacy, true);
resumed.prepareHeroes();
const state = r.unpackWorld(resumed.snapshot(), names);
assert(!state.open);
const m = state.crew[0];
m.preference = -1;
state.crew[1].destination = 1;
r.assignments(state);
assert(m.role < 5);
assert.equal(state.crew[1].role, 6);
