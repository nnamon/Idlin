const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { readCrew } = require("./crew.cjs");
const { openVoyage } = require("./clock.cjs");
const native = require("./runtime.cjs");
const browser = native.createRuntime(
  Function(
    fs.readFileSync(path.join(__dirname, "dist/rules.js"), "utf8") + "\nreturn orchardRules",
  )(),
);
const roster = (size) =>
  Array.from({ length: size }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
const unique = (values) =>
  assert.equal(new Set(values.map((v) => JSON.stringify(v))).size, values.length);

function crossing(r) {
  const names = roster(64);
  let town = r.valley(names, true);
  // Before booking, no workshop assignment can mask a duplicate berth.
  const duplicate = r.valley(names, true);
  r.stepTown(duplicate);
  duplicate.crew.at(-1).seat = 62;
  assert.throws(() => r.unpackWorld(r.packWorld(duplicate), names), /seating/);
  while (town.phase !== "boarding" && town.tick < 4000) r.stepTown(town);
  for (const m of town.crew) m.stash = 1;
  while (town.phase === "boarding" && town.tick < 5000) r.stepTown(town);
  assert.equal(town.phase, "travel");
  unique(town.crew.map((m) => m.transfer.path.points.at(-1)));
  const free = new Map();
  for (const { booking: b } of town.crew) {
    assert.ok(b);
    const walk = Math.ceil(b.path.length / 4.8);
    assert.ok(b.begin >= walk && b.begin + 40 + walk < 430);
    const key = JSON.stringify(b.path.points.at(-1));
    assert.ok(b.begin >= (free.get(key) ?? 0));
    free.set(key, b.begin + 40);
  }
  const packed = r.packWorld(town);
  town.crew.at(-1).seat = 64;
  assert.throws(() => r.unpackWorld(r.packWorld(town), names), /seating/);
  town = r.unpackWorld(packed, names);
  town.crew.at(-1).booking.begin--;
  assert.throws(() => r.unpackWorld(r.packWorld(town), names), /bench/);
  town = r.unpackWorld(packed, names);
  while (town.phase === "travel" && town.tick < 6000) r.stepTown(town);
  assert.ok(town.crew.every((m) => m.grip || m.inlay));

  town = r.valley(names, true);
  for (const m of town.crew.slice(-2)) assert.ok(r.issueOrder(town, m.name, "press"));
  while (town.phase !== "boarding" && town.tick < 4000) r.stepTown(town);
  assert.deepEqual(
    town.crew.slice(-2).map((m) => m.seat),
    [2, 12],
  );
  assert.equal(town.crew[2].seat, 62);
  assert.equal(town.crew[12].seat, 63);
  const swapped = r.packWorld(town);
  assert.ok(r.packWorld(r.unpackWorld(swapped, names)) === swapped);
}

function voyage(size, initial, visits) {
  const names = roster(size).slice(0, initial),
    late = roster(size).slice(initial);
  const start = Date.now();
  const runs = [native, browser, native].map((r) => ({ r, t: r.valley(names, true) }));
  for (const { t } of runs) t.voyage = true;
  const looks = structuredClone(runs[0].t.crew.map((m) => m.look));
  let complete = 0,
    peak = 0,
    joined = false;
  const stages = new Set();
  while (complete < visits && runs[0].t.tick < 50000) {
    const before = runs[0].t.expedition;
    for (const { r, t } of runs) r.stepVoyage(t, joined ? [] : late);
    const t = runs[0].t;
    if (!joined && t.crew.length === size) {
      joined = true;
      stages.clear();
      assert.deepEqual(
        t.crew.slice(0, initial).map((m) => m.look),
        looks,
      );
      unique(t.crew.map((m) => m.look));
      for (const run of runs)
        for (const m of run.t.crew)
          assert.ok(run.r.issueOrder(run.t, m.name, m.index % 2 ? "hunt first" : "hunt second"));
    }
    if (before && !t.expedition && before.crew.length === size) complete++;
    if (!before && t.expedition) unique(t.expedition.crew.map((m) => m.deckPath.points.at(-1)));
    const stage = t.expedition
      ? t.expedition.tick > 2000
        ? "siege"
        : "field"
      : t.phase === "travel" && t.travel > 110
        ? "work"
        : t.phase;
    if (stages.has(stage) && t.tick % 503 && complete < visits) continue;
    stages.add(stage);
    const expected = native.packWorld(t);
    peak = Math.max(peak, Buffer.byteLength(expected));
    for (const run of runs.slice(1)) {
      assert.ok(run.r.packWorld(run.t) === expected, "diverged at " + t.tick);
      run.t = run.r.unpackWorld(expected, names, joined ? late : []);
      assert.ok(run.r.packWorld(run.t) === expected);
    }
  }
  assert.ok(joined);
  assert.equal(complete, visits);
  for (const stage of ["boarding", "field", "siege", "work"]) assert.ok(stages.has(stage), stage);
  console.log(
    "Population",
    initial,
    size,
    "visits",
    complete,
    "ticks",
    runs[0].t.tick,
    "peak sampled bytes",
    peak,
    "ms",
    Date.now() - start,
  );
}

function owner() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "population-"));
  try {
    const file = path.join(dir, "crew.json");
    fs.writeFileSync(
      file,
      JSON.stringify({
        streamer: "0",
        citizens: roster(20).map((name, i) => ({ id: String(i), name })),
      }),
    );
    const crew = readCrew(file, 64);
    const open = () => openVoyage(crew.names, path.join(dir, "save"), undefined, crew);
    let clock = open();
    for (const name of roster(64).slice(20)) assert.ok(clock.join("id" + name, name));
    assert.equal(clock.join("extra", "Extra"), false);
    clock = open();
    for (let i = 0; i < 6000 && !clock.arrivals().length; i++) clock.step();
    assert.deepEqual(clock.arrivals(), roster(64).slice(20));
    assert.ok(clock.rename("idDemo64", "Elm", 1));
    clock = open();
    assert.ok(clock.chat("Elm", "!hunt first"));
    assert.equal(clock.chat("Demo64", "!hunt second"), false);
    assert.equal(open().snapshot(), clock.snapshot());
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
for (const r of [native, browser]) crossing(r);
owner();
if (process.env.IDLIN_LONG === "1") {
  for (const size of [1, 15, 20, 21, 32, 48, 64]) {
    voyage(size, size, 2);
    if (size > 1) voyage(size, Math.min(20, size - 1), 2);
  }
} else voyage(64, 20, 1);
