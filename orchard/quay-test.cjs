const assert = require("node:assert/strict");
const { join, leave, point, pose, step, valid, laneWidth } = require("./quay.ts");
const {
  basinOrder,
  deckPace,
  packWorld,
  position,
  stepVoyage,
  unpackWorld,
  valley,
} = require("./runtime.cjs");

function launch(size) {
  const names = Array.from({ length: size }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
  const town = valley(names, true);
  town.voyage = true;
  while (!town.expedition && town.tick < 5000) stepVoyage(town);
  return { town, names };
}

for (const [size, deadline] of [
  [64, 171],
  [100, 236],
]) {
  const { town, names } = launch(size);
  const field = town.expedition;
  const next = new Map();
  for (const m of field.crew) {
    if (!m.quay) continue;
    const road = m.quay.road === "flax" ? "pears" : m.quay.road;
    assert.ok(m.delay >= (next.get(road) ?? 0));
    if (m.index < 12) assert.equal(m.delay, m.index * 5);
    next.set(road, m.delay + 5);
  }
  const started = new Set();
  let resumed;
  while (field.tick < deadline) {
    stepVoyage(town);
    if (resumed) stepVoyage(resumed);
    if (field.tick === 90) resumed = unpackWorld(packWorld(town), names);
    for (const m of field.crew) if (m.run > 0) started.add(m.index);
  }
  assert.equal(started.size, size);
  assert.equal(packWorld(town), packWorld(resumed));
}

function landing(size) {
  const { town } = launch(size);
  const crew = town.expedition.crew;
  for (const member of crew) delete member.quay;
  for (const member of crew) join(crew, member);
  return town.expedition;
}

for (const size of [15, 20]) assert.ok(landing(size).crew.every((m) => !m.quay));
const { crew, sites } = landing(64);
const roads = new Map(sites.map((s) => [s.id, s.road]));
const counts = {};
for (const { quay } of crew) counts[quay.road] = (counts[quay.road] ?? 0) + 1;
assert.deepEqual(counts, { pears: 18, flax: 6, reeds: 26, silver: 8, tin: 6 });
assert.ok(valid(crew));
const file = crew.filter((m) => m.quay.road === "reeds" && m.quay.side === -1);
const feet = (m, fraction = 1) => point(roads, m.quay, fraction);
const before = crew.map((m) => feet(m));
for (const [i, [x, y]] of before.entries())
  for (const [u, v] of before.slice(i + 1)) assert.ok(Math.hypot(x - u, y - v) >= 9);

const cancelled = file[4];
leave(crew, cancelled);
const closing = new Set(file.slice(5));
for (let tick = 0; tick < 6; tick++) {
  for (const m of crew) {
    if (!m.quay) continue;
    const last = feet(m);
    step(m.quay);
    assert.deepEqual(feet(m, 0), last);
    const [x, y] = feet(m);
    if (closing.has(m)) {
      const distance = Math.hypot(x - last[0], y - last[1]);
      assert.ok(distance > 0 && distance <= deckPace);
    } else assert.deepEqual([x, y], before[m.index]);
  }
}
for (const m of closing) assert.deepEqual(feet(m), before[file[file.indexOf(m) - 1].index]);
join(crew, cancelled);
assert.equal(cancelled.quay.rank, file.length - 1);
assert.ok(valid(crew));

// A second gap opens while a file is still closing the first.
leave(crew, file[0]);
for (const m of crew) if (m.quay) step(m.quay);
const midway = feet(file[2]);
leave(crew, file[1]);
assert.deepEqual(feet(file[2]), midway);
const replay = JSON.parse(JSON.stringify(file[2].quay));
for (let i = 0; i < 11; i++) {
  step(file[2].quay);
  step(replay);
  assert.deepEqual(replay, file[2].quay);
}
assert.deepEqual(feet(file[2]), before[file[0].index]);
assert.ok(valid(crew));
for (const bad of [{ side: 0 }, { road: "missing" }, { rank: 1 }, { remaining: -1 }]) {
  const copy = structuredClone(crew);
  Object.assign(copy[file[2].index].quay, bad);
  assert.equal(valid(copy), false);
}

function recall(n) {
  const { town, names } = launch(n);
  const field = town.expedition;
  const { crew } = field;
  if (n <= 20) {
    assert.ok(crew.every((m) => !m.quay));
    return;
  }
  assert.equal(crew.filter((m) => m.quay).length, n - 1);
  let last = crew.map((m) => pose(roads, m, 1));
  let fastest = 0,
    closest = Infinity,
    still = 0,
    moving = 0;
  let resumed;
  while (field.tick < 600 && !crew.every((m) => m.deckAt === m.deckPath.length)) {
    if (field.tick === 1) for (const m of crew) basinOrder(m, null);
    if (field.tick === 105 && n === 64) {
      const saved = packWorld(town);
      resumed = unpackWorld(saved, names);
      assert.equal(packWorld(resumed), saved);
      assert.ok(crew.filter((m) => m.quay).length >= 30);
      const file = crew.find((m) => m.quay);
      const walker = crew.find((m) => m.approach);
      for (const [entry, key, value] of [
        [file.quay, "side", 0],
        [walker.approach, "left", 999],
      ]) {
        const original = entry[key];
        entry[key] = value;
        assert.throws(() => unpackWorld(packWorld(town), names), /expedition/);
        entry[key] = original;
      }
    }
    stepVoyage(town);
    if (resumed) stepVoyage(resumed);
    if (field.tick > 1) checkGate(field);
    const current = crew.map((m) => pose(roads, m, 1));
    const stationary = [],
      walking = [];
    for (const [i, m] of crew.entries()) {
      const start = pose(roads, m, 0);
      const end = current[i];
      if (!end) {
        if (last[i]) assert.deepEqual([last[i].x, last[i].y], m.deckPath.points[0]);
        continue;
      }
      assert.deepEqual([start.x, start.y], [last[i].x, last[i].y]);
      const speed = Math.hypot(end.dx, end.dy);
      fastest = Math.max(fastest, speed);
      assert.ok(speed <= deckPace);
      if (m.approach?.paused || (m.quay && !m.quay.previous)) {
        assert.equal(speed, 0);
        stationary.push(end);
        still++;
      } else {
        assert.ok(speed > 0);
        walking.push(end);
        moving++;
      }
    }
    for (const a of stationary)
      for (const b of walking) closest = Math.min(closest, Math.hypot(a.x - b.x, a.y - b.y));
    last = current;
  }
  assert.ok(field.tick < 600);
  assert.ok(closest >= 6);
  assert.ok(still > 0 && moving > 0);
  if (resumed) assert.equal(packWorld(resumed), packWorld(town));
  console.log({ n, finish: field.tick, still, moving, fastest, closest });
}
function checkGate(field) {
  const waiting = field.crew.filter(
    (m) => m.state === "home" && !m.delay && !m.deckAt && !m.quay && !m.approach,
  );
  assert.ok(waiting.length <= 3, "Gate at " + field.tick + ": " + waiting.map((m) => m.index));
}
for (const n of [15, 20, 21, 32, 48, 64]) recall(n);

// During the opening a recall can turn around a group inside the
// first places while the next group is already walking to the gate.
function interrupted(size, at) {
  const { town, names } = launch(size);
  const field = town.expedition;
  while (field.tick < at) stepVoyage(town);
  for (const m of field.crew) basinOrder(m, null);
  let resumed;
  while (field.tick < 1200 && field.crew.some((m) => m.deckAt !== m.deckPath.length)) {
    stepVoyage(town);
    if (resumed) stepVoyage(resumed);
    checkGate(field);
    const stopped = field.crew.find((m) => m.approach?.paused);
    if (stopped && !resumed) {
      const saved = packWorld(town);
      resumed = unpackWorld(saved, names);
      assert.equal(packWorld(resumed), saved);
      const p = pose(roads, stopped, 0.5);
      assert.deepEqual([p.dx, p.dy], [0, 0]);
      assert.deepEqual(p, pose(roads, resumed.expedition.crew[stopped.index], 0.5));
      stopped.approach.paused = 1;
      assert.throws(() => unpackWorld(packWorld(town), names), /expedition/);
      stopped.approach.paused = true;
    }
  }
  assert.ok(field.tick < 1200);
  if (at === 93) assert.ok(resumed);
  if (resumed) assert.equal(packWorld(resumed), packWorld(town));
}
for (const size of [21, 32, 48]) interrupted(size, 62);
for (const at of [21, 93, 162]) interrupted(64, at);

{
  const { town, names } = launch(64);
  const field = town.expedition;
  stepVoyage(town);
  for (const m of field.crew) basinOrder(m, null);
  while (field.tick < 23) stepVoyage(town);
  const member = field.crew.find((m) => m.quay?.road === "reeds" && m.quay.rank === 4);
  const start = pose(roads, member, 1);
  basinOrder(member, field.sites[0]);
  stepVoyage(town);
  const next = pose(roads, member, 0);
  assert.deepEqual([next.x, next.y], [start.x, start.y]);
  assert.equal(member.quay, undefined);
  assert.equal(member.approach.road, "reeds");
  const resumed = unpackWorld(packWorld(town), names);
  while (field.tick < 95) {
    stepVoyage(town);
    stepVoyage(resumed);
  }
  assert.equal(member.site, field.sites[0]);
  assert.ok(member.run > 0);
  assert.equal(packWorld(resumed), packWorld(town));
}

{
  const { town } = launch(64);
  const field = town.expedition;
  while (field.tick < 1929) stepVoyage(town);
  for (const m of field.crew) basinOrder(m, null);
  while (town.expedition) stepVoyage(town);
  assert.ok(field.crew.every((m) => m.state === "home"));
  assert.equal(field.siege.turned, 180);
}

// A recall after the initial launch sends people back from both sides
// of the city. They join files while loaded neighbours deliver directly.
function roadReturn() {
  const { town, names } = launch(64);
  const field = town.expedition;
  while (field.tick < 300) stepVoyage(town);
  for (const m of field.crew) basinOrder(m, null);
  let resumed,
    peak = 0,
    joined = 0;
  while (field.tick < 1300 && field.crew.some((m) => m.deckAt !== m.deckPath.length)) {
    stepVoyage(town);
    if (resumed) stepVoyage(resumed);
    const waiting = field.crew.filter(
      (m) => m.state === "home" && !m.delay && !m.deckAt && !m.quay && !m.approach,
    );
    peak = Math.max(peak, waiting.length);
    for (const m of field.crew) {
      const active = pose(roads, m, 1);
      if (!active) continue;
      assert.ok(Math.hypot(active.dx, active.dy) <= deckPace);
      if (m.quay?.entering !== undefined) {
        assert.equal(m.bundle, 0);
        if (!resumed && m.quay.rank > 0) {
          resumed = unpackWorld(packWorld(town), names);
          assert.equal(packWorld(resumed), packWorld(town));
        }
        if (!m.quay.entering) joined++;
      }
    }
  }
  assert.ok(joined > 20 && resumed);
  assert.ok(peak <= 3);
  assert.ok(field.tick < 1300);
  assert.equal(packWorld(town), packWorld(resumed));
  console.log({ recall: 300, joined, peak, finish: field.tick });
}
roadReturn();

// Include walkers who have left their places. A clear centre in the
// queue alone does not stop the ordinary road lanes crossing a file.
function clearance(size, recallAt) {
  const { town } = launch(size);
  const field = town.expedition;
  let closest = Infinity;
  const passing = new Set();
  while (field.tick < (recallAt ? 950 : 340)) {
    if (recallAt && field.tick === recallAt) for (const m of field.crew) basinOrder(m, null);
    stepVoyage(town);
    for (const fraction of [0, 0.5]) {
      const held = field.crew
        .filter((m) => m.quay && !m.quay.previous && m.quay.entering === undefined)
        .map((m) => pose(roads, m, fraction));
      if (!held.length) break;
      for (const m of field.crew) {
        if (m.deckAt || m.priorDeck) continue;
        const p = pose(roads, m, fraction);
        if (p && !p.dx && !p.dy) continue;
        const travel = m.priorRun + (m.run - m.priorRun) * fraction;
        if (!p && travel > 300) continue;
        const [x, y] = position(m.site.road, travel);
        const base = y + ((m.index % 3) - 1) * 9 * laneWidth(size, travel);
        for (const other of held) {
          const gap = Math.hypot((p?.x ?? x) - other.x, (p?.y ?? base) - other.y);
          if (!p && gap < 15) passing.add(m.index);
          closest = Math.min(closest, gap);
          assert.ok(gap >= 6, [size, recallAt, field.tick, m.index, gap].join("/"));
        }
      }
    }
  }
  assert.ok(passing.size > 0);
  console.log({ size, recallAt, passing: passing.size, closest });
}
for (const size of [21, 32, 48, 64, 100]) clearance(size, 0);
clearance(64, 300);
