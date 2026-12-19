const assert = require("node:assert/strict");
const fs = require("node:fs");
const native = require("./runtime.cjs");
const bundled = native.createRuntime(
  Function(fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules")(),
);
const { worldHash } = require("./voyage-hash.cjs");
const controls = new Map([
  [15, "a7cb256df437751259ea86b518a2a35e42b1f4f5d65e9d076ad65d74d5b2808b"],
  [20, "c5d77ebfb816f149702a264b8a81fc580cc3b4667ce726c2b70368da65df59b5"],
]);
const long = process.env.IDLIN_LONG === "1";
function run(r, n, initial, at, reverse, restore) {
  const names = Array.from({ length: n }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
  const late = names.splice(initial);
  let t = r.valley(names, true);
  t.voyage = true;
  while (!t.expedition || t.expedition.crew.length < n) {
    assert.ok(t.tick < 30000);
    r.stepVoyage(t, t.crew.length === n ? [] : late);
  }
  let f = t.expedition;
  const counts = [],
    waits = Array(n).fill(0),
    longest = [0, 0];
  let finish,
    minFeet = Infinity,
    minGap = Infinity,
    peak = 0,
    flight = 0,
    waiting = 0;
  const waves = new Set(f.siege.flight.filter((a) => a.index === 0).map((a) => a.contact));
  const upper = (m) => {
    const [x, y] = m.deckPath.points.at(-1);
    return y < 400 && x < 850;
  };
  while (f.tick < 2500) {
    if (f.tick === at) for (const m of f.crew) r.basinOrder(m, null);
    if (reverse) {
      // Orders on the back rail used to send a worker across a climber
      // at tick 985, even though the file on the flight kept its gap.
      if (reverse === "stagger" && f.tick > 50 && f.tick < 1499 && f.tick % 3 === 0) {
        const m = f.crew[(f.tick * 37 + 8 * 53) % n];
        r.basinOrder(m, m.state === "home" ? f.sites[0] : null, f);
      }
      if (f.tick === 26) r.basinOrder(f.crew[3], f.sites[0]);
      if (f.tick === 29) r.basinOrder(f.crew[3], null);
      if (f.tick === 105) r.basinOrder(f.crew[2], f.sites[0]);
      if (f.tick === 200) r.basinOrder(f.crew[0], f.sites[1]);
      if (f.tick === 600) for (const m of f.crew) r.basinOrder(m, f.sites[0]);
      if (f.tick === 760) for (const m of f.crew) r.basinOrder(m, null);
    }
    if (restore && [at + 26, at + 104, at + 107, at + 210, at + 619, at + 765].includes(f.tick)) {
      const saved = r.packWorld(t);
      t = r.unpackWorld(saved, names, late);
      assert.equal(r.packWorld(t), saved);
      f = t.expedition;
    }
    r.stepVoyage(t);
    let ready = 0,
      quay = 0;
    const ramp = [],
      stairs = [];
    for (const m of f.crew) {
      const p = m.deckPath,
        u = Number(upper(m));
      if (m.deckAt === p.length) {
        ready++;
        continue;
      }
      if (f.tick > at && m.state === "home" && m.deckAt === m.priorDeck) {
        waits[m.index]++;
        longest[u] = Math.max(longest[u], waits[m.index]);
        if (!m.delay && !m.deckAt) quay++;
        if (n > 20) assert.equal(m.deckAt, 0, "Stopped on route at " + f.tick);
      } else waits[m.index] = 0;
      if (m.deckAt > 0 && m.deckAt <= p.stops[2]) ramp.push(m);
      if (u && m.deckAt > p.stops[3] && m.deckAt <= p.stops[4]) stairs.push(m);
    }
    if (n > 20) {
      const feet = f.crew.filter((m) => m.deckAt > 0).map((m) => r.position(m.deckPath, m.deckAt));
      for (let i = 0; i < feet.length; i++) {
        const [x, y] = feet[i];
        for (let j = 0; j < i; j++) {
          const dx = x - feet[j][0],
            dy = y - feet[j][1];
          minFeet = Math.min(minFeet, dx * dx + dy * dy);
        }
      }
      assert.ok(minFeet >= 36, [n, initial, at, f.tick, minFeet].join(","));
    }
    peak = Math.max(peak, ramp.length);
    flight = Math.max(flight, stairs.length);
    waiting = Math.max(waiting, quay);
    if (n > 20)
      for (const lane of [ramp, stairs]) {
        lane.sort((a, b) => a.deckAt - b.deckAt);
        for (let i = 1; i < lane.length; i++) {
          const a = lane[i - 1],
            b = lane[i];
          minGap = Math.min(minGap, b.deckAt - a.deckAt);
          assert.ok(
            b.deckAt - a.deckAt >= 13 - 1e-6,
            "Gap " + [n, f.tick, a.index, b.index, a.deckAt, b.deckAt],
          );
          const lowerUp = a.deckAt > a.priorDeck,
            higherUp = b.deckAt > b.priorDeck;
          assert.ok(
            lowerUp === higherUp || (lane === ramp && !lowerUp && higherUp),
            "Head-on traffic " + f.tick,
          );
        }
      }
    if (reverse === true && f.tick === 106)
      assert.ok(f.crew[2].deckAt > f.crew[2].priorDeck, "Turned into climbers");
    if (reverse === true) {
      if (f.tick === 106) assert.equal(r.fieldActivity(f.crew[2], f), "Boarding");
      if (f.tick === 181) assert.equal(r.fieldActivity(f.crew[2], f), "Waiting for the stairs");
      if (f.tick === 251) assert.equal(r.fieldActivity(f.crew[2], f), "Going ashore");
      if (f.tick === 350) for (const i of [2, 0]) assert.equal(f.crew[i].deckAt, 0);
    }
    if (ready === n) finish ??= f.tick;
    if (waves.has(f.tick)) counts.push(f.siege.workers);
  }
  if (n > 20) {
    assert.equal(counts.at(-1), n);
    if (!reverse && at === 1) assert.ok(finish < 600);
  }
  if (n === 64 && at === 1 && reverse !== "stagger") assert.ok(flight >= 4);
  if (controls.has(n) && at === 1800) assert.equal(worldHash(t), controls.get(n));
  return {
    n,
    initial,
    at,
    reverse,
    minFeet: Math.sqrt(minFeet),
    minGap,
    longest,
    finish,
    peak,
    flight,
    waiting,
    counts,
    hash: worldHash(t),
  };
}
for (const n of long ? [15, 20, 21, 32, 48, 64] : [64])
  for (const initial of long && n > 20 ? [n, 20] : [n]) {
    for (const at of long ? [1, 900, 1800] : [1, 1800])
      for (const reverse of n === 64 && at === 1 ? [true, "stagger", false] : [false]) {
        const result = run(native, n, initial, at, reverse, false);
        assert.deepEqual(run(bundled, n, initial, at, reverse, true), result);
        console.log(JSON.stringify(result));
      }
  }

if (long) for (let size = 65; size < 100; size++) run(native, size, size, 1, "stagger", false);
for (const reverse of [false, "stagger"]) {
  const result = run(native, 100, 100, 1, reverse, false);
  assert.deepEqual(run(bundled, 100, 100, 1, reverse, true), result);
  console.log(JSON.stringify(result));
}

function delayedOrders(r, restore) {
  const names = Array.from({ length: 97 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
  let town = r.valley(names, true);
  town.voyage = true;
  const field = () => town.expedition;
  const worker = () => field().crew[21];
  const advance = (tick) => {
    while (!field() || field().tick < tick) r.stepVoyage(town);
  };
  const order = (name, cmd) => assert(r.fieldCommand(field(), name, cmd, town));
  advance(1);
  for (const name of names) order(name, "recall");
  advance(1910);
  for (const name of names) order(name, "gather Copper");
  assert(field().crew.every((m) => m.checkReturn));
  advance(1934);
  assert.equal(worker().state, "out");
  assert.equal(worker().deckAt, worker().deckPath.length);
  const queued = r.packWorld(town);
  const frames = [];
  for (const tick of [1934, 1935, 2000, 2649]) {
    advance(tick);
    const frame = r.packWorld(town, true);
    frames.push(worldHash(town));
    if (restore) {
      assert(r.packWorld(r.unpackWorld(frame, names, [], true), true) === frame);
      town = r.unpackWorld(r.packWorld(town), names);
    }
    if (tick === 1934) continue;
    assert.equal(worker().state, "home");
    assert(!worker().checkReturn && worker().recall);
    if (tick === 2000) assert(field().crew.some((m) => m.run > 0));
  }
  assert(field().crew.every((m) => !m.run));
  town = r.unpackWorld(queued, names);
  // Lose the last stock while a worker is descending. The stairs stay
  // one-way until the worker steps off at the foot.
  advance(1937);
  const ramp = field().crew[86];
  assert(ramp.checkReturn && ramp.deckAt > 0);
  ramp.site.stock = 0;
  advance(1938);
  assert.equal(ramp.deckAt, 0);
  assert.equal(ramp.state, "out");
  assert(ramp.checkReturn);
  advance(1939);
  assert.equal(ramp.state, "home");
  assert(!ramp.checkReturn && !ramp.run);
  town = r.unpackWorld(queued, names);
  worker().checkReturn = "yes";
  assert.throws(() => r.unpackWorld(r.packWorld(town), names), /expedition/);
  town = r.unpackWorld(queued, names);
  order("Demo22", "recall");
  assert(!worker().checkReturn);
  advance(2450);
  order("Demo22", "gather Wool");
  if (restore) town = r.unpackWorld(r.packWorld(town), names);
  assert.equal(worker().checkReturn, false);
  advance(2649);
  assert(worker().run > 0);
  advance(2650);
  assert.equal(worker().state, "stranded");
  return frames;
}
assert.deepEqual(delayedOrders(native, false), delayedOrders(bundled, true));

function departure(r) {
  const names = Array.from({ length: 64 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
  const t = r.valley(names, true);
  t.voyage = true;
  while (!t.expedition) r.stepVoyage(t);
  const initial = r.packWorld(t);
  const f = t.expedition;
  while (f.tick < 1400) r.stepVoyage(t);
  const worker = f.crew[0];
  assert.equal(worker.deckAt, worker.deckPath.length);
  r.basinOrder(
    worker,
    f.sites.find((s) => s.name === "River glass"),
  );
  while (worker.deckAt && f.tick < 1660) r.stepVoyage(t);
  assert.equal(worker.deckAt, 0, "Winch departure starved by arrivals");
  while (f.tick < r.basinDeadline) r.stepVoyage(t);
  assert.equal(worker.state, "home");
  assert.equal(worker.deckAt, worker.deckPath.length);
  const early = r.unpackWorld(initial, names),
    field = early.expedition;
  r.stepVoyage(early);
  for (const m of field.crew) r.basinOrder(m, null);
  while (field.tick < 48) r.stepVoyage(early);
  const tail = field.crew.find((m) => m.deckAt === 2 * r.deckPace);
  assert.equal(tail.deckAt, 2 * r.deckPace);
  r.basinOrder(tail, field.sites[0]);
  for (let i = 0; i < 3; i++) r.stepVoyage(early);
  assert.equal(tail.deckAt, 0, "Clear ramp turn");
  // Reproduce a pre-column checkpoint with a worker descending
  // towards a file held at the ramp head.
  const old = r.unpackWorld(initial, names),
    crew = old.expedition.crew;
  for (const m of crew) {
    delete m.quay;
    r.basinOrder(m, null);
  }
  r.basinOrder(crew[10], old.expedition.sites[0]);
  crew[10].deckAt = 152;
  crew[10].priorDeck = 152 + r.deckPace;
  for (let i = 0; i < 5; i++)
    crew[11 + i].deckAt = crew[11 + i].priorDeck = crew[11].deckPath.stops[2] - 13 * i;
  // A worker can still be climbing behind the stopped queue.
  crew[15].priorDeck -= r.deckPace;
  const resumed = r.unpackWorld(r.packWorld(old), names);
  for (let i = 0; i < 60; i++) {
    r.stepVoyage(resumed);
    const c = resumed.expedition.crew;
    if (c[10].deckAt > 0)
      for (const m of c.slice(11, 16))
        assert.ok(m.deckAt <= m.priorDeck, "Walked into a legacy descent");
  }
}
for (const r of [native, bundled]) departure(r);

// One worker repeatedly changing orders, and successive workers sent
// ashore during the siege, must both leave room for returning citizens.
function contested(r, n, restore) {
  const names = Array.from({ length: n }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
  let t = r.valley(names, true);
  t.voyage = true;
  while (!t.expedition) r.stepVoyage(t);
  const waves = [],
    waits = Array(n).fill(0),
    sent = new Set(),
    checked = new Set();
  let longest = 0;
  while (t.expedition.tick < 2650) {
    const f = t.expedition,
      tick = f.tick,
      site = f.sites.find((s) => s.name === "Flax");
    if (tick === 1800) for (const m of f.crew) if (n === 21 || m.index) r.basinOrder(m, null);
    if (n === 64) {
      if ([1700, 1925, 2147, 2321, 2473].includes(tick)) r.basinOrder(f.crew[0], site);
      if ([1919, 2141, 2315, 2467].includes(tick)) r.basinOrder(f.crew[0], null);
    } else if (tick >= 1900 && tick < 2500 && (tick - 1900) % 60 === 0) {
      const worker = f.crew.find((m) => m.deckAt === m.deckPath.length && !sent.has(m.index));
      assert.ok(worker);
      sent.add(worker.index);
      r.basinOrder(worker, site);
    }
    r.stepVoyage(t);
    for (const m of f.crew) {
      if (m.state === "home" && !m.deckAt && !m.delay)
        longest = Math.max(longest, ++waits[m.index]);
      else waits[m.index] = 0;
    }
    if ([2120, 2310, 2500].includes(f.tick)) waves.push(f.siege.workers);
    if (restore)
      for (const key of ["boardUntil", "leaveUntil"]) {
        if (f[key] === undefined || checked.has(key)) continue;
        const snapshot = r.packWorld(t);
        t = r.unpackWorld(snapshot, names);
        assert.equal(t.expedition[key], f[key]);
        assert.equal(r.packWorld(t), snapshot);
        const damaged = JSON.parse(snapshot);
        damaged.town.expedition[key] = f.tick + 999;
        assert.throws(() => r.unpackWorld(JSON.stringify(damaged), names), /expedition/);
        checked.add(key);
      }
  }
  if (restore) assert.equal(checked.size, 2);
  assert.ok(longest < 300, "Quay starved for " + longest + " ticks");
  assert.ok(waves.every((count) => count >= (n === 64 ? 45 : 10)));
  assert.equal(t.expedition.siege.turned, 180);
  for (const m of t.expedition.crew)
    if (m.index && !sent.has(m.index)) assert.equal(m.state, "home");
  return { waves, longest, hash: worldHash(t) };
}
for (const n of [21, 64])
  assert.deepEqual(contested(native, n, false), contested(bundled, n, true));

// Cancel the request at the winch just before the path clears, then
// repeat it as soon as another walker boards. Nobody starts down.
function withdrawn(r, n, restore) {
  const names = Array.from({ length: n }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
  let t = r.valley(names, true);
  t.voyage = true;
  while (!t.expedition) r.stepVoyage(t);
  const waits = Array(n).fill(0),
    waves = [],
    checked = new Set();
  let longest = 0,
    orders = 0;
  while (t.expedition.tick < r.basinDeadline) {
    const f = t.expedition,
      m = f.crew[0];
    if (f.tick === 1) r.basinOrder(m, null);
    if (f.tick === 1800) for (const other of f.crew.slice(1)) r.basinOrder(other, null);
    if (f.tick >= 1800 && f.tick < 2600) {
      const busy = f.crew.some(
        (x) =>
          x !== m &&
          x.deckAt > 0 &&
          x.deckAt < x.deckPath.length &&
          x.deckAt < m.deckPath.length + 13,
      );
      if (busy === (m.state === "home")) {
        r.basinOrder(m, busy ? f.sites.find((s) => s.name === "Flax") : null);
        orders++;
      }
    }
    r.stepVoyage(t);
    if (f.tick <= 1800) continue;
    assert.equal(m.deckAt, m.deckPath.length);
    for (const x of f.crew) {
      if (!x.deckAt && !x.delay && x.state === "home")
        longest = Math.max(longest, ++waits[x.index]);
      else waits[x.index] = 0;
    }
    if ([2120, 2310, 2500].includes(f.tick)) waves.push(f.siege.workers);
    if (restore)
      for (const key of ["holdSince", "boardUntil"]) {
        if (f[key] === undefined || checked.has(key)) continue;
        const saved = r.packWorld(t);
        t = r.unpackWorld(saved, names);
        assert.equal(t.expedition[key], f[key]);
        assert.equal(r.packWorld(t), saved);
        if (key === "holdSince") {
          const damaged = JSON.parse(saved);
          for (const value of [0, f.tick + 1, f.tick - 160, "1800"]) {
            damaged.town.expedition.holdSince = value;
            assert.throws(() => r.unpackWorld(JSON.stringify(damaged), names), /expedition/);
          }
        }
        checked.add(key);
      }
  }
  if (restore) assert.equal(checked.size, 2);
  assert.ok(orders >= 4);
  assert.ok(longest <= 160, "Cancelled requests held the quay for " + longest);
  assert.equal(waves.at(-1), n);
  assert.equal(t.expedition.siege.turned, 180);
  return { orders, longest, waves, hash: worldHash(t) };
}
for (const n of long ? [21, 32, 48, 64] : [64])
  assert.deepEqual(withdrawn(native, n, false), withdrawn(bundled, n, true));

// Alternating claimants cannot renew the same reservation.
const { traffic } = require("./ward.ts");
const field = { tick: 0, crew: [{ state: "home", deckAt: 0 }, { deckAt: 120 }, { deckAt: 110 }] };
for (let tick = 1; tick <= 161; tick++) {
  field.tick = tick;
  field.crew[1].state = tick % 2 ? "out" : "home";
  field.crew[2].state = tick % 2 ? "home" : "out";
  const turn = traffic(field);
  assert.equal(turn.holdQuay, tick <= 160);
  assert.equal(turn.holdWinch, tick === 161);
}

{
  const { names } = require("./crew.cjs").readCrew();
  const { XP_TABLE } = require("../packages/sim/src/skills.ts");
  const rules = require("./rules.ts");
  const { nightwings, rushWave, impact } = rules.ward;
  for (const tier of [undefined, true, 2, 3, 4, 5]) {
    const split = tier >= 4;
    for (const size of [1, 2]) {
      for (const charge of [0, 1, 2, 11, 12, 13]) {
        for (const reserve of [0, 1, 2]) {
          const shield = { charge, reserve, turned: 0, breaches: 0, spoiled: 0 };
          const moth = { size };
          impact(shield, moth, 2120, 10, tier);
          const cost = charge >= size ? 0 : split ? 1 : size - charge;
          const turned = cost <= reserve;
          assert.equal(moth.turned, turned);
          assert.equal(shield.reserve, turned ? reserve - cost : reserve);
          assert.equal(
            shield.charge,
            Math.max(0, charge - (tier === 5 && charge >= 12 ? 1 : size)),
          );
          assert.equal(shield.spoiled, turned ? 0 : size);
          assert.equal(shield.released, turned && cost ? 2120 : undefined);
        }
      }
    }
  }
  const { shieldStroke } = rules.progression;
  const expert = { xp: { engineering: XP_TABLE[25] } };
  const low = { charge: 7, reserve: 0 };
  assert.equal(shieldStroke({ xp: { engineering: XP_TABLE[25] - 1 } }, low), 1);
  assert.equal(shieldStroke(expert, low), 2);
  assert.equal(shieldStroke(expert, { ...low, charge: 8 }), 1);
  assert.equal(shieldStroke(expert, { ...low, reserve: 1 }), 1);
  assert.equal(shieldStroke(undefined, low), 1);
  const master = { xp: { engineering: XP_TABLE[40] } };
  const dry = { charge: 0, reserve: 0, capacity: 25 };
  assert.equal(shieldStroke({ xp: { engineering: XP_TABLE[40] - 1 } }, dry), 2);
  assert.equal(shieldStroke(master, dry), 4);
  assert.equal(shieldStroke(master, { ...dry, lens: true }), 4);
  assert.equal(shieldStroke(master, { ...dry, charge: 1 }), 2);
  assert.equal(shieldStroke(master, { ...dry, reserve: 1 }), 1);
  assert.equal(shieldStroke(master, { charge: 0 }), 2);
  assert.equal(shieldStroke(master, { ...dry, capacity: 3 }), 3);
  const focused = { charge: 27, capacity: 29, lens: true, reserve: 2 };
  const veteran = { xp: { engineering: XP_TABLE[35] } };
  assert.equal(shieldStroke({ xp: { engineering: XP_TABLE[35] - 1 } }, focused), 1);
  assert.equal(shieldStroke(veteran, focused), 2);
  assert.equal(shieldStroke(veteran, { ...focused, lens: false }), 1);
  assert.equal(shieldStroke(veteran, { ...focused, charge: 28 }), 1);
  assert.equal(shieldStroke(veteran, { ...low, capacity: 29, lens: true }), 2);
  for (const journeys of [0, 6, 12, 18, 24]) assert.deepEqual(nightwings(journeys), nightwings(0));
  for (const [journeys, wave, first] of [
    [30, 3, 2500],
    [36, 2, 2310],
    [42, 3, 2500],
    [48, 1, 2120],
    [54, 3, 2500],
    [60, 2, 2310],
    [66, 1, 2120],
  ]) {
    const flight = nightwings(journeys);
    assert.equal(rushWave(flight, 0), wave);
    assert.equal(rushWave(flight, first + 60), 0);
    assert.equal(flight.length, 180);
    for (const m of flight) {
      assert.equal(m.start + m.span, m.contact);
      if (m.wave === wave - 1) assert(m.contact >= first && m.contact < first + 60);
    }
  }
  const advance = (api, town, to) => {
    while (town.tick < to) api.stepVoyage(town);
  };
  const winding = native.valley(names, true);
  winding.voyage = true;
  assert(
    native.programs.edit(
      winding.crew.find((m) => m.name === "pixel_pete"),
      "rule site copper if stock<28",
    ),
  );
  for (const tick of [14489, 26223, 37974, 49964]) {
    advance(native, winding, tick);
    assert(native.orderWheel(winding));
  }
  advance(native, winding, 61881 + 1929);
  const fourth = native.packWorld(winding);
  for (const api of [native, bundled]) {
    const run = api.unpackWorld(fourth, names);
    const prior = { ...run.stores };
    assert.equal(run.flywheel, 4);
    assert.match(api.cityHelp(run), /Flywheel V.*12.*Copper.*Quartz.*Hemp/);
    assert(api.orderWheel(run));
    assert(api.orderWheel(run));
    assert.deepEqual(run.stores, prior);
    assert(!run.expedition.siege.ordered);
    assert(api.orderWheel(run));
    const pending = api.packWorld(run);
    for (const [name, cost] of Object.entries({ Copper: 28, Quartz: 10, Hemp: 32 })) {
      const short = api.unpackWorld(pending, names);
      short.stores[name] = cost - 1;
      const stock = { ...short.stores };
      assert.throws(() => api.unpackWorld(api.packWorld(short), names), /Incompatible expedition/);
      api.stepVoyage(short);
      assert.deepEqual(short.stores, stock);
      assert.equal(short.flywheel, 4);
    }
    const fitted = api.unpackWorld(pending, names);
    api.stepVoyage(fitted);
    assert.equal(fitted.flywheel, 5);
    assert.deepEqual(fitted.stores, {
      ...prior,
      Copper: prior.Copper - 28,
      Quartz: prior.Quartz - 10,
      Hemp: prior.Hemp - 32,
    });
    assert.match(api.cityHelp(fitted), /Flywheel V fitted/);
    const frame = api.packWorld(fitted, true);
    assert.equal(api.packWorld(api.unpackWorld(frame, names, [], true), true), frame);
    for (const t of [fitted, api.unpackWorld(fourth, names)]) {
      advance(api, t, 97301);
      if (t.flywheel === 5) assert(!api.orderWheel(t));
      advance(api, t, 99435);
      const fifth = t.flywheel === 5;
      assert.equal(t.expedition.siege.charge, fifth ? 19 : 16);
      const copy = api.unpackWorld(api.packWorld(t), names);
      for (const city of [t, copy]) advance(api, city, 99920);
      assert.equal(api.packWorld(t), api.packWorld(copy));
      assert.equal(t.expedition.siege.spoiled, fifth ? 2 : 5);
    }
  }
  const town = native.valley(names, true);
  town.voyage = true;
  advance(native, town, 14488);
  assert(native.orderWheel(town));
  advance(native, town, 61881);
  const save = native.packWorld(town);
  // Visit fifteen with only the first flywheel. Give both crews the lens
  // and its capacity. Suppress only the new stroke bonus in the control.
  advance(native, town, 168465);
  const field = town.expedition;
  assert(native.fieldCommand(field, "LuckyLuka_", "gather Amber", town));
  assert(native.fieldCommand(field, "OatmilkOtis", "gather Silver", town));
  advance(native, town, 168464 + 1900);
  assert(rules.ward.lensAvailable(field));
  field.siege.lens = true;
  const ordered = native.packWorld(town);
  const control = native.createRuntime({
    ...rules,
    progression: {
      ...rules.progression,
      shieldStroke: (worker, siege) => shieldStroke(worker, { ...siege, lens: false }),
    },
  });
  for (const api of [native, bundled, control]) {
    const run = api.unpackWorld(ordered, names);
    advance(api, run, 168464 + 2140);
    const copy = api.unpackWorld(api.packWorld(run), names);
    for (const city of [run, copy]) advance(api, city, 168464 + 2620);
    assert.equal(api.packWorld(copy), api.packWorld(run));
    const siege = run.expedition.siege;
    assert.equal(siege.spent, 3);
    assert.equal(siege.turned, api === control ? 178 : 180);
    assert.equal(siege.spoiled, api === control ? 3 : 0);
  }
  // Cap only the restart, retaining the normal two-charge surge.
  const noRestart = native.createRuntime({
    ...rules,
    progression: { ...rules.progression, shieldStroke: (m, s) => Math.min(2, shieldStroke(m, s)) },
  });
  const late = native.unpackWorld(save, names);
  advance(native, late, 275792);
  const salt = native.packWorld(late);
  for (const api of [native, bundled])
    for (const trained of [false, true]) {
      const run = api.unpackWorld(salt, names);
      if (!trained) run.crew[7].xp.hauling = XP_TABLE[40] - 1;
      const carrier = run.expedition.crew[7];
      assert.equal(carrier.site.name, "Salt");
      assert.equal(carrier.bundle, 6);
      assert(api.fieldCommand(run.expedition, carrier.name, "gather Iron", run));
      advance(api, run, 275900);
      const copy = api.unpackWorld(api.packWorld(run), names);
      for (const city of [run, copy]) {
        const m = city.expedition.crew[7];
        assert.equal(m.nextSite.name, "Iron");
        assert.equal(m.bundle, 6);
        const arrival = !trained ? 276050 : 276012;
        advance(api, city, arrival - 1);
        assert.equal(m.saved, 0);
        api.stepVoyage(city);
        assert.equal(m.saved, 6);
        assert.equal(m.site.name, "Iron");
        advance(api, city, 278131);
        assert.deepEqual({ ...m.deliveries }, { Salt: 6, Iron: !trained ? 10 : 15 });
      }
      assert.equal(api.packWorld(run), api.packWorld(copy));
    }
  advance(native, late, 277444);
  const beforeRestart = native.packWorld(late);
  for (const api of [native, bundled, noRestart]) {
    const run = api.unpackWorld(beforeRestart, names);
    const active = api !== noRestart;
    assert.equal(run.expedition.siege.charge, 0);
    api.stepVoyage(run);
    assert.equal(run.expedition.siege.charge, active ? 4 : 2);
    advance(api, run, 277674);
    assert.equal(run.expedition.siege.charge, 0);
    const copy = api.unpackWorld(api.packWorld(run), names);
    for (const city of [run, copy]) {
      api.stepVoyage(city);
      assert.equal(city.expedition.siege.charge, active ? 1 : 0);
      advance(api, city, 278131);
      assert.equal(city.expedition.siege.spoiled, active ? 6 : 11);
    }
    assert.equal(api.packWorld(run), api.packWorld(copy));
  }
  const ordinary = native.createRuntime({
    ...rules,
    progression: { ...rules.progression, shieldStroke: () => 1 },
  });
  for (const api of [native, bundled, ordinary]) {
    const run = api.unpackWorld(save, names);
    assert.equal(rushWave(run.expedition.siege.flight, 0), 3);
    advance(api, run, 61881 + 2548);
    const resume = api.unpackWorld(api.packWorld(run), names);
    for (const city of [run, resume]) advance(api, city, 61881 + 2620);
    assert.equal(api.packWorld(resume), api.packWorld(run));
    assert.equal(run.expedition.siege.spoiled, api === ordinary ? 9 : 7);
    const old = api.unpackWorld(save, names);
    old.expedition.siege.flight = nightwings(0);
    const kept = api.unpackWorld(api.packWorld(old), names);
    assert.equal(rushWave(kept.expedition.siege.flight, 0), 0);
    advance(api, kept, 61881 + 2620);
    assert.equal(kept.expedition.siege.spoiled, 0);
  }
  const clock = require("./clock.cjs").localClock(names, save, null, undefined, true);
  assert(clock.chat("LuckyLuka_", "!gather Amber"));
  assert(clock.chat("OatmilkOtis", "!gather Silver"));
  for (let i = 0; i < 1929; i++) clock.step();
  const without = native.unpackWorld(clock.snapshot(), names);
  assert(clock.lens());
  clock.step();
  assert(!clock.lens());
  for (let i = 1930; i < 2620; i++) clock.step();
  advance(native, without, 61881 + 2620);
  assert.equal(without.expedition.siege.spoiled, 2);
  const paid = native.unpackWorld(clock.snapshot(), names).expedition.siege;
  assert.equal(paid.spoiled, 0);
  assert.equal(paid.spent, 3);

  // Buy all three tiers and send two gatherers for a lens on visit nine.
  const crew = require("./clock.cjs").localClock(names, null, null, undefined, true);
  for (const tick of [14489, 26223, 37974, 97301]) {
    while (crew.currentTick() < tick) crew.step();
    if (tick < 97301) assert(crew.flywheel());
  }
  assert(crew.chat(names[0], "!gather Amber"));
  assert(crew.chat(names[1], "!gather Silver"));
  while (crew.currentTick() < 97300 + 1929) crew.step();
  const unprotected = crew.snapshot();
  for (const api of [native, bundled]) {
    const city = api.unpackWorld(unprotected, names);
    const before = { ...city.stores };
    assert(api.orderWheel(city));
    assert(api.orderWheel(city));
    assert.equal(city.expedition.siege.ordered, false);
    assert.deepEqual(city.stores, before);
    assert(api.orderWheel(city));
    const pending = api.unpackWorld(api.packWorld(city), names);
    api.stepVoyage(pending);
    assert.equal(pending.flywheel, 4);
    assert.deepEqual(pending.stores, {
      ...before,
      Silver: before.Silver - 24,
      Amber: before.Amber - 12,
      "Bog oak": before["Bog oak"] - 32,
    });
    advance(api, pending, 97300 + 2180);
    const copy = api.unpackWorld(api.packWorld(pending), names);
    for (const run of [pending, copy]) advance(api, run, 97300 + 2620);
    assert.equal(api.packWorld(pending), api.packWorld(copy));
    assert.equal(pending.expedition.siege.spoiled, 5);
  }
  assert(crew.lens());
  for (const api of [native, bundled]) {
    for (const lens of [false, true]) {
      const city = api.unpackWorld(lens ? crew.snapshot() : unprotected, names);
      assert.equal(city.flywheel, 3);
      assert.equal(rushWave(city.expedition.siege.flight, 1929), 1);
      advance(api, city, 97300 + 2140);
      const resumed = api.unpackWorld(api.packWorld(city), names);
      for (const state of [city, resumed]) advance(api, state, 97300 + 2620);
      assert.equal(api.packWorld(city), api.packWorld(resumed));
      const { siege, banked } = city.expedition;
      assert.equal(siege.spent, lens ? 3 : 0);
      assert.equal(siege.spoiled, lens ? 2 : 6);
      assert.equal(banked - siege.spent - siege.spoiled, lens ? 256 : 255);
    }
    const legacy = api.unpackWorld(unprotected, names);
    legacy.expedition.siege.flight = nightwings(36);
    const restored = api.unpackWorld(api.packWorld(legacy), names);
    assert.equal(rushWave(restored.expedition.siege.flight, 1929), 2);
  }
}

{
  const { nightwings, rushWarning } = require("./rules.ts").ward;
  for (const visit of [0, 30, 36, 42, 48, 54, 60, 66]) {
    for (const count of [15, 20, 21, 32, 48, 64, 100]) {
      const flight = nightwings(visit, count);
      if (count <= 20 || ![48, 66].includes(visit)) {
        assert.deepEqual(flight, nightwings(visit));
        continue;
      }
      const west = flight.filter((m) => m.wave === 1 && m.contact < 2180);
      assert.equal(west.length, Math.min(count, 56, 3 * (count - 20)));
      assert(
        west.every((m) => m.contact >= 2135 && m.contact < 2165 && m.start + m.span === m.contact),
      );
      assert.deepEqual(
        flight.map((m) => m.size),
        nightwings(visit).map((m) => m.size),
      );
      assert.equal(rushWarning(flight, 1750), "Wave 1 · both banks");
      assert.equal(rushWarning(flight, 2180), "");
    }
  }
  assert.equal(rushWarning(nightwings(48), 1750), "Wave 1 rush");
  const names = Array.from({ length: 64 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
  const town = native.valley(names, true);
  town.voyage = true;
  let loaded, beforePickup, start;
  for (let visits = 0; visits < 9; ) {
    // Keep the old single-file departures for this saved cargo race.
    // Parallel departures put Demo41 past the pickup before tick 823.
    if (town.expedition?.tick === 0) for (const m of town.expedition.crew) m.delay = m.index * 5;
    native.stepVoyage(town);
    if (visits === 8 && town.expedition?.tick === 822) beforePickup = native.packWorld(town);
    if (visits === 8 && town.expedition?.tick === 2050) loaded = native.packWorld(town);
    if (town.expedition?.tick !== 1) continue;
    visits++;
    if (visits === 8) start = town.tick - 1;
    if (visits >= 2 && visits <= 4) assert(native.orderWheel(town));
  }
  const advance = (api, t, tick) => {
    while (t.expedition.tick < tick) api.stepVoyage(t);
  };
  // A loaded runner can still reach a winch before the final strike.
  const { XP_TABLE } = require("../packages/sim/src/skills.ts");
  assert(loaded);
  for (const api of [native, bundled]) {
    const planned = api.unpackWorld(beforePickup, names);
    const carrier = planned.crew[40];
    assert(api.programs.edit(carrier, "rule cargo recall if ticks<=700"));
    api.stepVoyage(planned);
    assert.equal(api.programs.inspect(carrier, "cargo").last.applied, "default");
    assert(!planned.expedition.crew[40].recall);
    const reloaded = api.unpackWorld(api.packWorld(planned), names);
    advance(api, reloaded, 2010);
    const runner = reloaded.expedition.crew[40];
    assert(runner.recall);
    assert.deepEqual(api.programs.inspect(reloaded.crew[40], "cargo").last, {
      rule: 1,
      action: "recall",
      at: start + 2010,
      applied: "recall",
    });
    assert(!api.packWorld(reloaded, true).includes("ticks<=700"));
    const persisted = api.unpackWorld(api.packWorld(reloaded), names);
    const original = api.unpackWorld(loaded, names);
    for (const city of [original, reloaded, persisted]) advance(api, city, 2537);
    assert.equal(api.packWorld(reloaded), api.packWorld(persisted));
    assert.equal(runner.saved, 30);
    assert.equal(runner.state, "home");
    assert.equal(original.expedition.crew[40].saved, 15);
    assert.equal(original.expedition.crew[40].bundle, 15);
    for (const qualified of [false, true]) {
      const run = api.unpackWorld(loaded, names);
      const scout = run.expedition.crew[40],
        owner = run.crew[40];
      assert.equal(scout.bundle, 15);
      const saved = scout.saved,
        xp = owner.xp.engineering;
      owner.xp.hauling = XP_TABLE[30] - Number(!qualified);
      assert(api.fieldCommand(run.expedition, scout.name, "recall", run));
      advance(api, run, 2200);
      const resume = api.unpackWorld(api.packWorld(run), names);
      const reroute = api.unpackWorld(api.packWorld(run), names);
      const destination = reroute.expedition.sites.find((site) => site.stock);
      assert(
        api.fieldCommand(
          reroute.expedition,
          scout.name,
          "gather " + destination.name.toLowerCase(),
          reroute,
        ),
      );
      const runner = reroute.expedition.crew[40],
        prior = runner.run;
      api.stepVoyage(reroute);
      assert.equal(runner.run, prior - api.basinPace * 0.85);
      while (scout.bundle && run.expedition.tick < 2650) api.stepVoyage(run);
      assert.equal(run.expedition.tick, qualified ? 2543 : 2630);
      assert.equal(scout.saved, saved + 15);
      for (const t of [run, resume]) advance(api, t, 2650);
      assert.equal(api.packWorld(run), api.packWorld(resume));
      assert.equal(owner.xp.engineering > xp, qualified);
    }
  }
  advance(native, town, 1750);
  const save = native.packWorld(town);
  for (const api of [native, bundled]) {
    for (const recall of [false, true]) {
      const run = api.unpackWorld(save, names);
      if (recall) assert(api.fieldCommand(run.expedition, "Demo41", "recall", run));
      advance(api, run, 2145);
      const resumed = api.unpackWorld(api.packWorld(run), names);
      for (const t of [run, resumed]) {
        advance(api, t, 2650);
        api.stepVoyage(t);
      }
      assert.equal(api.packWorld(run), api.packWorld(resumed));
      // The final 15 Opal arrive after the last moth. Recalling this
      // carrier stops one breach but gives up the delivery.
      assert.equal(run.lastBasin.spoiled, recall ? 1 : 2);
      assert.equal(run.lastBasin.stock, recall ? 791 : 805);
    }
  }
}
