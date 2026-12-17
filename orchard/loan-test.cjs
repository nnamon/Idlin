const assert = require("node:assert/strict");
const fs = require("node:fs");
const native = require("./runtime.cjs");
const { names } = require("./crew.cjs").readCrew();
const { worldHash } = require("./voyage-hash.cjs");
const bundle = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();

function check({ valley, stepTown, stepVoyage, fieldCommand, packGraph, packWorld, unpackWorld }) {
  function legacy(town) {
    const records = JSON.parse(packGraph({ ...town, commission: null, old: town.commission }));
    records[0].commission = records[0].old;
    delete records[0].old;
    return JSON.stringify(records);
  }
  function advance(town, tick) {
    while (town.tick < tick) stepTown(town);
  }
  function reload(town, roster = names) {
    const saved = packWorld(town);
    const hash = worldHash(town);
    const copies = [saved, legacy(town)].map((source) => unpackWorld(source, roster));
    for (const copy of copies) {
      assert.equal(worldHash(copy), hash);
      assert.equal(packWorld(copy), saved);
    }
    return copies;
  }

  for (const bootsFirst of [true, false]) {
    const town = valley(names, true, true);
    while (town.journeys < 4 && town.tick < 8800) stepTown(town);
    const maker = town.crew[10],
      client = town.crew[0];
    maker.lend = true;
    Object.assign(client, { requestFit: true, preference: 1, bootsFirst });
    const runs = [];
    for (const tick of [8856, 8956, 8995, 9016, 9017, 9285]) {
      advance(town, tick);
      assert.deepEqual(JSON.parse(packWorld(town)).town.commission, {
        maker: { name: maker.name, berth: 10 },
        client: { name: client.name, berth: 0 },
        begin: 100,
      });
      assert.equal(maker.stash, tick < 9017 ? 3 : 2);
      assert.equal(client.creditor ?? null, tick < 9017 ? null : maker.name);
      assert.equal(client.grip, tick >= 9017 && bootsFirst);
      assert.equal(client.inlay, Number(tick >= 9017 && !bootsFirst));
      runs.push(...reload(town));
      if (tick === 9016) {
        const saved = packWorld(town);
        for (const patch of [
          { begin: 101 },
          { begin: 100.5 },
          { begin: 410 },
          { maker: null },
          { client: { name: "missing", berth: 0 } },
          { client: { name: client.name, berth: 1 } },
          { paths: [] },
          { client: { name: maker.name, berth: 10 } },
        ]) {
          const data = JSON.parse(saved);
          Object.assign(data.town.commission, patch);
          assert.throws(() => unpackWorld(JSON.stringify(data), names), /commission|bench queue/);
        }
        for (const damage of ["empty", "stop", "point", "length", "begin", "client"]) {
          const copy = unpackWorld(saved, names);
          const job = copy.commission;
          if (damage === "empty") job.paths = [];
          if (damage === "point") job.paths[0].points[1][0]++;
          if (damage === "length") job.paths[1].length++;
          if (damage === "stop") job.paths[1].stops[1]++;
          if (damage === "begin") job.begin++;
          if (damage === "client") job.client = job.maker;
          assert.throws(() => unpackWorld(legacy(copy), names), /commission|bench queue/);
        }
      }
      if (tick === 9016 || tick === 9017) {
        const short = unpackWorld(packWorld(town), names);
        const smith = short.commission.maker;
        const kit = smith.loot.find((p) => p.item.rarity === "glass");
        kit.item.edge--;
        smith.inlay--;
        for (const source of [packWorld(short), legacy(short)])
          assert.throws(() => unpackWorld(source, names), /Invalid commission fittings/);
        for (const change of [
          (t) => (t.travel = tick === 9016 ? 161 : 160),
          (t) => (t.phase = "landing"),
          (t) => (t.commission.maker.garden = true),
          (t) => (t.commission.maker.inlay = 0),
          (t) => (t.commission.client.harness = true),
          (t) => (t.commission.client.stash = 1),
          (t) => (t.commission.maker.stash = -1),
          (t) => (t.commission.client.creditor = "missing"),
          (t) => (t.commission.maker.lend = !t.commission.maker.lend),
        ]) {
          const copy = unpackWorld(packWorld(town), names);
          change(copy);
          for (const source of [packWorld(copy), legacy(copy)])
            assert.throws(
              () => unpackWorld(source, names),
              /commission|debt|Invalid glass projection/,
            );
        }
      }
    }
    const repayment = bootsFirst ? 9799 : 10005;
    advance(town, repayment - 1);
    assert.equal(client.creditor, maker.name);
    assert.equal(town.commission, null);
    runs.push(unpackWorld(packWorld(town), names));
    stepTown(town);
    assert.equal(client.creditor, null);
    assert.equal(maker.client, null);
    assert.equal(maker.stash, 3);
    for (const run of runs) {
      advance(run, repayment);
      assert.equal(packWorld(run), packWorld(town));
    }
  }

  // A cancelled centre fitting leaves the original loan start intact.
  const crowd = names.concat(["A", "B", "C", "D", "E"]);
  const full = valley(crowd, true);
  full.voyage = true;
  while (full.phase !== "boarding" && full.tick < 3000) stepVoyage(full);
  // Seed the inventory before any bookings. The centre client will trade
  // cleats for an inlay without spending any banked glass.
  for (const m of full.crew)
    Object.assign(m, { stash: 0, fur: 0, inlay: 0, grip: false, harness: false, preference: 1 });
  const [maker, client] = full.crew,
    prior = full.crew[10];
  Object.assign(maker, {
    stash: 2,
    inlay: 1,
    grip: true,
    harness: true,
    lend: true,
    bootsFirst: true,
  });
  client.requestFit = true;
  Object.assign(prior, { grip: true, bootsFirst: false });
  const glass = require("./glass.ts");
  glass.migrate(full);
  const makerId = glass.find(maker).id,
    priorId = glass.find(prior).id;
  while (full.phase === "boarding" && full.tick < 3500) stepVoyage(full);
  assert.equal(prior.booking.begin, 97);
  assert.equal(full.commission.begin, 203);
  const field = full.expedition;
  for (const [worker, site] of [
    [maker, "Opal"],
    [prior, "River glass"],
  ]) {
    for (const scout of field.crew)
      if (scout.site.name === site) assert.ok(fieldCommand(field, scout.name, "recall"));
    for (const command of ["bow", "gather " + site, "push"])
      assert.ok(fieldCommand(field, worker.name, command));
  }

  const runs = reload(full, crowd);
  function through(tick) {
    for (const run of [full, ...runs]) {
      while (run.tick < tick) stepVoyage(run);
      if (run !== full) assert.equal(worldHash(run), worldHash(full));
    }
  }
  through(4785);
  assert.deepEqual(full.lastBasin.fallen, [maker.name, prior.name]);
  assert.deepEqual(maker.lastKitLoss, { ["#" + makerId + " Runner’s kit"]: 1 });
  assert.deepEqual(prior.lastKitLoss, { ["#" + priorId + " Runner’s kit"]: 1 });
  assert.equal(prior.booking, null);
  assert.equal(prior.settingTrip, false);
  assert.equal(full.commission.begin, 203);
  assert.equal(full.travel, 0);
  runs.push(...reload(full, crowd));
  for (const source of [packWorld(full), legacy(full)]) {
    const linked = Array.isArray(JSON.parse(source));
    for (const travel of [-1, 0.5, 430]) {
      const records = JSON.parse(source);
      (records.town ?? records[0]).travel = travel;
      assert.throws(
        () => unpackWorld(JSON.stringify(records), crowd),
        !linked && travel === 430 ? /Invalid commission handoff/ : /Invalid bench travel/,
      );
    }
    for (const worker of [maker, client]) {
      const records = JSON.parse(source);
      (records.town ?? records[0]).kiln = {
        recipe: "glass-v1",
        maker: worker.name,
        berth: worker.seat ?? worker.index,
      };
      assert.throws(
        () => unpackWorld(JSON.stringify(records), crowd),
        linked ? /Invalid kiln assignment/ : /Invalid commission worker/,
      );
    }
    const records = JSON.parse(source);
    const job = (records.town ?? records[0]).commission;
    (Array.isArray(job) ? records[job[0]] : job).begin++;
    assert.throws(() => unpackWorld(JSON.stringify(records), crowd), /Invalid bench queue/);
  }
  // Without the earlier client's loss, the vacant queue cannot explain 203.
  const intact = unpackWorld(packWorld(full), crowd);
  intact.lastBasin.fallen = [maker.name];
  for (const source of [packWorld(intact), legacy(intact)])
    assert.throws(() => unpackWorld(source, crowd), /Invalid bench queue/);
  // Reload during the fitting, after the maker has lost all three fittings.
  through(5000);
  runs.push(...reload(full, crowd));
  through(5048);
  assert.equal(maker.stash, 2);
  assert.equal(client.grip, false);
  through(5049);
  assert.equal(maker.stash, 1);
  assert.equal(client.grip, true);
  assert.equal(client.creditor, maker.name);
  runs.push(...reload(full, crowd));
  for (const source of [packWorld(full), legacy(full)]) {
    const records = JSON.parse(source);
    (records.town ?? records[0]).travel = 430;
    assert.throws(() => unpackWorld(JSON.stringify(records), crowd), /Invalid bench travel/);
  }
  through(7493);
  assert.equal(client.creditor, maker.name);
  const before = maker.stash;
  through(7494);
  assert.equal(maker.stash, before + 1);
  assert.equal(client.creditor, null);
  assert.equal(maker.client, null);
  assert.equal(full.award.at, 7494);
}
check(native);
check(native.createRuntime(bundle));
console.log("Glass loans resumed through handoff, cancellation and repayment in both builds");
