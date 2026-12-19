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
  assert(active >= 50000 && elapsed === 100 * (t.tick - 1));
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

for (const count of [15, 100]) {
  const crew = Array.from({ length: count }, (_, i) => "Ranger" + i);
  const clock = localClock(crew, null, null, undefined, true, undefined, undefined, true);
  clock.prepareHeroes(true);
  clock.step();
  const hero = crew[0];
  assert(clock.chat(hero, "!hero sun"));
  assert(clock.chat(hero, "!risk titan"));
  clock.step();
  assert(clock.chat(hero, "!risk edge"));
  assert.match(clock.inventory(hero, "!risk").hint, /staked until bank/);
  assert(clock.chat(hero, "!home"));
  clock.step();
  assert.doesNotMatch(clock.inventory(hero, "!risk").hint, /staked until bank/);
  assert(!clock.chat(hero, "!press"));
  let t = r.unpackWorld(clock.snapshot(), crew);
  for (const camp of [1, 2]) {
    const pack = t.hunt.foes.filter((e) => e.camp === camp);
    for (const a of pack)
      for (const b of pack)
        if (a !== b)
          assert(Math.hypot(a.ax - b.ax, a.ay - b.ay) > 20, "patrols stacked at the bank");
  }
  const states = new Set();
  let simultaneous = false,
    dodge = false,
    pickup = false,
    encounter = false;
  let copy;
  let charge = false,
    burst = false;
  for (let i = 0; i < 1700; i++) {
    states.add(t.phase);
    const f = t.hunt;
    assert.equal(r.stepMillis(t), 100);
    if (f.party.some((h) => h.home) && t.crew.some((m) => m.action === "Fighting"))
      simultaneous = true;
    if (f.party.some((h) => h.evade >= t.tick && (h.px !== h.x || h.py !== h.y))) dodge = true;
    if (f.drops.some((d) => d.taken)) pickup = true;
    if (!charge && f.party.some((h) => h.rest && h.primed)) {
      const restored = r.unpackWorld(r.packWorld(t), crew);
      assert(restored.hunt.party.some((h) => h.rest && h.primed));
      charge = true;
    }
    const impact = f.fx.find((c) => c.forged && c.at === t.tick);
    if (impact) {
      assert.equal(f.party[impact.owner].primed, false);
      burst = true;
    }
    if (!copy && f.drops.some((d) => !d.taken) && f.fx.length) {
      copy = r.unpackWorld(r.packWorld(t), crew);
      const checkpoint = JSON.parse(r.packWorld(t));
      checkpoint.town.hunt.fx[0].target = -1;
      assert.throws(() => r.unpackWorld(JSON.stringify(checkpoint), crew), /Invalid hunt/);
      const frame = r.unpackWorld(r.packWorld(t, true), crew, [], true);
      assert(frame.hunt.drops.every((d) => d.roll === undefined));
    }
    if (t.phase === "travel") {
      assert(f.slain > 0);
      encounter = true;
      assert(t.travel < 200);
    }
    if (copy) r.stepVoyage(copy);
    r.stepVoyage(t);
  }
  assert(simultaneous && dodge && pickup && encounter && copy && charge && burst);
  assert.deepEqual([...states], ["landing", "travel"]);
  assert.equal(t.journeys, 1);
  assert.equal(t.open, 1497);
  assert.equal(r.packWorld(t) === r.packWorld(copy), true);
}

