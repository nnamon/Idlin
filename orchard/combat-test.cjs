const assert = require("node:assert/strict");
const fs = require("node:fs");
const runtime = require("./runtime.cjs");
const bundle = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();
const names = Array.from({ length: 64 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
for (const rules of [require("./rules.ts"), bundle]) {
  const r = runtime.createRuntime(rules);
  {
    const { dropPose, lifetime } = rules.combat;
    const award = { serial: 12, at: 50, rare: true };
    assert.equal(dropPose({ at: 50, damage: 3 }, 51, 0), undefined);
    assert.equal(dropPose(award, 49, 0), undefined);
    assert.equal(dropPose(award, 50 + lifetime, 0), undefined);
    assert.equal(dropPose(award, 58, 0).rise, 0);
    assert(dropPose(award, 60, 0).rise > 0);
    assert(dropPose(award, 54, 0).rise > dropPose({ ...award, rare: false }, 54, 0).rise);
    assert.deepEqual(
      dropPose(award, 54.5, 2),
      dropPose(JSON.parse(JSON.stringify(award)), 54.5, 2),
    );
    const points = Array.from({ length: 30 }, (_, i) => dropPose(award, 69, i));
    assert(points.every((p) => p.alpha === 0.2 && p.rise === 0 && Math.abs(p.x) <= 82));
    assert.equal(new Set(points.map((p) => p.x)).size, 30);
  }
  {
    const roster = Array.from({ length: 100 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
    const town = r.valley(roster, true);
    town.voyage = true;
    for (const member of town.crew) member.basinStyle = "Bow";
    const swords = r.valley(roster, true);
    swords.voyage = true;
    for (const m of swords.crew) m.basinStyle = "Bow";
    for (const member of swords.crew)
      assert(r.programs.edit(member, "rule style sword if brood==1"));
    for (const member of swords.crew)
      assert(r.programs.edit(member, "rule style briar if ward==1"));
    for (const member of swords.crew)
      assert(r.programs.edit(member, "rule style musket if drones==1"));
    const melee = r.valley(roster, true);
    melee.voyage = true;
    const oak = (city) => city.expedition.sites.find((s) => s.id === "bog-oak");
    for (const m of swords.crew) assert(r.programs.edit(m, "rule style musket if carts==1"));
    while (!melee.expedition) {
      assert(melee.tick < 5000);
      r.stepVoyage(melee);
    }
    assert.equal(oak(melee).flankers.length, 2);
    let beforeBlast;
    while (!oak(melee).flankers.some((cart) => cart.cast)) {
      assert(melee.expedition.tick < 400);
      beforeBlast = melee.expedition.crew.map((m) => m.wounds);
      r.stepVoyage(melee);
    }
    const blast = melee.expedition.tick;
    const wounded = melee.expedition.crew.filter(
      (m) => m.site === oak(melee) && m.state === "hurt" && m.beat === 0,
    );
    assert.equal(wounded.length, 1);
    assert.equal(wounded[0].wounds, beforeBlast[wounded[0].index] + 1);
    const resumed = r.unpackWorld(r.packWorld(melee), roster);
    for (let i = 0; i < 40; i++) {
      r.stepVoyage(melee);
      r.stepVoyage(resumed);
    }
    assert.equal(r.packWorld(melee), r.packWorld(resumed));
    assert(oak(melee).flankers.every((cart) => cart.cast >= blast && cart.cast === cart.fall));
    const copper = (city) => city.expedition.sites.find((s) => s.id === "copper");
    const silver = (city) => city.expedition.sites.find((site) => site.id === "silver");
    const amber = (city) => city.expedition.sites.find((site) => site.id === "amber");
    for (const city of [town, swords]) {
      while (!city.expedition) {
        assert(city.tick < 5000);
        r.stepVoyage(city);
      }
      assert.equal(amber(city).spirits.length, 2);
    }
    assert(
      swords.expedition.crew
        .filter((m) => m.site === amber(swords))
        .every((m) => m.style === "Sword"),
    );
    const prior = r.unpackWorld(r.packWorld(town), roster);
    delete copper(prior).flankers;
    assert.equal(copper(r.unpackWorld(r.packWorld(prior), roster)).flankers, undefined);
    delete silver(prior).spirits;
    assert.equal(silver(r.unpackWorld(r.packWorld(prior), roster)).spirits, undefined);
    delete amber(prior).spirits;
    assert.equal(amber(r.unpackWorld(r.packWorld(prior), roster)).spirits, undefined);
    const field = town.expedition;
    while (!field.shots.some((s) => s.site === amber(town) && s.spirit === 0)) {
      assert(field.tick < 350);
      r.stepVoyage(town);
    }
    const saved = r.packWorld(town),
      restart = r.unpackWorld(saved, roster);
    for (const corrupt of [
      (f) => (f.shots.find((s) => s.spirit === 0).spirit = 2),
      (f) => f.sites.find((s) => s.id === "amber").spirits.pop(),
      (f) => (f.sites.find((s) => s.id === "amber").spirits[0].health = 7),
    ]) {
      const bad = JSON.parse(saved);
      corrupt(bad.town.expedition);
      assert.throws(() => r.unpackWorld(JSON.stringify(bad), roster));
    }
    const hp = amber(town).hp;
    const hit = field.shots.find((s) => s.site === amber(town) && s.spirit === 0);
    while (field.tick < hit.arrival) r.stepVoyage(town);
    const first = amber(town).spirits[0];
    assert.equal(first.cast, field.tick);
    assert.equal(field.crew[first.aim].name, hit.shooter);
    assert.equal(field.crew[first.aim].wounds, 1);
    assert.equal(amber(town).hp, hp);
    const burning = r.unpackWorld(r.packWorld(town), roster);
    const moth = silver(town).spirits[0];
    while (!moth.windup) {
      assert(field.tick < 300);
      r.stepVoyage(town);
    }
    const lock = moth.aim;
    const warned = r.unpackWorld(r.packWorld(town), roster);
    while (!moth.cast) {
      assert(field.tick < 310);
      r.stepVoyage(town);
    }
    assert.equal(moth.castAim, lock);
    assert.equal(field.crew[lock].wounds, 1);
    r.stepVoyage(town);
    assert.notEqual(moth.aim, lock);
    assert.equal(moth.castAim, lock);
    const flash = r.unpackWorld(r.packWorld(town), roster);
    assert.equal(silver(flash).spirits[0].castAim, lock);
    const invalid = JSON.parse(r.packWorld(town));
    invalid.town.expedition.sites.find((s) => s.id === "silver").spirits[0].castAim = 100;
    assert.throws(() => r.unpackWorld(JSON.stringify(invalid), roster));
    assert(
      swords.expedition.crew
        .filter((m) => m.site === oak(swords))
        .every((m) => m.style === "Musket"),
    );
    const mine = copper(town);
    while (!field.shots.some((s) => s.site === mine && s.spirit === 0)) {
      assert(field.tick < 340);
      r.stepVoyage(town);
    }
    const shotSave = r.packWorld(town);
    const flying = r.unpackWorld(shotSave, roster);
    // Exercise the viewer's target lookup on a real resumed drone shot.
    // Stop at the flight painter so this also runs without a canvas.
    const aim = Function(
      "town",
      "smoothUnit",
      fs.readFileSync("orchard/art/engines.js", "utf8") +
        "\n" +
        fs.readFileSync("orchard/art/sortie.js", "utf8") +
        "\ndrawFlight=(report,shot,clock,end,facing,hit)=>report(end,hit);return drawBasinShot;",
    )(flying.expedition, (x) => Math.max(0, Math.min(1, x)));
    const bolt = flying.expedition.shots.find((s) => s.site === copper(flying) && s.spirit === 0);
    let contact;
    aim(
      (point, hit) => {
        assert(hit);
        contact = point;
      },
      bolt,
      field.tick,
    );
    const [edge, ground] = mine.road.points.at(-1);
    assert.deepEqual(contact, [edge + 0.55 * 19, ground + 0.55 * 18]);
    for (const change of [
      (s) => s.flankers.pop(),
      (s) => (s.flankers[0].max = 10),
      (s) => (s.spirits = s.flankers),
    ]) {
      const bad = JSON.parse(shotSave);
      change(bad.town.expedition.sites.find((s) => s.id === "copper"));
      assert.throws(() => r.unpackWorld(JSON.stringify(bad), roster));
    }
    const drone = mine.flankers[0];
    const target = field.crew[drone.aim],
      before = target.wounds;
    while (!drone.cast) {
      assert(field.tick < 350);
      r.stepVoyage(town);
    }
    assert.equal(target.wounds, before + 1);
    assert.equal(drone.castAim, target.index);
    const shocked = r.unpackWorld(r.packWorld(town), roster);
    for (const city of [town, restart, burning, swords, warned, flash, flying, shocked])
      while (city.expedition.tick < 400) r.stepVoyage(city);
    assert.equal(r.packWorld(flying), r.packWorld(town));
    assert.equal(r.packWorld(shocked), r.packWorld(town));
    assert(
      swords.expedition.crew
        .filter((m) => m.site === copper(swords))
        .every((m) => m.style === "Musket"),
    );
    assert(oak(swords).flankers.every((cart) => !cart.health && cart.cast === undefined));
    assert(copper(swords).flankers.every((s) => !s.health && s.cast === undefined));
    assert.equal(r.packWorld(warned), r.packWorld(town));
    assert.equal(r.packWorld(flash), r.packWorld(town));
    assert(
      swords.expedition.crew
        .filter((m) => m.site === silver(swords))
        .every((m) => m.style === "Briar"),
    );
    assert(silver(swords).spirits.every((s) => !s.health && s.cast === undefined));
    assert(silver(town).spirits.every((s) => !s.health && s.cast !== undefined));
    assert.equal(r.packWorld(restart), r.packWorld(town));
    assert.equal(r.packWorld(burning), r.packWorld(town));
    assert(amber(swords).spirits.every((s) => !s.health && s.cast === undefined));
    assert(amber(town).spirits.every((s) => !s.health && s.cast !== undefined));
  }
  const t = r.valley(names, true);
  t.voyage = true;
  const advance = (town, tick) => {
    while (town.tick < tick) r.stepVoyage(town);
  };
  {
    const roster = Array.from({ length: 100 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
    const city = r.valley(roster, true);
    city.voyage = true;
    assert.equal(rules.frost.leaderGrade(city.packs[2]), "magic");
    advance(city, 5433);
    const den = city.packs[2];
    assert.equal(rules.frost.leaderGrade(den), "rare");
    assert.equal(city.tick + 1, den.entry + rules.frost.shockDelay);
    const saved = r.packWorld(city);
    const restart = () => r.unpackWorld(saved, roster);
    const replay = restart();
    const protectedRun = restart();
    protectedRun.crew[3].loot = [
      {
        state: "worn",
        item: { base: "charm", rarity: "magic", lines: [{ line: "fire_res", value: 20, tier: 1 }] },
      },
    ];
    protectedRun.crew[17].basinStyle = "Bow";
    const clean = restart();
    // Bring the one late pair inside the ten-tick bonus window.
    const cats = clean.packs[2].flankers;
    cats[2].fall = cats[3].fall - 9;
    assert(rules.frost.shattered(clean.packs[2]));
    const snared = restart();
    snared.packs[2].snare = 0;
    snared.packs[2].rootUntil = den.entry + 31;
    for (const run of [city, clean, snared, protectedRun]) r.stepVoyage(run);
    assert.equal(city.crew.filter((m) => m.knock === city.tick).length, 12);
    assert.equal(city.crew[3].stagger, 14);
    assert.equal(protectedRun.crew[3].stagger, 12);
    assert.notEqual(protectedRun.crew[17].knock, city.tick);
    for (const run of [clean, snared]) assert(!run.crew.some((m) => m.knock === city.tick));
    const hit = r.unpackWorld(r.packWorld(city), roster);
    for (const run of [city, replay, hit]) advance(run, 5455);
    assert(den.spent);
    assert.equal(r.packWorld(replay), r.packWorld(city));
    assert.equal(r.packWorld(hit), r.packWorld(city));
    advance(clean, 5436);
    assert(clean.packs[2].spent);
    assert(clean.packs[2].contacts.some((c) => c.serial && c.rare));
  }
  {
    const roster = require("./crew.cjs").readCrew().names;
    const city = r.valley(roster, true);
    city.voyage = true;
    const pair = city.packs[2];
    assert.equal(rules.frost.hazard(pair), "haste");
    assert.equal(pair.health + pair.flankers.reduce((n, b) => n + b.health, 0), 18);
    const ranged = r.valley(roster, true);
    ranged.voyage = true;
    const [archer, gunner] = ranged.crew.filter((m) => m.role === 7);
    assert(r.issueOrder(ranged, archer.name, "bow"));
    assert(r.issueOrder(ranged, gunner.name, "musket"));
    advance(city, 775);
    const copy = r.unpackWorld(r.packWorld(city), roster);
    advance(city, 780);
    assert.equal(pair.flankers[0].cast, city.tick);
    assert.equal(city.crew[pair.flankers[0].aim].knock, city.tick);
    for (const run of [city, copy, ranged]) advance(run, 996);
    assert.equal(r.packWorld(copy), r.packWorld(city));
    assert(!rules.frost.shattered(pair));
    const fast = ranged.packs[2];
    assert(fast.flankers.every((b) => b.cast === undefined));
    assert(rules.frost.shattered(fast));
    assert(fast.spent && fast.fall < pair.fall);
  }
  {
    const flight = (n) => r.newPacks(4, 4, 0, n)[2];
    for (const [n, count, hp] of [
      [6, 2, 6],
      [7, 4, 18],
      [13, 4, 18],
      [14, 6, 24],
    ]) {
      const pack = flight(n);
      assert.equal(pack.spirits.length, count);
      assert(pack.spirits.every((m) => m.health === hp));
      rules.frost.validate(pack, 0, 100, "keeper");
    }
    const invalid = flight(14);
    invalid.spirits.pop();
    assert.throws(() => rules.frost.validate(invalid, 0, 100, "keeper"), /Invalid frost pack/);
    const mixed = flight(7);
    mixed.spirits[0].max = 24;
    assert.throws(() => rules.frost.validate(mixed, 0, 100, "keeper"), /Invalid frost spirit/);
    assert.throws(() => rules.frost.validate(flight(7), 0, 100, "drake"), /Invalid frost pack/);
    // With a full crew, the original pair fell before either warning finished.
    const roster = Array.from({ length: 100 }, (_, i) => "Demo" + (i + 1));
    const trip = r.valley(roster, true);
    trip.voyage = true;
    while (trip.tick < 14000 && !(trip.journeys === 3 && trip.phase === "travel"))
      r.stepVoyage(trip);
    const saved = r.packWorld(trip);
    const fight = (style) => {
      const town = r.unpackWorld(saved, roster);
      for (const m of town.crew) assert(r.programs.edit(m, "rule style " + style + " if ward==1"));
      while (town.tick < 15000 && !(town.journeys === 4 && town.phase === "landing"))
        r.stepVoyage(town);
      const start = town.tick,
        pack = town.packs[2];
      assert.equal(pack.spirits.length, 6);
      assert.equal(pack.health, 22);
      let bolts = 0,
        copy;
      while (town.tick < start + 420) {
        r.stepVoyage(town);
        if (copy) r.stepVoyage(copy);
        for (const moth of pack.spirits) if (moth.cast === town.tick) bolts++;
        if (town.tick === start + 279) {
          assert(pack.spirits.some((s) => s.windup > 0));
          copy = r.unpackWorld(r.packWorld(town), roster);
        }
      }
      assert(pack.spent);
      assert.equal(r.packWorld(copy), r.packWorld(town));
      return bolts;
    };
    const bow = fight("bow"),
      briar = fight("briar");
    assert(briar > 0 && briar < bow);
  }
  {
    // Five citizens reach the ridge before anyone takes the lynx trail.
    const roster = ["Demo1", "Demo2", "Demo3", "Demo4", "Demo5"];
    const ridge = r.valley(roster, true);
    ridge.voyage = true;
    while (ridge.tick < 7000 && (ridge.journeys !== 1 || ridge.phase !== "landing"))
      r.stepVoyage(ridge);
    assert.equal(ridge.ridgeBerth, "den");
    for (const [berth, target] of [
      ["den", [216, 772]],
      [true, [1734, 465]],
    ]) {
      ridge.ridgeBerth = berth;
      const hunt = r.unpackWorld(r.packWorld(ridge), roster);
      advance(hunt, ridge.tick + 550);
      assert.deepEqual(hunt.crew.find((m) => m.role === 7).road.points.at(-1), target);
      const resumed = r.unpackWorld(r.packWorld(hunt), roster);
      advance(hunt, ridge.tick + 700);
      advance(resumed, ridge.tick + 700);
      assert.equal(r.packWorld(resumed), r.packWorld(hunt));
    }
  }
  {
    const roster = require("./crew.cjs").readCrew().names;
    const small = roster.slice(0, 5);
    const trip = r.valley(small, true);
    trip.voyage = true;
    while (trip.tick < 7000 && !(trip.journeys === 1 && trip.ferry?.slide > 0)) r.stepVoyage(trip);
    const rider = trip.ferry.riders[0];
    assert.equal(rider.role, 7);
    assert.deepEqual(rider.rescue.path.points.at(-1), [600, 620]);
    assert.equal(trip.ferry.lost, 1);
    const resumedTrip = r.unpackWorld(r.packWorld(trip), small);
    advance(trip, 6611);
    advance(resumedTrip, 6611);
    assert.equal(trip.phase, "travel");
    assert.equal(r.packWorld(trip), r.packWorld(resumedTrip));
  }
  {
    const roster = require("./crew.cjs").readCrew().names;
    const garden = r.valley(roster, true);
    garden.voyage = true;
    advance(garden, 9900);
    const ranged = r.unpackWorld(r.packWorld(garden), roster);
    for (const m of ranged.crew) assert(r.programs.edit(m, "rule style bow if rare==1"));
    advance(ranged, 10744);
    assert.equal(ranged.tick, ranged.packs[2].entry + rules.frost.shockDelay);
    assert(rules.frost.shockwave(ranged.packs[2]));
    const archers = ranged.crew.filter((m) => m.role === 7 && m.fighting);
    assert.equal(archers.length, 2);
    assert(archers.every((m) => m.basinStyle === "Bow" && m.knock !== ranged.tick));
    advance(garden, 10690);
    const pack = garden.packs[2];
    assert.equal(pack.guard, "keeper");
    assert.equal(rules.frost.hazard(pack), "ward");
    assert.deepEqual(
      pack.spirits.map((s) => s.windup),
      [13, 24],
    );
    const saved = r.packWorld(garden);
    const resumed = r.unpackWorld(saved, roster);
    const [first, second] = pack.spirits;
    advance(garden, 10703);
    assert.equal(first.cast, garden.tick);
    assert.equal(garden.crew[first.aim].knock, first.cast);
    advance(garden, 10714);
    assert.equal(garden.crew.filter((m) => m.role === 7 && m.fighting).length, 2);
    assert.equal(first.aim, second.aim);
    assert.equal(garden.crew[first.aim].knock, garden.tick);
    assert.equal(second.cast, garden.tick);
    assert.equal(rules.frost.leaderGrade(pack), "rare");
    advance(garden, 10750);
    assert.equal(pack.entry + rules.frost.shockDelay, garden.tick + 1);
    const windup = r.unpackWorld(r.packWorld(garden), roster);
    const partial = r.unpackWorld(r.packWorld(garden), roster);
    delete partial.packs[2].spirits[1].cast;
    assert(!rules.frost.shattered(partial.packs[2]));
    assert(!rules.frost.shockwave(partial.packs[2]));
    r.stepVoyage(partial);
    assert(!partial.crew.some((m) => m.knock === partial.tick));
    r.stepVoyage(garden);
    const struck = garden.crew.filter((m) => m.role === 7 && m.knock === garden.tick);
    assert.equal(struck.length, 2);
    assert(struck.every((m) => m.stun === 9));
    const impact = r.unpackWorld(r.packWorld(garden), roster);
    advance(garden, 10779);
    for (const run of [windup, impact, resumed]) {
      advance(run, 10779);
      assert.equal(r.packWorld(garden), r.packWorld(run));
    }

    assert(pack.spent);
    assert.equal(rules.frost.shattered(pack), false);
    const bad = JSON.parse(saved);
    bad.town.packs[2].spirits[0].max = 8;
    assert.throws(() => r.unpackWorld(JSON.stringify(bad), roster), /Invalid frost spirit/);
    const old = r.unpackWorld(saved, roster);
    const keeper = old.packs[2];
    keeper.health += 12;
    delete keeper.spirits;
    assert.equal(rules.frost.leaderGrade(keeper), undefined);
    assert.equal(r.unpackWorld(r.packWorld(old), roster).packs[2].spirits, undefined);
  }
  {
    const roster = ["Demo1", "Demo2", "Demo3"];
    const city = r.valley(roster, true);
    city.voyage = true;
    // The lone garden hunter silences both moths. The second roll turns
    // the same elder drop rare only if neither moth fired.
    advance(city, 13612);
    assert(rules.frost.shattered(city.packs[2]));
    for (const cast of [false, true]) {
      const fork = r.unpackWorld(r.packWorld(city), roster);
      const keeper = fork.packs[2];
      if (cast) keeper.spirits[0].cast = keeper.spirits[0].fall - 1;
      fork.nextRoll = 1;
      r.stepVoyage(fork);
      assert(keeper.spent);
      assert.equal(keeper.contacts.at(-1).rare, !cast);
    }
    advance(city, 61000);
    const ranged = r.unpackWorld(r.packWorld(city), roster);
    for (const m of ranged.crew) assert(r.programs.edit(m, "rule style bow if carts==1"));
    advance(city, 62198);
    const pack = city.packs[0];
    assert.equal(pack.engine, "sower");
    const first = pack.flankers[0].cast;
    assert.equal(first, 62166);
    const threshold = (age, tier = 2) => rules.frost.retreatThreshold(pack, 1, first + age, tier);
    assert.equal(threshold(12, 1), 0);
    assert.equal(threshold(18), 16);
    assert.equal(threshold(19), 18);
    assert.equal(threshold(40), 18);
    assert.equal(threshold(41), 0);
    const mixed = [16, 15, 0].map((damage, index) => ({
      damage,
      index,
      fighting: true,
      direction: 1,
    }));
    const driven = rules.frost.powderBurst(
      structuredClone(pack),
      1,
      mixed,
      first + 12,
      2,
      (m) => m.damage,
    );
    assert.deepEqual(driven, [mixed[0]]);
    assert.equal(mixed[1].stun, 15);
    assert.equal(mixed[2].knock, undefined);
    const resumed = r.unpackWorld(r.packWorld(city), roster);
    r.stepVoyage(city);
    assert.equal(city.crew[0].direction, -1);
    assert.equal(city.crew[0].fighting, false);
    assert.match(city.crew[0].action, /Driven back/);
    const retreat = r.unpackWorld(r.packWorld(city), roster);
    for (const t of [city, resumed, retreat, ranged]) advance(t, 62265);
    for (const t of [resumed, retreat]) assert.equal(r.packWorld(t), r.packWorld(city));
    assert.deepEqual(city.crew[0].scrap, []);
    assert.equal(ranged.crew[0].basinStyle, "Bow");
    assert(ranged.packs[0].flankers.every((f) => f.cast === undefined));
    assert.deepEqual(ranged.crew[0].scrap, ["Seed wheel"]);
    assert(ranged.crew[0].xp.hunting > city.crew[0].xp.hunting);
    // The sword hunter can try again, but loses the window for the second part.
    for (const t of [city, ranged]) advance(t, 62646);
    assert.deepEqual(city.crew[0].scrap, ["Seed wheel"]);
    assert.deepEqual(ranged.crew[0].scrap, ["Metering gear"]);
    assert(!city.packs[0].spent && ranged.packs[0].spent);
  }
  {
    const roster = require("./crew.cjs").readCrew().names;
    const town = r.valley(roster, true);
    town.voyage = true;
    advance(town, 6600);
    const savedDrake = r.packWorld(town);
    const oldDrake = JSON.parse(savedDrake);
    const guard = oldDrake.town.ahead[2];
    assert.equal(rules.frost.hazard(guard), "brood");
    delete guard.spirits;
    guard.health += 12;
    const alone = r.unpackWorld(JSON.stringify(oldDrake), roster);
    advance(alone, 7372);
    assert.equal(alone.packs[2].spirits, undefined);
    const ranged = r.unpackWorld(savedDrake, roster);
    for (const m of ranged.crew) assert(r.programs.edit(m, "rule style musket if brood==1"));
    advance(ranged, 7371);
    const protectedRun = r.unpackWorld(r.packWorld(ranged), roster);
    protectedRun.crew[7].loot = [
      {
        state: "worn",
        item: { base: "charm", rarity: "magic", lines: [{ line: "fire_res", value: 20, tier: 1 }] },
      },
    ];
    advance(protectedRun, 7372);
    advance(ranged, 7372);
    const young = ranged.packs[2].spirits[1];
    assert.equal(young.aim, 7);
    assert.equal(young.cast, young.fall);
    assert.equal(ranged.crew[7].stun, 22);
    assert(protectedRun.crew[7].stun < 22);
    assert.doesNotMatch(r.packWorld(ranged, true), /brood==/);
    const fire = r.packWorld(ranged);
    const badFire = JSON.parse(fire);
    badFire.town.packs[2].spirits[1].aim = -1;
    assert.throws(() => r.unpackWorld(JSON.stringify(badFire), roster), /Invalid frost/);
    const restored = r.unpackWorld(fire, roster);
    for (const run of [ranged, restored]) advance(run, 7450);
    assert.equal(r.packWorld(ranged) === r.packWorld(restored), true);
    assert(!rules.frost.shattered(ranged.packs[2]));
    advance(town, 7465);
    assert(rules.frost.shattered(town.packs[2]));
    advance(town, 8300);
    const saved = r.packWorld(town);
    const old = JSON.parse(saved);
    const pack = old.town.ahead[0];
    assert.equal(rules.frost.hazard(pack), "thorns");
    assert(!rules.frost.haste(pack));
    delete pack.thorns;
    delete pack.flankers;
    pack.health += 12;
    const legacy = r.unpackWorld(JSON.stringify(old), roster);
    advance(legacy, 8900);
    assert.equal(legacy.packs[0].flankers, undefined);
    const armed = r.unpackWorld(saved, roster);
    for (const m of armed.crew) assert(r.programs.edit(m, "rule style musket if thorns==1"));
    advance(town, 8899);
    const coat = r.unpackWorld(r.packWorld(town), roster);
    coat.crew[4].loot = [
      {
        state: "worn",
        item: { base: "charm", rarity: "magic", lines: [{ line: "cold_res", value: 20, tier: 1 }] },
      },
    ];
    advance(coat, 8900);
    advance(town, 8900);
    assert.equal(town.crew[4].stun, 10);
    assert.equal(coat.crew[4].stun, 8);
    assert.equal(town.crew[4].chilled, town.tick);
    const mid = r.packWorld(town);
    const bad = JSON.parse(mid);
    bad.town.packs[0].flankers[0].hit--;
    assert.throws(() => r.unpackWorld(JSON.stringify(bad), roster), /Invalid frost/);
    const resumed = r.unpackWorld(mid, roster);
    for (const run of [town, resumed]) advance(run, 9211);
    assert.equal(r.packWorld(town), r.packWorld(resumed));
    const herd = town.packs[0];
    assert.equal(herd.flankers[0].fall, herd.flankers[0].cast);
    assert(!rules.frost.shattered(herd));
    advance(armed, 9095);
    assert(rules.frost.shattered(armed.packs[0]));
    assert.equal(armed.crew[4].basinStyle, "Musket");
    assert.doesNotMatch(r.packWorld(armed, true), /thorns==/);
    const hit = r.unpackWorld(r.packWorld(armed), roster);
    hit.packs[0].flankers[0].cast = hit.packs[0].flankers[0].hit;
    // Use a roll where only the bonus draw wins.
    for (const run of [armed, hit]) {
      run.nextRoll = 3;
      advance(run, 9096);
      assert(run.packs[0].spent);
      assert.equal(run.packs[0].contacts.find((c) => c.serial).rare, run === armed);
      assert.equal(run.nextRoll, 4);
    }
    assert(armed.packs[0].fall < herd.fall);
  }
  {
    const roster = require("./crew.cjs").readCrew().names;
    const melee = r.valley(roster, true);
    melee.voyage = true;
    advance(melee, 5200);
    const saved = r.packWorld(melee);
    const ridge = melee.ahead[0];
    assert.equal(ridge.health + ridge.flankers.reduce((n, h) => n + h.health, 0), 16);
    const old = JSON.parse(saved);
    const prior = old.town.ahead[0];
    delete prior.nova;
    delete prior.flankers;
    prior.health = 16;
    const legacy = r.unpackWorld(JSON.stringify(old), roster);
    advance(legacy, 5833);
    assert.equal(legacy.packs[0].flankers, undefined);
    const bad = JSON.parse(saved);
    bad.town.ahead[2].nova = true;
    assert.throws(() => r.unpackWorld(JSON.stringify(bad), roster), /Invalid Frost Nova/);
    advance(melee, 5832);
    const resume = r.unpackWorld(r.packWorld(melee), roster);
    const coat = r.unpackWorld(r.packWorld(melee), roster);
    coat.crew[8].loot = [
      {
        state: "worn",
        item: { base: "charm", rarity: "magic", lines: [{ line: "cold_res", value: 20, tier: 1 }] },
      },
    ];
    advance(coat, 5833);
    advance(melee, 5833);
    assert.equal(melee.crew[8].stun, 15);
    assert.equal(coat.crew[8].stun, 13);
    advance(melee, 5854);
    assert.deepEqual(
      melee.packs[0].flankers.map((h) => h.cast),
      [5833, 5854],
    );
    for (const i of [5, 8]) assert.equal(melee.crew[i].chilled, 5854);
    advance(melee, 5890);
    advance(resume, 5890);
    assert.equal(r.packWorld(melee), r.packWorld(resume));
    assert(!rules.frost.shattered(melee.packs[0]));
    for (const style of ["musket", "briar"]) {
      const armed = r.unpackWorld(saved, roster);
      for (const i of [5, 8])
        assert(r.programs.edit(armed.crew[i], "rule style " + style + " if destination==1"));
      advance(armed, 5832);
      const pack = armed.packs[0];
      if (style === "musket") {
        assert(rules.frost.shattered(pack));
        assert.match(armed.notice[1], /extra rare roll/);
        advance(armed, 5903);
        // Roll seven separates an interrupted pair from one that got a burst off.
        for (const member of armed.crew.slice(0, 2)) rules.loot.drop(armed, member);
        assert.equal(armed.nextRoll, 7);
        const late = r.unpackWorld(r.packWorld(armed), roster);
        Object.assign(late.packs[0].flankers[0], { cast: 5801, aim: -1, windup: 0 });
        advance(late, 5904);
        advance(armed, 5904);
        const rare = (t) => t.packs[0].contacts.filter((c) => c.rare).length;
        assert.equal(rare(armed), 2);
        assert.equal(rare(late), 1);
        assert.equal(armed.nextRoll, late.nextRoll);
      } else {
        assert.equal(pack.flankers[0].cast, 5832);
        assert.equal(armed.crew[8].stun, 0);
        advance(armed, 5839);
        assert.equal(pack.flankers[0].windup, 0);
        assert.equal(r.packWorld(r.unpackWorld(r.packWorld(armed), roster)), r.packWorld(armed));
      }
    }
  }
  {
    const roster = require("./crew.cjs").readCrew().names;
    const melee = r.valley(roster, true);
    melee.voyage = true;
    advance(melee, 9800);
    const ranged = r.unpackWorld(r.packWorld(melee), roster);
    const mixed = r.unpackWorld(r.packWorld(melee), roster);
    assert(r.programs.edit(mixed.crew[8], "rule style musket if destination==1"));
    advance(mixed, 10695);
    assert.equal(mixed.crew[8].stun, 0);
    assert.equal(mixed.crew[12].stun, 18);
    assert(!rules.frost.shattered(mixed.packs[0]));
    for (const i of [8, 12])
      assert(r.programs.edit(ranged.crew[i], "rule style musket if destination==1"));
    advance(melee, 10675);
    assert.equal(melee.packs[0].flankers[0].cast, 10675);
    const invalid = JSON.parse(r.packWorld(melee));
    invalid.town.packs[0].flankers[0].cast--;
    assert.throws(() => r.unpackWorld(JSON.stringify(invalid), roster), /Invalid/);
    const resumed = r.unpackWorld(r.packWorld(melee), roster);
    advance(melee, 10701);
    assert.deepEqual(
      [8, 12].map((i) => melee.crew[i].stun),
      [18, 18],
    );
    assert(!rules.frost.shattered(melee.packs[0]));
    advance(ranged, 10674);
    assert(rules.frost.shattered(ranged.packs[0]));
    assert.deepEqual(
      [8, 12].map((i) => ranged.crew[i].stun),
      [0, 0],
    );
    advance(ranged, 10774);
    advance(melee, 10774);
    assert(ranged.packs[0].spent && !melee.packs[0].spent);
    advance(melee, 10821);
    advance(resumed, 10821);
    assert(melee.packs[0].spent);
    assert.equal(r.packWorld(melee), r.packWorld(resumed));
  }
  {
    const roster = require("./crew.cjs").readCrew().names;
    const hunt = r.valley(roster, true);
    hunt.voyage = true;
    advance(hunt, 11961);
    const dredger = hunt.packs[0];
    assert.equal(dredger.engine, "dredger");
    assert.equal(rules.frost.hazard(dredger), "drones");
    assert.equal(dredger.health, 27);
    const legacy = JSON.parse(r.packWorld(hunt));
    const shell = legacy.town.packs[0];
    shell.health += 12;
    delete shell.flankers;
    assert(!r.unpackWorld(JSON.stringify(legacy), roster).packs[0].flankers);
    advance(hunt, 12116);
    // Two five-point hits break the first six-point drone. Four pass through.
    assert.equal(dredger.health, 23);
    assert.deepEqual(
      dredger.flankers.map((f) => [f.health, f.windup]),
      [
        [0, 2],
        [6, 8],
      ],
    );
    const state = r.packWorld(hunt);
    const invalid = JSON.parse(state);
    invalid.town.packs[0].flankers[1].aim = roster.length;
    assert.throws(() => r.unpackWorld(JSON.stringify(invalid), roster), /Invalid/);
    const resumed = r.unpackWorld(state, roster);
    const bare = r.unpackWorld(state, roster);
    bare.crew[6].grip = 0;
    for (const t of [hunt, resumed, bare]) advance(t, 12124);
    assert.equal(bare.crew[6].chilled, 12124);
    assert.equal(bare.crew[6].stun, 11);
    assert.equal(resumed.crew[6].stun, 0);
    assert.equal(dredger.flankers[1].cast, 12124);
    for (const t of [hunt, resumed]) advance(t, 12150);
    assert(!rules.frost.shattered(dredger));
    assert.equal(r.packWorld(hunt), r.packWorld(resumed));
  }
  {
    const crowd = Array.from({ length: 100 }, (_, i) => "Demo" + (i + 1));
    assert.deepEqual(
      [9, 10, 22, 23, 30, 31].map((n) => rules.frost.drones(n).length),
      [2, 4, 4, 6, 6, 4],
    );
    const hunt = r.valley(crowd, true);
    hunt.voyage = true;
    assert.deepEqual(
      [17, 18, 22, 23, 30, 31].map((n) => rules.frost.lynxes(n).length),
      [2, 4, 4, 6, 6, 4],
    );
    while (hunt.journeys < 1 || hunt.phase !== "landing") {
      assert(hunt.tick < 6000);
      r.stepVoyage(hunt);
    }
    const den = hunt.packs[2];
    assert.equal(den.flankers.length, 6);
    const legacyDen = r.unpackWorld(r.packWorld(hunt), crowd);
    legacyDen.packs[2].flankers.length = 2;
    assert.equal(r.unpackWorld(r.packWorld(legacyDen), crowd).packs[2].flankers.length, 2);
    const approach = hunt.tick;
    while (!den.flankers[0].cast) {
      assert(hunt.tick < approach + 400);
      r.stepVoyage(hunt);
    }
    const checkpoint = r.packWorld(hunt);
    const restart = r.unpackWorld(checkpoint, crowd);
    for (const corrupt of [(p) => p.flankers.pop(), (p) => (p.flankers[5].max = 6)]) {
      const bad = JSON.parse(checkpoint);
      corrupt(bad.town.packs[2]);
      assert.throws(() => r.unpackWorld(JSON.stringify(bad), crowd));
    }
    const first = den.flankers[0].cast;
    advance(hunt, first + 35);
    assert.equal(den.flankers[5].cast, first + 35);
    advance(restart, first + 35);
    assert.equal(r.packWorld(restart), r.packWorld(hunt));
    const fallen = restart.packs[2];
    for (const [i, cat] of fallen.flankers.entries()) cat.fall = first + 5 * i;
    assert(rules.frost.shattered(fallen));
    fallen.flankers[5].fall += 6;
    assert(!rules.frost.shattered(fallen));
    // Set the drone rule before Calder assigns the new trail parties.
    while (hunt.phase !== "travel") {
      assert(hunt.tick < 6900);
      r.stepVoyage(hunt);
    }
    for (const m of hunt.crew) r.programs.edit(m, "rule style briar if drones==1");
    while (hunt.journeys < 2 || hunt.phase !== "landing") {
      assert(hunt.tick < 7700);
      r.stepVoyage(hunt);
    }
    const arrival = hunt.tick;
    // Save while a projectile is still on its way to the last drone.
    while (hunt.tick < arrival + 397 && !hunt.packs[0].shots?.some((s) => s.spirit === 5 && !s.hit))
      r.stepVoyage(hunt);
    const state = r.packWorld(hunt);
    const resumed = r.unpackWorld(state, crowd);
    const squad = resumed.packs[0];
    assert.equal(squad.flankers.length, 6);
    assert(squad.shots.some((s) => s.spirit === 5 && !s.hit));
    for (const corrupt of [
      (p) => (p.shots[0].spirit = 6),
      (p) => (p.flankers[5].max = 36),
      (p) => p.flankers.pop(),
    ]) {
      const invalid = JSON.parse(state);
      corrupt(invalid.town.packs[0]);
      assert.throws(() => r.unpackWorld(JSON.stringify(invalid), crowd));
    }
    advance(hunt, arrival + 397);
    advance(resumed, arrival + 397);
    assert(squad.spent);
    assert.equal(r.packWorld(hunt), r.packWorld(resumed));
  }
  {
    const roster = require("./crew.cjs").readCrew().names;
    const swords = r.valley(roster, true);
    swords.voyage = true;
    advance(swords, 6850);
    const incoming = r.packWorld(swords);
    const shot = r.unpackWorld(incoming, roster);
    const briar = r.unpackWorld(incoming, roster);
    const legacy = r.unpackWorld(incoming, roster);
    const old = legacy.ahead[0];
    delete old.flankers;
    old.health = 32;
    assert(!r.unpackWorld(r.packWorld(legacy), roster).ahead[0].flankers);
    const invalid = JSON.parse(incoming);
    invalid.town.ahead[0].flankers[0].max = 24;
    assert.throws(() => r.unpackWorld(JSON.stringify(invalid), roster), /Invalid/);
    const bots = shot.ahead[0];
    assert.equal(bots.health + bots.flankers.reduce((n, m) => n + m.health, 0), 32);
    assert(!rules.frost.haste(bots));
    assert(r.programs.edit(shot.crew[6], "rule style musket if destination==1"));
    assert(r.programs.edit(briar.crew[13], "rule style briar if destination==1"));
    advance(briar, 7369);
    const delay = briar.packs[0].flankers[1].windup;
    advance(briar, 7370);
    assert.equal(briar.packs[0].flankers[1].windup, delay - 1 + 5);
    advance(swords, 7386);
    assert.equal(swords.packs[0].flankers[0].cast, 7386);
    assert.equal(swords.crew[13].stun, 11);
    advance(shot, 7364);
    assert.equal(bots.shots[0].spirit, 0);
    const resumed = r.unpackWorld(r.packWorld(shot), roster);
    advance(shot, 7386);
    assert.deepEqual(
      bots.flankers.map((d) => d.fall),
      [7365, 7384],
    );
    assert.equal(shot.crew[13].stun, 0);
    assert(rules.frost.shattered(bots));
    for (const city of [swords, shot, resumed]) advance(city, 7660);
    assert(!rules.frost.shattered(swords.packs[0]));
    assert(bots.spent);
    assert.equal(r.packWorld(shot), r.packWorld(resumed));
  }
  {
    const roster = require("./crew.cjs").readCrew().names;
    const equipped = r.valley(roster, true);
    equipped.voyage = true;
    const den = r.newPacks(1, 1, 0, 5)[2];
    assert.equal(rules.frost.hazard(den), "haste");
    assert.equal(den.health + den.flankers.reduce((sum, cat) => sum + cat.health, 0), 18);
    assert.deepEqual(
      r.newPacks(1, 1, 0, 6)[2].flankers.map((cat) => cat.health),
      [24, 24],
    );
    advance(equipped, 4935);
    const guns = r.unpackWorld(r.packWorld(equipped), roster);
    for (const m of guns.crew) assert(r.programs.edit(m, "rule style musket if haste==1"));
    advance(equipped, 5866);
    const restart = r.unpackWorld(r.packWorld(equipped), roster);
    advance(equipped, 5867);
    const cat = equipped.packs[2].flankers[0];
    assert.equal(cat.cast, 5867);
    assert.equal(equipped.crew[cat.aim].knock, 5867);
    advance(equipped, 5890);
    const protectedRun = r.unpackWorld(r.packWorld(equipped), roster);
    protectedRun.crew[cat.aim].loot = [
      {
        state: "worn",
        item: { base: "charm", rarity: "magic", lines: [{ line: "cold_res", value: 20, tier: 1 }] },
      },
    ];
    advance(protectedRun, 5891);
    advance(equipped, 5891);
    assert.equal(protectedRun.crew[cat.aim].stun, 12);
    assert.equal(equipped.crew[cat.aim].stun, 14);
    for (const city of [equipped, restart, guns]) advance(city, 5913);
    assert.equal(r.packWorld(restart), r.packWorld(equipped));
    assert.equal(equipped.packs[2].fall, 5913);
    assert.equal(guns.packs[2].fall, 5882);
    assert.equal(guns.packs[2].flankers.filter((cat) => cat.cast).length, 1);
    advance(equipped, 12240);
    assert.deepEqual(
      [9, 10, 13, 14, 30, 31].map((n) => r.newPacks(5, 5, 0, n)[2].flankers.length),
      [2, 4, 4, 6, 6, 4],
    );
    const shelf = r.newPacks(5, 5, 0, 14)[2];
    const last = shelf.flankers[5];
    Object.assign(last, { health: 19, aim: 0, windup: 1 });
    const protectedPack = structuredClone(shelf);
    const hunter = { index: 0, stun: 0, knock: 0, stagger: 0 };
    rules.frost.advance(protectedPack, [{ ...hunter, grip: true }], 100, (_, ticks) => ticks);
    assert.equal(protectedPack.flankers[5].health, 19);
    rules.frost.advance(shelf, [hunter], 100, (_, ticks) => ticks);
    assert.equal(last.health, 21);
    assert.equal(last.fed, 100);
    assert.equal(hunter.stun, 11);
    rules.frost.validate(shelf, 100, 14, "shelf");
    assert.throws(() => rules.frost.validate(shelf, 100, 14, "den"));
    for (const group of [shelf, protectedPack]) for (const cat of group.flankers) cat.health = 0;
    assert(!rules.frost.shattered(shelf));
    assert(rules.frost.shattered(protectedPack));
    const bare = r.unpackWorld(r.packWorld(equipped), roster);
    for (const m of bare.crew)
      if (m.role === 7 && m.grip) {
        rules.glass.find(m).state = "stored";
        rules.glass.project(m);
      }
    const pack = bare.packs[2];
    assert(pack.leech && !rules.frost.haste(pack));
    advance(bare, 12256);
    assert.equal(pack.flankers[0].health, 3);
    const pending = r.unpackWorld(r.packWorld(bare), roster);
    advance(bare, 12257);
    advance(equipped, 12257);
    assert.equal(pack.flankers[0].health, 5);
    assert.equal(pack.flankers[0].fed, 12257);
    assert.equal(bare.crew[4].stun, 10);
    assert.equal(equipped.crew[4].stun, 0);
    assert.equal(equipped.packs[2].flankers[0].health, 3);
    const save = r.packWorld(bare),
      bad = JSON.parse(save);
    bad.town.packs[2].flankers[0].fed++;
    assert.throws(() => r.unpackWorld(JSON.stringify(bad), roster), /Invalid/);
    const fed = r.unpackWorld(save, roster);
    advance(equipped, 12298);
    advance(bare, 12298);
    assert.equal(equipped.packs[2].rank, 1);
    assert.equal(pack.rank, 0);
    assert(rules.frost.shattered(equipped.packs[2]));
    for (const town of [pending, fed, bare]) advance(town, 12331);
    assert.equal(pack.rank, 1);
    assert(!rules.frost.shattered(pack));
    assert.equal(r.packWorld(fed), r.packWorld(bare));
    assert.equal(r.packWorld(pending), r.packWorld(bare));
  }
  for (const size of [1, 6, 15]) {
    const roster = names.slice(0, size);
    const town = r.valley(roster, true);
    town.voyage = true;
    const front = town.packs[0];
    assert.equal(front.health, 4);
    assert.deepEqual(
      front.flankers.map((h) => h.health),
      [6, 6],
    );
    assert(rules.frost.haste(front));
    advance(town, size === 1 ? 240 : 740);
    const resume = r.unpackWorld(r.packWorld(town), roster);
    const end = size === 1 ? 350 : 900;
    for (const run of [town, resume]) advance(run, end);
    assert.equal(front.rank, 1);
    assert(front.flankers.every((h) => h.fall <= end));
    assert.equal(r.packWorld(resume), r.packWorld(town));
  }
  {
    const roster = Array.from({ length: 100 }, (_, i) => "Demo" + (i + 1));
    const city = r.valley(roster, true);
    city.voyage = true;
    const pack = city.packs[0];
    const [left, right] = pack.flankers;
    assert.equal(t.packs[0].flankers[0].max, 6);
    advance(city, 266);
    assert.equal(left.cast, city.tick);
    assert.equal(right.windup, 7);
    assert.notEqual(left.aim, right.aim);
    assert.equal(city.crew[left.aim].stun, 14);
    assert.equal(pack.charge, 1);
    assert(left.health < left.max && right.health < right.max);
    const save = r.packWorld(city);
    const bad = JSON.parse(save);
    bad.town.packs[0].flankers[1].health = 25;
    assert.throws(() => r.unpackWorld(JSON.stringify(bad), roster), /Invalid/);
    const restored = r.unpackWorld(save, roster);
    advance(city, 273);
    assert.equal(right.cast, 273);
    assert.equal(city.crew[right.aim].stun, 14);
    advance(city, 304);
    assert(!rules.frost.haste(pack));
    assert(rules.frost.shattered(pack));
    assert.equal(pack.rank, 0);
    const slow = r.unpackWorld(r.packWorld(city), roster);
    slow.packs[0].flankers[1].fall = left.fall - 11;
    assert(!rules.frost.shattered(slow.packs[0]));
    for (const run of [city, restored, slow]) advance(run, 334);
    assert(pack.spent);
    assert.equal(r.packWorld(city), r.packWorld(restored));
    const rares = (run) => run.packs[0].contacts.filter((c) => c.serial && c.rare).length;
    assert(rares(city) > rares(slow));
    assert.equal(city.nextRoll, slow.nextRoll);
  }
  {
    const roster = require("./crew.cjs").readCrew().names;
    const city = r.valley(roster, true);
    city.voyage = true;
    const first = city.packs[0];
    assert.equal(first.flankers.length, 2);
    assert.equal(r.newPacks(0, 0, 1)[0].flankers.length, 2);
    assert.equal(r.newPacks(1, 1, 2)[0].nova, true);
    assert.equal(r.newPacks(0, 0, 23)[0].flankers[0].max, 24);
    const capacity = first.health + rules.frost.sharedHealth(first);
    advance(city, 1296);
    const herd = city.packs[0];
    assert.equal(herd.health + herd.flankers.reduce((n, h) => n + h.health, 0), capacity);
    const armed = r.unpackWorld(r.packWorld(city), roster);
    for (const hunter of armed.crew.filter((m) => m.role === 5)) hunter.basinStyle = "Musket";
    advance(city, 1505);
    assert.equal(herd.flankers[0].cast, city.tick);
    const resumed = r.unpackWorld(r.packWorld(city), roster);
    for (const run of [city, resumed, armed]) advance(run, 1805);
    assert.equal(r.packWorld(resumed), r.packWorld(city));
    assert(herd.spent && armed.packs[0].spent);
    assert.equal(armed.packs[0].flankers[0].cast, undefined);
    assert(armed.packs[0].fall < herd.fall);
    assert.equal(armed.glass, city.glass + 2);
  }
  // Reproduce the cold-start save with twelve heron drops and both
  // simultaneous finishing blows on the later Calder visit.
  t.parts = t.fuel = 0;
  const fall = 799;
  advance(t, fall - 1);
  const full = r.unpackWorld(r.packWorld(t), names);
  const hunter = full.crew[43];
  for (let i = 0; i < 6; i++) assert.notEqual(rules.loot.drop(full, hunter), undefined);
  advance(full, fall);
  assert.equal(hunter.loot.length, 6);
  assert.equal(full.packs[2].contacts.filter((c) => c.serial).length, 11);
  assert.ok(!full.packs[2].contacts.some((c) => c.serial && c.name === hunter.name));
  advance(t, fall);
  const events = t.packs[2].contacts;
  assert(rules.frost.shattered(t.packs[2]));
  const awards = events.filter((c) => c.serial);
  assert.deepEqual(
    awards.map((c) => c.rare),
    [true, true, true, false, false, false, false, false, true, true, true, true],
  );
  for (const c of awards) {
    const item = t.crew.find((m) => m.name === c.name).loot.find((p) => p.id === c.serial).item;
    assert.equal(c.rare, item.rarity === "rare");
  }
  const saved = r.packWorld(t);
  const replay = r.unpackWorld(saved, names);
  assert.equal(r.packWorld(replay, true), r.packWorld(t, true));
  const old = JSON.parse(saved);
  for (const c of old.town.packs[2].contacts) {
    delete c.damage;
    delete c.finish;
  }
  const legacy = r.unpackWorld(JSON.stringify(old), names);
  const earlier = events.find((c) => c.damage);
  assert.equal(rules.combat.followedHit(legacy.packs[2], earlier.name, earlier.at), undefined);
  const hitIndex = events.findIndex((c) => c.damage);
  for (const bad of [
    { damage: 0 },
    { damage: -1 },
    { damage: 1.5 },
    { damage: "2" },
    { finish: false },
    { damage: undefined, finish: true },
  ]) {
    const data = JSON.parse(saved);
    Object.assign(data.town.packs[2].contacts[hitIndex], bad);
    assert.throws(() => r.unpackWorld(JSON.stringify(data), names), /combat/);
  }
  const oversized = Array(names.length * 2 * rules.combat.lifetime + 1).fill(awards[0]);
  for (const [invalid, error] of [
    [{}, /checkpoint list/],
    [[], /Invalid combat history/],
    [[awards[0], awards[0]], /Duplicate combat contact/],
    [oversized, /Invalid combat history/],
  ]) {
    const data = JSON.parse(saved);
    data.town.packs[2].contacts = invalid;
    assert.throws(() => r.unpackWorld(JSON.stringify(data), names), error);
  }
  for (const bad of [
    { name: "ghost" },
    { damage: 1 },
    { finish: true },
    { at: fall + 1 },
    { at: fall - rules.combat.lifetime },
    { crit: false },
    { serial: 0 },
    { rare: null },
  ]) {
    const data = JSON.parse(saved);
    Object.assign(data.town.packs[2].contacts.at(-1), bad);
    assert.throws(() => r.unpackWorld(JSON.stringify(data), names), /combat/);
  }
  advance(t, fall + rules.combat.lifetime);
  advance(replay, fall + rules.combat.lifetime);
  assert.equal(t.packs[2].contacts, undefined);
  assert.equal(r.packWorld(replay), r.packWorld(t));
  // Replay the pre-den checkpoint that gives two simultaneous finishing hits at Calder.
  while (!t.ahead && t.tick < 4000) r.stepVoyage(t);
  require("./legacy-herd.cjs").soloDen(t.ahead);
  while (t.journeys < 2 || t.phase !== "landing") {
    assert(t.tick < 7200);
    r.stepVoyage(t);
  }
  const together = t.tick + 314;
  advance(t, together - 1);
  assert(rules.frost.shattered(t.packs[2]));
  for (const fired of [true, false]) {
    const fork = r.unpackWorld(r.packWorld(t), names);
    const drake = fork.packs[2];
    if (fired) {
      const hatchling = drake.spirits[0];
      hatchling.cast = hatchling.hit;
      hatchling.aim = 1;
    }
    fork.nextRoll = 15;
    advance(fork, together);
    assert.equal(drake.contacts.find((c) => c.serial).rare, !fired);
  }
  advance(t, together);
  assert.deepEqual(
    t.packs[2].contacts.filter((c) => c.at === together).map((c) => c.name),
    [
      "Demo02",
      "Demo36",
      "Demo02",
      "Demo08",
      "Demo17",
      "Demo18",
      "Demo24",
      "Demo36",
      "Demo46",
      "Demo55",
    ],
  );

  const pack = t.packs[2];
  const hitAt = (name, at) => rules.combat.followedHit(pack, name, at);
  assert.equal(hitAt("Demo02", together).damage, 6);
  assert.equal(hitAt("Demo08", together)?.at === together, false);
  assert.equal(hitAt("Demo36", together).damage, 2);
  assert.equal(hitAt("Demo36", together).finish, true);
  assert.equal(hitAt("Demo36", together + 8).at, together);
  assert.equal(hitAt("Demo36", together + 9), undefined);
  assert.equal(hitAt("Demo36", together - 1)?.at === together, false);
  // Take a snapshot while the projectile is still airborne. The crit was
  // rolled on release, and only landing it can make a contact.
  const roster = require("./crew.cjs").readCrew().names;
  const trip = r.valley(roster, true);
  trip.voyage = true;
  const archer = trip.crew.find((m) => m.name === "moss_and_mud");
  assert.ok(r.issueOrder(trip, archer.name, "bow"));
  advance(trip, 2283);
  // Exercise later landings from the same boarding tick.
  for (const [journeys, extra] of [
    [0, 0],
    [12, 2],
    [42, 8],
  ]) {
    const later = r.unpackWorld(r.packWorld(trip), roster);
    later.journeys = journeys;
    r.stepVoyage(later);
    const opal = later.expedition.sites.find((s) => s.id === "opal");
    assert.equal(opal.hp, opal.yieldSize + 3 + extra);
    assert.equal(later.expedition.sites.find((s) => !s.danger).hp, 0);
  }
  rules.loot.drop(trip, archer);
  const bow = archer.loot.at(-1);
  assert.equal(rules.loot.weaponStyle(bow), "Bow");
  bow.state = "worn";
  advance(trip, 2284);
  rules.combat.impact(trip.packs[0], trip.tick, archer.name, false, 1, 1);
  assert.ok(r.fieldCommand(trip.expedition, archer.name, "gather Opal"));
  advance(trip, 2794);
  assert.equal(trip.packs[0].contacts, undefined);
  const shot = trip.expedition.shots.find((s) => s.shooter === archer.name && s.arrival === 513);
  assert.equal(shot.crit, true);
  assert.equal(shot.damage, 5);
  const missed = r.unpackWorld(r.packWorld(trip), roster);
  const late = missed.expedition.shots.find((s) => s.shooter === archer.name && s.arrival === 513);
  late.site.hp = 0;
  advance(missed, 2797);
  assert.equal(rules.combat.followedHit(late.site, archer.name, 513), undefined);
  const before = shot.site.hp;
  const reload = r.unpackWorld(r.packWorld(trip), roster);
  for (const run of [trip, reload]) {
    advance(run, 2796);
    const site = run.expedition.sites.find((s) => s.id === "opal");
    assert.equal(site.hp, before);
    assert.equal(site.contacts, undefined);
    r.stepVoyage(run);
    assert.equal(site.hp, before - 5);
    assert.equal(rules.combat.followedHit(site, archer.name, 513).crit, true);
    assert.deepEqual(site.contacts, [{ at: 513, name: archer.name, crit: true, damage: 5 }]);
  }
  assert.equal(r.packWorld(trip, true), r.packWorld(reload, true));

  const sample = (id, base, lines = [], state = "stored") => ({
    id,
    state,
    item: { base, level: 20, lines, rarity: "magic" },
  });
  const actor = {
    name: "Taylor",
    identity: 3,
    style: "Sword",
    loot: [sample(1, "long_blade", [], "worn")],
  };
  const inspect = (p) => rules.loot.inspection(actor, p, 3, 24);
  const gain = inspect(sample(2, "long_blade", [{ line: "crit", value: 3, tier: 5 }]));
  assert.equal(gain.replaces, 1);
  const [hit, crit] = gain.stats;
  assert.equal(hit.previous, hit.value);
  assert.deepEqual([crit.previous, crit.value, crit.benefit], [5, 8, 1]);
  const wrong = inspect(sample(3, "long_bow", [{ line: "fire", value: 1, tier: 6 }]));
  assert.ok(
    wrong.inactive && wrong.stats.length && wrong.stats.every((row) => row.previous === undefined),
  );
  const mantle = inspect({
    id: 4,
    state: "stored",
    item: { base: "silver_mantle", rarity: "tailored", lines: [] },
  });
  assert.deepEqual(
    mantle.stats.map((row) => [row.value, row.benefit]),
    [
      [-4, 1],
      [7, 1],
    ],
  );
  actor.style = "Musket";
  const faster = inspect(sample(5, "musket")).stats.find((row) => row.label === "Cycle");
  assert.ok(faster.value < faster.previous && faster.benefit === 1);
}

for (const rules of [require("./rules.ts"), bundle]) {
  const r = runtime.createRuntime(rules);
  const roster = require("./crew.cjs").readCrew().names;
  const t = r.valley(roster, true);
  t.voyage = true;
  while (t.tick < 9069) r.stepVoyage(t);
  const pack = t.packs[2],
    [first, second] = pack.spirits;
  assert.equal(first.health, 3);
  assert.equal(second.health, 6);
  assert.equal(pack.health, 10);
  assert.equal(first.aim, 0);
  assert.equal(second.windup - first.windup, 11);
  const save = r.packWorld(t);
  const resumed = r.unpackWorld(save, roster);
  for (let n = 0; n < 90; n++) {
    r.stepVoyage(t);
    r.stepVoyage(resumed);
    assert.equal(r.packWorld(t), r.packWorld(resumed));
  }
  assert(first.fall < second.fall && second.windup === 1);
  assert(pack.entry > second.fall);
  assert.equal(rules.frost.shattered(pack), true);
  // For this hunter, roll five needs the second draw to produce a rare.
  for (const cast of [true, false]) {
    const elder = r.unpackWorld(r.packWorld(t), roster);
    const widow = elder.packs[2];
    if (cast) widow.spirits[0].cast = first.fall - 1;
    elder.nextRoll = 5;
    widow.health = 1;
    const hunter = elder.crew[0];
    Object.assign(hunter, {
      role: 7,
      fighting: true,
      strike: 7,
      stun: 0,
      basinStyle: "Sword",
      loot: [],
    });
    r.hunt(elder, widow, 2);
    assert.equal(widow.spent, true);
    assert.equal(widow.contacts.at(-1).rare, !cast);
    assert.equal(elder.nextRoll, 6);
  }
  for (const patch of [{ health: 20 }, { aim: roster.length }, { windup: -1 }, { fall: 1 }]) {
    const data = JSON.parse(save);
    Object.assign(data.town.packs[2].spirits[0], patch);
    assert.throws(() => r.unpackWorld(JSON.stringify(data), roster), /Invalid frost/);
  }
  const briar = r.unpackWorld(save, roster);
  const pair = briar.packs[2].spirits;
  Object.assign(briar.crew[0], { basinStyle: "Briar", strike: 8 });
  pair[0].health = 6;
  const clocks = pair.map((s) => s.windup);
  for (let i = 0; i < 5; i++) r.stepVoyage(briar);
  assert.equal(pair[0].windup, clocks[0]);
  assert.equal(pair[1].windup, clocks[1] - 5);
  assert.equal(pair[0].hit, briar.tick);
  // Fire a bow, then let a sword finish its intended victim before impact.
  const shotWorld = r.unpackWorld(save, roster),
    archer = shotWorld.crew[0],
    foes = shotWorld.packs[2];
  archer.basinStyle = "Bow";
  archer.strike = 0;
  foes.spirits[0].health = 6;
  foes.spirits[0].windup = 30;
  while (!foes.shots?.length && shotWorld.tick < 9080) {
    r.stepVoyage(shotWorld);
  }
  const bolt = foes.shots[0];
  assert.equal(bolt.spirit, 0);
  const wrong = JSON.parse(r.packWorld(shotWorld));
  wrong.town.packs[2].shots[0].spirit = 2;
  assert.throws(() => r.unpackWorld(JSON.stringify(wrong), roster), /Invalid frost target/);
  foes.spirits[0].health = 0;
  foes.spirits[0].fall = shotWorld.tick;
  const reload = r.unpackWorld(r.packWorld(shotWorld), roster);
  while (reload.tick < bolt.arrival) {
    r.stepVoyage(reload);
  }
  assert.equal(reload.packs[2].shots[0].hit, undefined);
  assert.equal(reload.packs[2].spirits[1].health, 6);
  assert.equal(reload.packs[2].health, 10);
  // The arrow in flight at the first cast still lands through the stagger.
  const bows = r.valley(roster, true);
  bows.voyage = true;
  for (const m of bows.crew) assert(r.programs.edit(m, "else style bow"));
  while (bows.tick < 9073) r.stepVoyage(bows);
  const midFlight = r.unpackWorld(r.packWorld(bows), roster);
  for (const city of [bows, midFlight]) {
    const ward = city.packs[2];
    r.stepVoyage(city);
    assert.equal(ward.spirits[0].cast, 9074);
    assert.equal(ward.spirits[0].fall, 9074);
    assert.equal(ward.shots[0].hit, true);
    assert.equal(city.crew[0].stun, 8);
    while (city.tick < 9092) r.stepVoyage(city);
    assert.equal(ward.spirits[1].cast, 9085);
    assert.equal(ward.spirits[1].fall, 9092);
    assert.equal(rules.frost.shattered(ward), false);
  }
  assert.equal(r.packWorld(bows), r.packWorld(midFlight));
  for (const grip of [false, true]) {
    const target = { index: 0, grip, stun: 0 },
      brood = { spirits: rules.frost.brood(0), rank: 0 };
    for (let i = 0; i <= 23; i++) rules.frost.advance(brood, [target], i, (_, ticks) => ticks);
    assert.equal(target.stun, grip ? 0 : 9);
    assert.equal(brood.spirits[1].windup, 11);
  }
}
