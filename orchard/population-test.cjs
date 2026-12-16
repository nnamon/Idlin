const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { readCrew } = require("./crew.cjs");
const { openVoyage } = require("./clock.cjs");
const native = require("./runtime.cjs");
const { worldHash } = require("./voyage-hash.cjs");
const browser = native.createRuntime(
  Function(
    fs.readFileSync(path.join(__dirname, "dist/rules.js"), "utf8") + "\nreturn orchardRules",
  )(),
);
const roster = (size) =>
  Array.from({ length: size }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
const unique = (values) =>
  assert.equal(new Set(values.map((v) => JSON.stringify(v))).size, values.length);

function checkGangway(crew) {
  const ramp = [];
  for (const { transfer: trip } of crew) {
    if (!trip) continue;
    const { points, stops } = trip.path;
    const head = points.findIndex(([x, y]) => x === 785 && y === 402);
    if (head < 2 || trip.at < stops[head - 2] || trip.at > stops[head]) continue;
    ramp.push(Math.round(stops[head] * 1e6) - Math.round(trip.at * 1e6));
  }
  ramp.sort((a, b) => a - b);
  for (let i = 1; i < ramp.length; i++) assert.ok(ramp[i] - ramp[i - 1] >= 16e6, "Crowded gangway");
}

function crossing(r) {
  const names = roster(64);
  let town = r.valley(names, true);
  // A founder with unset overrides still wears the original cut and hair.
  const { foundingCast, hairstyles, garments } = require("./population.ts");
  const mixed = r.valley([...foundingCast, ...names.slice(foundingCast.length)], true);
  const looks = mixed.crew.map(({ look }) => {
    const locks = hairstyles[look.hair] ?? look.face;
    return {
      face: look.face,
      hair: { 0: 11, 2: 5, 12: 5, 9: 3 }[locks] ?? locks,
      cut: garments[look.garment] ?? look.face,
      dye: look.dye,
    };
  });
  for (const [i, look] of looks.entries()) {
    for (const other of looks.slice(0, i)) {
      if (look.face !== other.face) continue;
      // Founders must differ on both silhouette traits even without dye.
      const changes = Number(look.hair !== other.hair) + Number(look.cut !== other.cut);
      assert.ok(changes >= (!other.dye || look.dye === other.dye ? 2 : 1));
    }
  }
  const basin = r.valley(names, true);
  basin.voyage = true;
  while (basin.tick < 5000 && basin.expedition?.tick !== 2450) r.stepVoyage(basin);
  assert.ok(
    basin.expedition.crew.filter((m) => m.deckAt === m.deckPath.length).length >= 50,
    "Blocked shield queue",
  );
  // Before booking, no workshop assignment can mask a duplicate berth.
  const duplicate = r.valley(names, true);
  r.stepTown(duplicate);
  duplicate.crew.at(-1).seat = 62;
  assert.throws(() => r.unpackWorld(r.packWorld(duplicate), names), /seating/);
  while (town.phase !== "boarding" && town.tick < 4000) r.stepTown(town);
  for (const m of town.crew) m.stash = 1;
  while (town.phase === "boarding" && town.tick < 5000) r.stepTown(town);
  assert.equal(town.phase, "travel");
  const homes = town.crew.map((m) => m.transfer.path.points.at(-1));
  unique(homes);
  for (const [i, [x, y]] of homes.entries()) {
    if (i < 20) continue;
    for (const [u, v] of homes.slice(0, i)) {
      assert.ok(Math.abs(x - u) >= 12 || Math.abs(y - v) >= 28, "Hidden head at berth " + (i + 1));
    }
  }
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
    if (t.crew.length > 20 && t.phase === "boarding") checkGangway(t.crew);
    if (!joined && t.crew.length === size) {
      joined = true;
      stages.clear();
      assert.deepEqual(
        t.crew.slice(0, initial).map((m) => m.look),
        looks,
      );
      if (late.length && size > 20) {
        for (const m of t.crew.slice(initial)) assert.equal(m.joinedAt, t.tick);
        const starts = t.crew.slice(initial).map((m) => m.transfer.path.points.at(-1));
        unique(starts);
        assert.ok(starts.every(([x, y]) => x > 844 && y >= 521));
        const arrival = t.crew.at(-1);
        for (const invalid of [0, t.tick + 1, 1.5, "1"]) {
          arrival.joinedAt = invalid;
          assert.throws(() => native.unpackWorld(native.packWorld(t), names, late), /arrival tick/);
        }
        arrival.joinedAt = t.tick;
      }
      unique(t.crew.map((m) => m.look));
      for (const { index, look } of t.crew)
        for (const { look: other } of t.crew.slice(0, index)) {
          if (look.face === other.face)
            assert.ok(["hair", "dye", "garment"].filter((k) => look[k] !== other[k]).length >= 2);
        }
      for (const run of runs)
        for (const m of run.t.crew)
          assert.ok(run.r.issueOrder(run.t, m.name, m.index % 2 ? "hunt first" : "hunt second"));
    }
    if (t.expedition?.crew.length > 20) {
      const queue = t.expedition.crew
        .filter((m) => m.state === "home" && m.deckAt > 0 && m.deckAt <= m.deckPath.stops[2])
        .map((m) => m.deckAt)
        .sort((a, b) => a - b);
      for (let i = 1; i < queue.length; i++)
        assert.ok(queue[i] - queue[i - 1] >= 13 - 1e-6, "Crowded shield ramp");
    }
    if (before && !t.expedition && before.crew.length === size) complete++;
    if (!before && t.expedition) {
      const stations = t.expedition.crew.map((m) => m.deckPath.points.at(-1));
      unique(stations);
      for (const [i, [x, y]] of stations.entries()) {
        assert.ok(y >= 365 && y <= 469 && x >= 636 && x <= 988, "Winch off the deck");
        if (i >= 20) assert.ok(Math.hypot(x - 922, y - 436) >= 18, "Blocked ramp");
        for (const [u, v] of stations.slice(0, i))
          assert.ok(Math.hypot(x - u, y - v) >= 18, "Overlapping stations");
      }
    }
    const stage = t.expedition
      ? t.expedition.tick > 2000
        ? "siege"
        : "field"
      : t.phase === "travel" && t.travel > 110
        ? "work"
        : t.phase;
    if (stages.has(stage) && t.tick % 503 && complete < visits) continue;
    stages.add(stage);
    // Comparing two saves alone cannot detect a field omitted by both writers.
    const digest = worldHash(t);
    const expected = native.packWorld(t);
    peak = Math.max(peak, Buffer.byteLength(expected));
    for (const run of runs.slice(1)) {
      assert.ok(run.r.packWorld(run.t) === expected, "diverged at " + t.tick);
      run.t = run.r.unpackWorld(expected, names, joined ? late : []);
      assert.equal(worldHash(run.t), digest, "Restart changed world at " + t.tick);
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
    const crew = readCrew(file);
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