{
  const t = r.valley(names, true, false, true);
  t.voyage = t.enterHunt = true;
  r.stepTown(t);
  for (const m of t.crew) if (m.index % 3 === 0) m.school = "sun";
  let counterattack = false;
  const phases = new Set(),
    bridges = new Set();
  let restored;
  const attacks = new Set();
  let bounty = false;
  const charges = new Set();
  while (t.journeys < 6 && t.tick < 10300) {
    r.stepVoyage(t);
    if (restored) r.stepVoyage(restored);
    if (t.phase === "landing" && t.open < 300) {
      const [x, y] = [
        [822, 609],
        [810, 726],
        [1270, 568],
        [1590, 537],
        [1160, 877],
        [885, 565],
      ][t.journeys];
      if (t.hunt.foes.some((e) => !e.boss && e.swing === t.tick && e.tx === x && e.ty === y))
        charges.add(t.journeys);
    }
    for (const a of [...t.hunt.party, ...t.hunt.foes, ...t.hunt.drops]) {
      const { x, y } = a;
      if (t.journeys === 0 && x < 638) assert(y <= 748, "in the orchard canopy");
      if (t.journeys === 0 && x > 966 && x < 1390) assert(y >= 563 && y <= 647, "off the lock");
      if (t.journeys === 1) assert(x <= 1135 || x >= 1256 || y <= 657 || y >= 753, "in the firs");
      if (t.journeys === 2)
        assert(x <= 747 || x >= 1002 || y <= 658 || y >= 919, "inside the ore hoist");
      if (t.journeys === 3)
        assert(x <= 302 || x >= 648 || y <= 402 || y >= 519, "on the ice shelf");
      if (t.journeys === 4) assert(x >= 1370 || y >= 876, "on the cypress terrace");
      if (t.journeys === 5 && x > 975 && x < 1170)
        assert(Math.min(Math.abs(y - 482), Math.abs(y - 594)) <= 19, "off the span");
    }
    if (t.open <= 300 && t.phase === "landing")
      for (const d of t.hunt.drops)
        if (d.at === t.tick) {
          assert(d.elite);
          bounty = true;
        }
    if (!counterattack && t.hunt.foes.some((e) => !e.boss && e.phase > 1 && e.windup)) {
      const wave = r.unpackWorld(r.packWorld(t), names);
      const escort = wave.hunt.foes.find((e) => !e.boss && e.phase > 1 && e.windup);
      assert(escort.elite && escort.camp === 3);
      counterattack = true;
    }
    if (!t.hunt.basin) {
      const boss = t.hunt.foes.find((e) => e.boss);
      if (boss.windup && !attacks.has(t.journeys)) {
        attacks.add(t.journeys);
        assert.equal(boss.blast, [7, 10, 4, 13, 16][t.journeys]);
        const probe = r.unpackWorld(r.packWorld(t), names);
        const enemy = probe.hunt.foes.find((e) => e.boss);
        enemy.rootUntil = probe.tick + 8;
        r.stepVoyage(probe);
        assert.equal(enemy.windup, boss.windup - 1);
      }
      continue;
    }
    assert.equal(t.journeys, 5);
    for (const h of t.hunt.party) {
      if (h.x <= 980 || h.x >= 1165) continue;
      const span = h.y < 538 ? 482 : 594;
      assert(Math.abs(h.y - span) <= 20);
      bridges.add(span);
    }
    const boss = t.hunt.foes.find((e) => e.boss);
    if (!boss.windup) continue;
    phases.add(boss.blast);
    if (!restored && boss.blast === 2) {
      restored = r.unpackWorld(r.packWorld(t), names);
      const frame = r.unpackWorld(r.packWorld(t, true), names, [], true);
      assert.equal(frame.hunt.foes.find((e) => e.boss).blast, 2);
      // Isolate the ring on impact. The eye and the far bank are safe.
      const locked = { blast: 2, tx: 0, ty: 0 };
      for (const [depth, hit] of [
        [40, false],
        [41, true],
        [107, true],
        [108, false],
      ])
        assert.equal(r.inStrike({ x: 0, y: depth }, locked), hit);
      for (const distance of [0, 140, 265]) {
        const probe = r.unpackWorld(r.packWorld(t), names);
        const dragon = probe.hunt.foes.find((e) => e.boss);
        for (const e of probe.hunt.foes) e.rootUntil = probe.tick + 8;
        Object.assign(dragon, { windup: 1, rootUntil: 0, tx: 1400, ty: 720 });
        for (const h of probe.hunt.party) h.next = probe.tick + 10;
        const hero = probe.crew[0];
        hero.life = 40;
        Object.assign(probe.hunt.party[0], {
          x: 1400 + distance,
          y: 720,
          hit: probe.tick,
          home: true,
          rest: 0,
        });
        r.stepVoyage(probe);
        assert.equal(dragon.swing, probe.tick);
        assert.equal(hero.life < 40, distance === 140);
      }
    }
  }
  assert.equal(t.journeys, 6);
  assert(!t.hunt.basin);
  assert.equal(bridges.size, 2);
  assert.equal(attacks.size, 5);
  assert.deepEqual([...charges], [0, 1, 2, 3, 4, 5]);
  assert(counterattack);
  assert(bounty);
  assert.deepEqual([...phases], [1, 2, 3]);
  assert.equal(r.packWorld(t) === r.packWorld(restored), true);
}

