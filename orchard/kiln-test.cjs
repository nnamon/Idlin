const assert = require("node:assert/strict");
const fs = require("node:fs");
const native = require("./runtime.cjs");
const { names } = require("./crew.cjs").readCrew();
const { worldHash } = require("./voyage-hash.cjs");
const bundle = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();

function check(runtime, rules) {
  const { packGraph, packWorld, unpackWorld, stepVoyage } = runtime;
  const deck = rules.deck.createDeck();
  const { planKiln } = rules.kiln.createKiln(deck, 430);

  const advance = (t, to) => {
    while (t.tick < to) stepVoyage(t);
  };
  function board(first, count) {
    const town = runtime.valley(names, true);
    town.voyage = true;
    advance(town, 1700);
    town.oil = town.iron = 10;
    advance(town, 2000);
    for (const m of town.crew.slice(first, first + count)) {
      m.preference = -1;
      m.stash = 0;
      m.fur = 0;
    }
    advance(town, 4787);
    return town;
  }
  const town = board(1, 5);
  const { maker, oil, iron, cast } = town.kiln;
  assert.equal(maker, town.crew[2]);
  assert.equal(town.freight.porter.name, "goofguy");
  assert.deepEqual([oil, iron, cast], [168, 227, 281]);
  const saved = packWorld(town);
  const record = JSON.parse(saved).town.kiln;
  assert.deepEqual(record, { recipe: "glass-v1", maker: maker.name, berth: 2 });
  for (const patch of [
    { recipe: "glass-v2" },
    { maker: town.freight.porter.name, berth: town.freight.porter.seat },
    { maker: undefined },
    { maker: "unknown" },
    { maker: town.crew[1].name },
    { berth: "2" },
    { runs: [] },
    { maker: [0] },
  ]) {
    const records = JSON.parse(saved);
    Object.assign(records.town.kiln, patch);
    assert.throws(() => unpackWorld(JSON.stringify(records), names), /Invalid kiln/);
  }
  // Produce the old five-route graph through the ordinary reference encoder.
  function legacy(t) {
    const records = JSON.parse(packGraph({ ...t, kiln: null, oldJob: t.kiln }));
    records[0].kiln = records[0].oldJob;
    delete records[0].oldJob;
    return JSON.stringify(records);
  }
  for (const patch of [{ kiln: [] }, { travel: 430 }, { travel: 0.5 }, { phase: "landing" }]) {
    const records = JSON.parse(saved);
    Object.assign(records.town, patch);
    assert.throws(() => unpackWorld(JSON.stringify(records), names), /Invalid kiln/);
  }
  for (const role of [
    "booking",
    "reserved",
    "garden",
    "embroidery",
    "freight.smith",
    "freight.porter",
    "freight.driver",
    "hawk.keeper",
    "commission.maker",
    "commission.client",
  ]) {
    const copy = unpackWorld(saved, names);
    const [job, post] = role.split(".");
    if (post) copy[job] = { ...copy[job], [post]: copy.kiln.maker };
    else copy.kiln.maker[job] = true;
    for (const source of [packGraph(copy), legacy(copy)])
      assert.throws(() => unpackWorld(source, names), /Invalid kiln assignment/, role);
  }
  for (const damage of ["maker", "runs", "length", "berth"]) {
    const records = JSON.parse(legacy(town));
    const get = (ref) => records[ref[0]];
    const job = get(records[0].kiln);
    if (damage === "maker") job.maker = [0];
    if (damage === "runs") delete job.runs;
    if (damage === "length") get(job.runs).pop();
    if (damage === "berth") get(get(get(job.runs)[0]).points)[0] = ["berths/513,405"];
    assert.throws(
      () => unpackWorld(JSON.stringify(records), names),
      /Invalid legacy kiln job/,
      damage,
    );
  }
  function checkReloads(town) {
    const { maker, oil, iron, cast } = town.kiln;
    const runs = [];
    for (const event of [oil, iron, cast]) {
      for (const offset of [-1, 0, 1]) {
        advance(town, 4787 + event + offset);
        assert.equal(town.travel, event + offset);
        for (const source of [packWorld(town), legacy(town)]) {
          const copy = unpackWorld(source, names);
          assert.equal(copy.kiln.maker, copy.crew[maker.index]);
          assert.equal(copy.kiln.runs[0].points[0], copy.kiln.runs[4].points.at(-1));
          assert.equal(worldHash(copy), worldHash(town));
          assert.equal(packWorld(copy), packWorld(town));
          runs.push(copy);
        }
      }
    }
    advance(town, 5187);
    // The trade XP voyage at travel tick 400, with freight and bench work.
    if (maker.index === 2)
      assert.equal(
        worldHash(town),
        "5ffaa44936a9c0c148607caa18efcc210bc43909687bd37e11de2b00210204ed",
      );
    for (const run of runs) {
      advance(run, 5187);
      assert.equal(packWorld(run), packWorld(town));
    }
  }
  checkReloads(town);
  const lower = board(6, 1);
  assert.equal(lower.kiln.maker, lower.crew[6]);
  checkReloads(lower);

  const sample = unpackWorld(saved, names);
  const [porter, driver, senior, junior] = sample.crew;
  sample.crew = [porter, driver, senior, junior];
  sample.freight = { porter, driver, state: "empty" };
  for (const m of sample.crew)
    Object.assign(m, {
      preference: -1,
      booking: null,
      reserved: false,
      inlay: 0,
      grip: false,
      harness: false,
      castings: 0,
    });
  senior.castings = 3;
  junior.castings = 1;
  for (const [oil, iron] of [
    [1, 2],
    [2, 1],
  ]) {
    Object.assign(sample, { oil, iron });
    planKiln(sample);
    assert.equal(sample.kiln, null);
  }
  for (const seat of [2, 6, 16, 19]) {
    Object.assign(sample, { oil: 2, iron: 2, glass: 0, travel: 0 });
    junior.seat = seat;
    planKiln(sample);
    const job = sample.kiln;
    assert.equal(job.maker, junior);
    assert.equal(job.runs[0].points[0], deck.berths[seat]);
    assert.equal(job.runs[4].points.at(-1), deck.berths[seat]);
    if (seat === 2) assert.equal(job.runs[0].points[1], deck.stairs[0]);
    assert.equal(rules.kiln.spareOil(sample), 0);
    assert.equal(rules.kiln.spareIron(sample), 0);
    const work = { prior: 0, previous: 0 };
    const stash = junior.stash;
    for (; sample.travel < 430; sample.travel++) {
      rules.kiln.fireKiln(sample, work);
      assert.equal(sample.oil, sample.travel < job.oil ? 2 : 0);
      assert.equal(sample.iron, sample.travel < job.iron ? 2 : 1);
      assert.equal(sample.glass, Number(sample.travel >= job.cast));
      assert.equal(junior.stash, stash + sample.glass);
    }
    assert.equal(junior.castings, 2);
    junior.castings = 1;
  }
}
check(native, require("./rules.ts"));
check(native.createRuntime(bundle), bundle);
console.log("Glass casting matched both builds at nine reloads with legacy and plain jobs");
