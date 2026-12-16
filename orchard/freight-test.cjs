const assert = require("node:assert/strict");
const fs = require("node:fs");
const native = require("./runtime.cjs");
const { names } = require("./crew.cjs").readCrew();
const { worldHash } = require("./voyage-hash.cjs");
const bundle = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();

// Route the job through the pre-migration graph encoder under another key.
function legacy(town, pack) {
  const records = JSON.parse(pack({ ...town, freight: null, oldJob: town.freight }));
  records[0].freight = records[0].oldJob;
  delete records[0].oldJob;
  return records;
}
function check({ valley, stepTown, packGraph, packWorld, unpackWorld }, staffed) {
  const town = valley(names, true);
  const results = [];
  const advance = (t, tick) => {
    while (t.tick < tick) stepTown(t);
  };
  advance(town, 2283);
  if (!staffed) for (const m of town.crew) m.preference = 1;
  const plan = [
    [2284, "counterweight", staffed ? [17, 25, 30, 150, 162, 287] : [30, 150, 162, 287]],
    [5500, "governor", [161, 191]],
    [10316, "drum", [118, 148]],
  ];
  for (const [start, part, changes] of plan) {
    advance(town, start);
    const job = town.freight;
    const key = (m) => (m ? { name: m.name, berth: m.seat ?? m.index } : null);
    const saved = packWorld(town);
    const record = JSON.parse(saved).town.freight;
    assert.deepEqual(record, {
      part,
      state: part === "counterweight" ? "empty" : "carried",
      driver: key(job.driver),
      porter: key(job.porter),
      smith: key(job.smith),
    });
    assert.equal(!!job.smith, staffed && part === "counterweight");
    const reject = (records) => {
      assert.throws(
        () => unpackWorld(JSON.stringify(records), names),
        /Invalid (legacy )?freight|Invalid town iron/,
      );
    };
    const seat = (n) => key(town.crew.find((m) => m.seat === n));
    if (part === "counterweight") {
      const upper = JSON.parse(saved);
      upper.town.freight.driver = seat(13);
      assert.throws(() => unpackWorld(JSON.stringify(upper), names), /Invalid freight assignment/);
      const distant = JSON.parse(saved);
      distant.town.freight.smith = seat(8);
      assert.throws(() => unpackWorld(JSON.stringify(distant), names), /Invalid freight approach/);
    }
    const wrongCrew =
      part === "counterweight" ? [{ porter: null }] : [{ porter: seat(0) }, { smith: seat(0) }];
    for (const patch of [
      ...wrongCrew,
      { driver: null },
      { driver: [0] },
      { driver: { ...record.driver, name: "unknown" } },
      { driver: { ...record.driver, berth: 0.5 } },
      { porter: record.driver },
      { smith: record.driver },
      { part: "crane" },
      { state: "fitted" },
      { ready: 0 },
      { upper: {} },
      { smith: undefined },
    ]) {
      const data = JSON.parse(saved);
      Object.assign(data.town.freight, patch);
      reject(data);
    }
    const wrongStock =
      part === "counterweight"
        ? [undefined, 0, -1, 1.5, "1", Number.MAX_SAFE_INTEGER + 1].map((iron) => ({ iron }))
        : part === "governor"
          ? [{ counterweight: false }, { governor: "installed" }]
          : [{ winchDrum: "installed" }];
    for (const patch of [
      ...wrongStock,
      { travel: -1 },
      { travel: 430 },
      { travel: 0.5 },
      { phase: "boarding" },
      { freight: [] },
    ]) {
      const data = JSON.parse(saved);
      Object.assign(data.town, patch);
      reject(data);
    }
    for (const role of [
      "booking",
      "garden",
      "embroidery",
      "reserved",
      "hawk.keeper",
      "commission.client",
      "commission.maker",
    ]) {
      const copy = unpackWorld(saved, names);
      const [post, field] = role.split(".");
      if (field) copy[post] = { [field]: copy.freight.driver };
      else copy.freight.driver[post] = true;
      reject(JSON.parse(packGraph(copy)));
    }
    for (const damage of ["driver", "route", "ready", "stop", "origin"]) {
      const data = legacy(town, packGraph);
      const get = (ref) => data[ref[0]];
      const old = get(data[0].freight);
      if (damage === "driver") old.driver = [0];
      if (damage === "ready") old.ready++;
      if (damage === "route") get(old.upper).length++;
      if (damage === "stop") get(get(old.upper).stops)[1]++;
      if (damage === "origin") get(get(old.upper).points)[0] = ["berths/513,405"];
      reject(data);
    }
    const runs = [];
    let previous = job.state;
    for (const age of [0, ...changes.flatMap((n) => [n - 1, n, n + 1])]) {
      advance(town, start + age);
      assert.equal(town.travel, age);
      assert.equal(previous !== job.state, changes.includes(age));
      previous = job.state;
      const digest = worldHash(town);
      const packed = packWorld(town);
      for (const source of [packed, JSON.stringify(legacy(town, packGraph))]) {
        const copy = unpackWorld(source, names);
        assert.equal(worldHash(copy), digest);
        assert.equal(packWorld(copy), packed);
        runs.push(copy);
      }
      results.push(digest);
    }
    advance(town, start + 430);
    assert.equal(town.freight, null);
    for (const copy of runs) {
      advance(copy, start + 430);
      assert.equal(packWorld(copy), packWorld(town));
    }
    if (!staffed) break;
  }
  return results;
}
const browser = native.createRuntime(bundle);
for (const staffed of [true, false])
  assert.deepEqual(check(native, staffed), check(browser, staffed));
console.log("Freight replay matched for both crews, both retrofits and legacy jobs");