{
  const t = r.valley(["Ember"], true, false, true);
  t.voyage = t.enterHunt = true;
  r.stepTown(t);
  r.stepVoyage(t);
  const hero = t.crew[0];
  hero.zone = "edge";
  hero.school = "storm";
  const h = t.hunt.party[0];
  const camp = t.hunt.foes.filter((e) => e.camp === (hero.identity >>> 0) % 2);
  const [target, near, far] = camp;
  Object.assign(h, {
    x: 510,
    y: 750,
    prey: t.hunt.foes.indexOf(target),
    next: 0,
    primed: true,
    home: false,
  });
  for (const [i, e] of camp.entries())
    Object.assign(e, { x: 610 + i * 80, y: 750, health: 100, max: 100 });
  const ordinary = r.unpackWorld(r.packWorld(t), ["Ember"]);
  ordinary.hunt.party[0].primed = false;
  r.stepVoyage(t);
  r.stepVoyage(ordinary);
  for (const e of [target, near, far]) {
    const other = ordinary.hunt.foes[t.hunt.foes.indexOf(e)];
    assert.equal(other.health - e.health, e === far ? 0 : 6);
  }
  assert.equal(h.primed, false);
  assert(t.hunt.fx.some((hit) => hit.forged));
}

{
  const t = r.valley(names, true, false, true);
  t.voyage = t.enterHunt = true;
  r.stepTown(t);
  for (const m of t.crew) m.zone = "titan";
  while (t.tick < 4900 && !(t.journeys === 2 && t.hunt.foes.some((e) => e.blast === 4 && e.windup)))
    r.stepVoyage(t);
  const boss = t.hunt.foes.find((e) => e.boss);
  assert.equal(boss.blast, 4);
  assert(t.hunt.party.some((h) => h.prey >= 0));
  for (const h of t.hunt.party) if (h.prey >= 0) assert.equal(t.hunt.foes[h.prey], boss);
  const copy = r.unpackWorld(r.packWorld(t), names);
  // A northward sidestep would pin these hunters against the hull.
  for (const guarding of [true, false]) {
    const trial = r.unpackWorld(r.packWorld(t), names);
    const hunter = trial.crew[0],
      h = trial.hunt.party[0];
    const machine = trial.hunt.foes.find((e) => e.boss);
    Object.assign(machine, { tx: 1384, ty: 559, windup: 14 });
    Object.assign(hunter, { life: 55, guarding });
    Object.assign(h, { x: 1340, y: 542, home: false, rest: 0 });
    trial.hunt.drops = [];
    for (const e of trial.hunt.foes) if (!e.boss) e.rootUntil = trial.tick + 20;
    for (let i = 0; i < 14; i++) r.stepVoyage(trial);
    if (guarding) {
      assert(h.y > 625);
      assert(hunter.life > 0);
    } else assert.equal(hunter.life, 0);
  }
  for (const blast of [4, 5, 6]) {
    const dodging = r.unpackWorld(r.packWorld(t), names);
    for (const e of dodging.hunt.foes) e.windup = 0;
    const engine = dodging.hunt.foes.find((e) => e.boss);
    Object.assign(engine, { windup: 16, rootUntil: 0, blast, tx: 1330, ty: 810 });
    const h = dodging.hunt.party[0];
    Object.assign(h, { x: 1330, y: 810, home: false, rest: 0 });
    Object.assign(dodging.crew[0], { guarding: true, life: 55 });
    dodging.hunt.drops = [{ owner: 0, x: 1580, y: 950, at: dodging.tick - 10 }];
    r.stepVoyage(dodging);
    assert.equal(dodging.crew[0].action, "Dodging");
    assert.equal(Math.abs(blast === 5 ? h.x - 1330 : h.y - 810), 15);
    for (const [dx, dy, hit] of [
      [182, 0, blast !== 5],
      [0, 182, blast === 5],
      [0, 93, blast !== 4],
      [295, 0, false],
    ]) {
      const probe = r.unpackWorld(r.packWorld(t), names);
      const machine = probe.hunt.foes.find((e) => e.boss);
      for (const e of probe.hunt.foes) e.rootUntil = probe.tick + 8;
      Object.assign(machine, { windup: 1, rootUntil: 0, tx: 1180, ty: 640, blast });
      for (const h of probe.hunt.party) h.next = probe.tick + 10;
      const hero = probe.crew[0];
      hero.life = 40;
      Object.assign(probe.hunt.party[0], {
        x: 1180 + dx,
        y: 640 + dy,
        hit: probe.tick - 6,
        home: true,
        rest: 0,
      });
      r.stepVoyage(probe);
      assert.equal(machine.swing, probe.tick);
      assert.equal(hero.life < 40, hit, JSON.stringify({ dx, dy, blast }));
      if (hit) {
        const knocked = probe.hunt.party[0];
        assert(knocked.next >= probe.tick + 4);
        assert(Math.hypot(knocked.x - 1180, knocked.y - 640) > Math.hypot(dx, dy));
      }
    }
  }
  for (let i = 0; i < 48; i++) {
    r.stepVoyage(t);
    r.stepVoyage(copy);
  }
  assert.equal(r.packWorld(t) === r.packWorld(copy), true);
}

