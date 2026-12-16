const assert = require("node:assert/strict");
const fs = require("node:fs");
const native = require("./runtime.cjs");
const { names } = require("./crew.cjs").readCrew();
const { worldHash } = require("./voyage-hash.cjs");
const bundle = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();

function check({ valley, stepTown, packWorld, unpackWorld }) {
  function legacy(town) {
    const records = JSON.parse(packWorld({ ...town, commission: null, old: town.commission }));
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
      assert.deepEqual(JSON.parse(packWorld(town))[0].commission, {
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
          Object.assign(data[0].commission, patch);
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
            assert.throws(() => unpackWorld(source, names), /commission|debt/);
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
  while (full.phase !== "boarding" && full.tick < 3000) stepTown(full);
  for (const m of full.crew)
    Object.assign(m, { stash: 0, fur: 0, inlay: 0, grip: false, harness: false, preference: 1 });
  Object.assign(full.crew[0], { stash: 2, inlay: 3, lend: true, bootsFirst: false });
  full.crew[1].requestFit = true;
  const prior = full.crew[10];
  prior.stash = 1;
  while (full.phase === "boarding" && full.tick < 3500) stepTown(full);
  assert.equal(prior.booking.begin, 97);
  assert.equal(full.commission.begin, 203);
  reload(full, crowd);
  prior.booking = null;
  prior.settingTrip = false;
  prior.stash = 0;
  assert.throws(() => unpackWorld(packWorld(full), crowd), /Invalid bench queue/);
  full.lastBasin = { at: full.tick, fallen: [prior.name], missing: [] };
  full.crew[0].inlay = 0;
  full.lastBasin.fallen.push(full.crew[0].name);
  const [copy] = reload(full, crowd);
  advance(copy, copy.tick + 263);
  assert.equal(copy.crew[0].stash, 2);
  stepTown(copy);
  assert.equal(copy.crew[0].stash, 1);
  assert.equal(copy.crew[1].creditor, copy.crew[0].name);
}
check(native);
check(native.createRuntime(bundle));
console.log("Glass loans resumed through handoff, cancellation and repayment in both builds");