{
  const t = r.valley(names, true, false, true);
  t.voyage = t.enterHunt = true;
  r.stepTown(t);
  for (const m of t.crew) {
    m.guarding = false;
    m.zone = "titan";
  }
  r.stepVoyage(t);
  while (t.tick < 800 && t.crew.some((m) => m.life)) r.stepVoyage(t);
  assert(t.crew.every((m) => !m.life));
  const deaths = t.crew.map((m) => m.deaths);
  const restored = r.unpackWorld(r.packWorld(t), names);
  for (let tick = 1; tick <= 240; tick++) {
    r.stepVoyage(t);
    r.stepVoyage(restored);
    assert.equal(r.stepMillis(t), 100);
    if (tick < 40) assert.equal(t.open, 40 - tick);
    else if (tick < 240) assert.equal(t.travel, tick - 40);
  }
  assert.equal(t.journeys, 1);
  assert.equal(t.open, 1500);
  assert(t.crew.every((m) => m.life));
  assert.deepEqual(
    t.crew.map((m) => m.deaths),
    deaths,
  );
  assert.equal(r.packWorld(t) === r.packWorld(restored), true);
}

{
  const crowd = Array.from({ length: 100 }, (_, i) => "Ranger" + String(i).padStart(3, "0"));
  const t = r.valley(crowd, true, false, true);
  t.voyage = t.enterHunt = true;
  r.stepTown(t);
  for (const m of t.crew) if (m.index % 3 === 0) m.school = "sun";
  r.stepVoyage(t);
  // Count hunters hidden among four neighbours on the far bank.
  let samples = 0,
    buried = 0;
  for (let step = 0; step < 800; step++) {
    r.stepVoyage(t);
    if (step % 10) continue;
    const bank = t.hunt.party.filter((h, i) => h.x >= 1390 && t.crew[i].life);
    for (const h of bank) {
      samples++;
      if (bank.filter((p) => p !== h && Math.hypot(p.x - h.x, p.y - h.y) < 24).length >= 4)
        buried++;
    }
  }
  assert(samples > 500 && buried * 6 < samples);
}
