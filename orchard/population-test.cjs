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

const { rampFile, rampShift } = require("./deck.ts");
function checkGangway(crew) {
  const ramp = [];
  for (const { transfer: trip } of crew) {
    if (!trip) continue;
    const { points, stops } = trip.path;
    const head = points.findIndex(([x, y]) => x === 785 && y === 402);
    if (head < 2 || trip.at < stops[head - 2] || trip.at > stops[head]) continue;
    const along = Math.round(stops[head] * 1e6) - Math.round(trip.at * 1e6);
    const file = rampFile(trip, crew.length);
    const [x, y] = native.position(trip.path, trip.at);
    const left = x + rampShift(trip, trip.at, crew.length);
    for (const other of ramp) {
      const separate = file * other.file === -1;
      assert.ok(Math.abs(along - other.along) >= (separate ? 8e6 : 16e6), "Crowded gangway");
      if (separate)
        assert.ok(Math.hypot(left - other.left, y - other.y) >= 13, "Overlapping files");
    }
    ramp.push({ along, file, left, y });
  }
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
    if (t.crew.length > 20 && (t.phase === "boarding" || t.phase === "unloading"))
      checkGangway(t.crew);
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
        assert.ok(
          starts.every(
            ([x, y]) => x >= (size > 66 ? 489 : 650) && x <= 1000 && y >= 521 && y <= 695,
          ),
        );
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
    let crew = readCrew(file, 64);
    const open = () => openVoyage(crew.names, path.join(dir, "save"), undefined, crew);
    let clock = open();
    for (const name of roster(64).slice(20)) assert.ok(clock.join("id" + name, name));
    assert.equal(clock.join("extra", "Extra"), false);
    clock = open();
    for (let i = 0; i < 6000 && !clock.arrivals().length; i++) clock.step();
    assert.deepEqual(clock.arrivals(), roster(64).slice(20));
    assert.ok(clock.chat("Demo64", "!else style match"));
    assert.ok(clock.rename("idDemo64", "Elm", 1));
    clock = open();
    assert.equal(clock.inspect("Elm", "style").fallback, "match");
    assert.ok(clock.chat("Elm", "!hunt first"));
    assert.equal(clock.chat("Demo64", "!hunt second"), false);
    const bytes = clock.snapshot();
    assert.equal(open().snapshot(), bytes);

    // Reopen a full 64-seat voyage under the new limit.
    crew = readCrew(file);
    clock = open();
    assert.equal(clock.snapshot(), bytes);
    for (const name of roster(100).slice(64)) assert.ok(clock.join("id" + name, name));
    assert.equal(clock.join("extra", "Extra"), false);
    assert.ok(clock.connection("idDemo100", 1, false));
    assert.ok(clock.join("extra", "Extra"));
    assert.ok(clock.connection("idDemo100", 2, true));
    clock = open();
    for (let i = 0; i < 6000 && clock.arrivals().length < 80; i++) clock.step();
    assert.deepEqual(clock.arrivals().slice(44), [...roster(99).slice(64), "Extra"]);
    assert.equal(clock.chat("Demo100", "!else style bow"), false);
    assert.ok(clock.chat("Extra", "!else style sword"));
    assert.ok(clock.rename("extra", "Ash", 1));
    clock = open();
    assert.equal(clock.inspect("Elm", "style").fallback, "match");
    assert.equal(clock.inspect("Ash", "style").fallback, "sword");
    assert.ok(clock.connection("extra", 1, false));
    assert.equal(clock.join("another", "Another"), false);
    assert.equal(open().snapshot(), clock.snapshot());
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
function crowdedTrail(r, destination, size) {
  const names = roster(size);
  let town = r.valley(names, true);
  town.voyage = true;
  for (const m of town.crew) {
    m.preference = 1;
    m.destination = destination;
  }
  r.assignments(town);
  const hunters = town.crew.filter((m) => m.role >= 5);
  assert.equal(hunters.length, size - 5);
  assert(hunters.every((m) => m.role === 5 + destination));
  const out = new Set();
  const order = hunters.toSorted((a, b) => a.wave - b.wave).map((m) => m.index);
  while (town.phase !== "boarding" && town.tick < 4000) {
    r.stepVoyage(town);
    for (const m of town.crew) if (m.role >= 5 && m.progress > 0) out.add(m.name);
    assert(
      order.slice(0, out.size).every((i) => out.has(town.crew[i].name)),
      "later wave left first",
    );
    if (town.tick === 991) {
      assert(out.size >= 20, "second group still waiting");
      const save = r.packWorld(town);
      town = r.unpackWorld(save, names);
      assert.equal(save, r.packWorld(town));
    }
  }
  assert.equal(town.phase, "boarding");
  assert.equal(town.lost, 0);
  assert(out.size >= (destination === 1 ? 40 : 30));
}

function yardDispatch(r, names, last) {
  const town = r.valley(names, true);
  town.voyage = true;
  while (town.tick < 9000 && town.journeys < 2) r.stepVoyage(town);
  if (names.length === 100) {
    // A single crowded path must still have room for loaded hunters coming back.
    const rush = r.unpackWorld(r.packWorld(town), names);
    for (const m of rush.crew) {
      m.preference = 1;
      m.destination = 2;
    }
    r.assignments(rush);
    assert(rush.crew.filter((m) => m.role === 7).length > 30);
    while (rush.tick < 10000 && rush.journeys === 2) r.stepVoyage(rush);
    assert.equal(rush.journeys, 3);
    assert.equal(rush.lost, town.lost);
  }
  while (town.tick < 9000 && !town.open) r.stepVoyage(town);
  assert.equal(town.journeys, 2);
  assert(town.open);
  const scouts = town.crew.filter((m) => m.role >= 5);
  const departed = new Set();
  const routes = new Set();
  let restored;
  for (let elapsed = 1; elapsed <= last; elapsed++) {
    r.stepVoyage(town);
    if (restored) r.stepVoyage(restored);
    for (const m of scouts) {
      if (!m.progress) continue;
      routes.add(m.role);
      departed.add(m.name);
    }
    if (elapsed === 35) {
      assert.equal(routes.size, 3);
      assert(departed.size < scouts.length);
      restored = r.unpackWorld(r.packWorld(town), names);
    }
  }
  assert.equal(departed.size, scouts.length);
  assert(r.packWorld(town) === r.packWorld(restored));
}

// At 78 citizens each trail has 22 scouts. The glass file and heron
// hunters used to miss the quay by up to 68 pixels on the first flood.
function firstFlood(r) {
  const names = roster(78);
  const town = r.valley(names, true);
  town.voyage = true;
  while (!town.open) {
    assert(town.tick < 100);
    r.stepVoyage(town);
  }
  const copy = r.unpackWorld(r.packWorld(town), names);
  while (town.open) {
    r.stepVoyage(town);
    r.stepVoyage(copy);
  }
  assert.equal(town.lost, 0);
  assert(town.glass > 0);
  assert(!town.ferry);
  assert.equal(r.packWorld(town), r.packWorld(copy));
}
function fullDispatch(r) {
  const names = roster(100);
  const town = r.valley(names, true);
  town.voyage = true;
  const scouts = town.crew.filter((m) => m.partySize);
  assert.equal(scouts.length, 88);
  const order = [5, 6, 7].map((role) =>
    scouts.filter((m) => m.role === role).sort((a, b) => a.wave - b.wave),
  );
  const crossed = new Map();
  assert.equal(town.fuel, 1);
  assert.equal(town.parts, 1);
  const post = scouts.filter((m) => m.work?.post);
  assert.equal(post.length, 6);
  let firstQueue = 0;
  let resumed, returning;
  while (town.tick < 7000 && !(town.journeys === 1 && town.phase === "boarding")) {
    r.stepVoyage(town);
    if (town.journeys === 0 && (town.phase === "landing" || town.phase === "boarding")) {
      firstQueue += town.crew.filter((m) => m.transfer?.wait).length;
      if (town.phase === "boarding") checkGangway(town.crew);
    }
    if (town.tick === 300) {
      assert.equal(town.raises, 1);
      assert.equal(town.drive, 0);
      assert(scouts.some((m) => m.fighting));
      for (const party of order) assert(party.slice(0, 23).every((m) => crossed.has(m)));
    }
    if (returning) r.stepVoyage(returning);
    if (town.phase === "landing" && town.open) {
      checkGangway(town.crew);
      for (const m of town.crew.filter((m) => m.transfer)) {
        assert(town.open < 360 && town.drive > 0 && m.role >= 5);
        assert(!m.load && !m.progress && !m.rescue);
      }
      if (
        town.journeys === 1 &&
        !returning &&
        town.crew.some((m) => m.transfer?.wait) &&
        town.crew.some((m) => m.transfer?.at > 0) &&
        town.crew.some((m) => m.progress > 0)
      ) {
        const saved = r.packWorld(town);
        returning = r.unpackWorld(saved, names);
        const invalid = r.unpackWorld(saved, names);
        invalid.drive = 0;
        assert.throws(() => r.unpackWorld(r.packWorld(invalid), names), /Invalid gangway wait/);
      }
    }
    if (town.journeys === 0 && town.phase === "landing") {
      for (const m of scouts) if (m.progress >= 210 && !crossed.has(m)) crossed.set(m, town.tick);
    }
    if (resumed) r.stepVoyage(resumed);
    else if (
      town.journeys === 1 &&
      town.crew.some((m) => m.role === 6 && m.load && m.direction < 0 && m.progress > 0) &&
      town.crew.some((m) => m.winding)
    ) {
      resumed = r.unpackWorld(r.packWorld(town), names);
    }
  }
  assert(firstQueue > 0 && firstQueue < 5000, "First boarding queue backed up");
  assert.equal(crossed.size, scouts.length);
  for (const party of order) {
    const times = party.map((m) => crossed.get(m));
    assert.deepEqual(
      times,
      times.toSorted((a, b) => a - b),
    );
  }
  assert(returning, "no early boarding alongside field work");
  assert(r.packWorld(returning) === r.packWorld(town));
  assert(town.crew.filter((m) => m.transfer?.at > 0).length >= 40);
  assert(resumed, "no loaded return beside a working mill");
  assert.equal(town.phase, "boarding");
  assert.equal(town.lost, 0);
  assert(r.packWorld(resumed) === r.packWorld(town));
  return worldHash(town);
}
assert.equal(fullDispatch(native), fullDispatch(browser));

// Carriers leave the ice while the far rank is still turning home.
function shelf(r) {
  const names = roster(64);
  const town = r.valley(names, true);
  town.voyage = true;
  while (town.journeys < 1 || town.phase !== "landing") {
    assert(town.tick < 5600);
    r.stepVoyage(town);
  }
  const landing = town.tick;
  while (town.tick < landing + 325) r.stepVoyage(town);
  let resumed;
  const feet = (m) => r.shorePoint(m, m.progress);
  for (; town.tick < landing + 387; ) {
    const before = town.crew.map((m) => (m.role === 5 ? feet(m) : null));
    r.stepVoyage(town);
    const party = town.crew.filter((m) => m.role === 5 && m.progress > 0);
    for (const m of party) {
      const [x, y] = feet(m);
      const [u, v] = before[m.index];
      if (m.progress === m.prior) assert.deepEqual([x, y], [u, v]);
      else
        for (const other of party) {
          if (other.progress !== other.prior) continue;
          const [left, base] = feet(other);
          assert(Math.hypot(x - left, y - base) >= 6, `Walk-through at ${town.tick}`);
        }
    }
    if (resumed) r.stepVoyage(resumed);
    if (town.tick !== landing + 364) continue;
    const walker = party.find((m) => m.sidestep && m.progress !== m.prior);
    assert(walker);
    for (const frame of [false, true]) {
      const save = r.packWorld(town, frame);
      const copy = r.unpackWorld(save, names, [], frame);
      assert(r.packWorld(copy, frame) === save);
      assert.deepEqual(feet(copy.crew[walker.index]), feet(walker));
      if (!frame) resumed = copy;
      for (const bad of [
        [0, 1],
        [0, 0, 201, 0],
        [0, 0, 0, 0.5],
      ]) {
        const record = JSON.parse(save);
        record.town.crew[walker.index].sidestep = bad;
        assert.throws(() => r.unpackWorld(JSON.stringify(record), names, [], frame), /sidestep/);
      }
    }
  }
  assert(r.packWorld(resumed) === r.packWorld(town));
  return r.packWorld(town);
}
assert(shelf(native) === shelf(browser));

function partyOrder(r) {
  const names = roster(64);
  const town = r.valley(names, true);
  town.voyage = true;
  // A cold start still occurs in saved towns without opening supplies.
  town.parts = town.fuel = 0;
  const times = town.crew.map(() => ({}));
  while (town.tick < 815) {
    let crossing = 0;
    r.stepVoyage(town);
    for (const m of town.crew) {
      if (!m.partySize || !m.progress) continue;
      const time = times[m.index];
      time.release ??= town.tick;
      if (m.progress >= 385) time.cross ??= town.tick;
      if (m.fighting || m.winding) time.work ??= town.tick;
      const [x, y] = r.shorePoint(m, m.progress);
      if (x >= 1060 && x <= 1360 && y >= 520 && y <= 670) crossing++;
      if (x >= 1060 && x <= 1300) assert(y >= 562 && y <= 644, "Off the lift bridge");
    }
    assert(crossing <= 36, "Bridge and exit crowded");
    if (town.tick === 670 || town.tick === 763 || town.tick === 799) {
      // Leave space between ranks at the bridge exit and in both fights.
      for (const role of [5, 7]) {
        if (town.tick === 799 && role !== 7) continue;
        const file = town.crew
          .filter((m) => m.role === role && m.wave % 4 === 0)
          .sort((a, b) => a.wave - b.wave)
          .map((m) => r.shorePoint(m, m.progress)[0]);
        assert(file.length >= 4);
        for (let i = 1; i < file.length; i++)
          assert(file[i - 1] - file[i] >= 40, "Bunched hunting ranks");
      }
    }
    if (town.tick === 630 || town.tick === 745) {
      const copy = r.unpackWorld(r.packWorld(town), names);
      const scout = copy.crew.find((m) => m.name === "Demo64");
      assert(r.issueOrder(copy, scout.name, "home"));
      const start = scout.progress;
      r.stepVoyage(copy);
      assert(scout.progress < start);
      const deadline = town.tick === 630 ? 680 : 970;
      while (copy.tick < deadline && scout.progress) {
        const [x, y] = r.shorePoint(scout, scout.progress);
        for (const other of copy.crew) {
          if (other === scout || !other.partySize || other.progress !== other.prior) continue;
          const [left, base] = r.shorePoint(other, other.progress);
          assert(Math.hypot(x - left, y - base) >= 6, "Recall through a waiting hunter");
        }
        r.stepVoyage(copy);
      }
      assert.equal(scout.progress, 0);
    }
  }
  // The last carrier must still make the first lift.
  while (town.tick < 1050) r.stepVoyage(town);
  assert.equal(town.lost, 0);
  for (const role of [5, 6, 7]) {
    const events = town.crew
      .filter((m) => m.role === role)
      .sort((a, b) => a.wave - b.wave)
      .map((m) => times[m.index]);
    assert(events.every((e) => e.release && e.cross));
    for (const key of ["release", "cross", "work"]) {
      const ticks = events.map((e) => e[key]).filter(Boolean);
      assert(ticks.length >= 2);
      assert.deepEqual(
        ticks,
        [...ticks].sort((a, b) => a - b),
      );
    }
  }
}

function loadedReturn(r) {
  const town = r.valley(roster(21), true);
  town.voyage = true;
  const scout = town.crew.find((m) => m.name === "Demo10");
  while (town.tick < 5820) r.stepVoyage(town);
  assert.equal(scout.direction, -1);
  assert.equal(scout.load, 1);
  const before = scout.stash;
  while (town.tick < 6060) r.stepVoyage(town);
  assert.equal(scout.stash, before + 1);
  assert.equal(town.lost, 0);
}

function denDispatch(r, size) {
  const names = roster(size);
  const town = r.valley(names, true);
  town.voyage = true;
  while (town.tick < 7000 && (town.journeys !== 1 || town.phase !== "landing")) r.stepVoyage(town);
  assert.equal(town.journeys, 1);
  const start = town.tick;
  const party = town.crew.filter((m) => m.role === 7);
  const interval = size === 100 ? 4 : 2;
  const departures = new Map();
  let resumed;
  for (let i = 1; i <= 125; i++) {
    r.stepVoyage(town);
    if (resumed) r.stepVoyage(resumed);
    if (i === 19) resumed = r.unpackWorld(r.packWorld(town), names);
    for (const m of party) if (m.progress && !departures.has(m)) departures.set(m, i);
    if (!town.open) assert(town.crew.filter((m) => m.role === 6).every((m) => !m.progress));
  }
  assert.equal(town.packs[2].started, start);
  const invalid = JSON.parse(r.packWorld(town));
  invalid.town.packs[2].started = town.tick + 1;
  assert.throws(() => r.unpackWorld(JSON.stringify(invalid), names), /Invalid den departure/);
  assert.equal(departures.size, party.length);
  for (const m of party) assert.equal(departures.get(m), 1 + m.wave * interval);
  assert.equal(r.packWorld(town), r.packWorld(resumed));
}

// Exercise the larger quay with founders and late arrivals.
function wideQuay(initial) {
  const { quayPlace } = require("./deck.ts");
  const names = roster(100).slice(0, initial),
    late = roster(100).slice(initial);
  const town = native.valley(names, true);
  town.voyage = true;
  let other = browser.valley(names, true);
  other.voyage = true;
  let joined = false,
    basin = false;
  let descent = 0;
  for (let tick = 1; tick <= 5900; tick++) {
    const arrivals = joined ? [] : late;
    native.stepVoyage(town, arrivals);
    browser.stepVoyage(other, arrivals);
    const first = !joined && town.crew.length === 100;
    if (first) {
      joined = true;
      const waiting = town.crew.filter((m) => m.role < 2 || m.role >= 5);
      assert.equal(waiting.length, 97);
      const points = waiting.map((m) => quayPlace(m.quaySlot));
      unique(points);
      assert(points.every(([x, y]) => x >= 505 && x <= 1000 && y >= 540 && y <= 695));
      if (late.length) {
        const starts = town.crew.slice(initial).map((m) => m.transfer.path.points.at(-1));
        unique(starts);
        assert(starts.every(([x, y]) => x >= 489 && x <= 1000 && y >= 540 && y <= 695));
      }
      for (const frame of [false, true]) {
        const save = native.packWorld(town, frame);
        assert.equal(browser.packWorld(browser.unpackWorld(save, names, late, frame), frame), save);
        const bad = JSON.parse(save);
        const assigned = bad.town.crew.filter((m) => m.quaySlot !== undefined);
        for (const slot of [102, assigned[1].quaySlot]) {
          assigned[0].quaySlot = slot;
          assert.throws(() => native.unpackWorld(JSON.stringify(bad), names, late, frame), /quay/);
        }
      }
    }
    if (town.expedition) basin = true;
    if (town.phase === "unloading") {
      checkGangway(town.crew);
      descent++;
    }
    const ashore = descent && town.phase === "landing";
    if (!ashore && !first && tick % 1000 && tick !== 5600 && tick !== 5900) continue;
    const bytes = native.packWorld(town);
    assert(browser.packWorld(other) === bytes, "Large quay diverged at " + tick);
    other = browser.unpackWorld(bytes, names, joined ? late : []);
    assert.equal(worldHash(other), worldHash(town));
    if (ashore) break;
  }
  assert(joined && basin && !town.expedition);
  assert.equal(town.phase, "landing");
  if (initial === 100) assert.equal(descent, 280);
}

// On this route the longest walk first clears the ramp one tick earlier.
function shortQueue() {
  const town = native.valley(
    Array.from({ length: 21 }, (_, i) => "Test" + i),
    true,
  );
  town.voyage = true;
  while (town.phase !== "unloading" && town.tick < 6000) native.stepVoyage(town);
  const start = town.tick;
  while (town.phase === "unloading" && town.tick - start < 300) native.stepVoyage(town);
  assert.equal(town.tick - start, 226);
}
function dispatch(r) {
  assert.throws(() => r.valley(roster(106), true), /Quay full/);
  for (const size of [15, 20, 21, 32, 48, 64, 70, 100]) {
    const town = r.valley(roster(size), true);
    const scouts = town.crew.filter((m) => m.role >= 5);
    assert.equal(scouts.length, Math.max(Math.ceil(size * 0.4), size - 12));
    if (size <= 20) {
      assert(scouts.every((m) => !Object.hasOwn(m, "partySize")));
      assert.equal(new Set(scouts.map((m) => m.wave)).size, scouts.length);
      continue;
    }
    for (const role of [5, 6, 7]) {
      const party = scouts.filter((m) => m.role === role).sort((a, b) => a.wave - b.wave);
      assert(Math.abs(party.length - scouts.length / 3) < 1);
      party.forEach((m, i) => {
        assert.equal(m.wave, i);
        assert.equal(m.partySize, party.length);
      });
    }
  }
  const names = roster(64),
    town = r.valley(names, true);
  r.stepTown(town);
  for (const frame of [false, true]) {
    const save = r.packWorld(town, frame);
    for (const patch of [
      { lane: "late" },
      { flank: "late" },
      { role: 99 },
      { role: 5.5 },
      { wave: -1 },
      { wave: "late" },
      { partySize: 0 },
      { partySize: 63 },
      { wave: 0, flank: 0 },
    ]) {
      const record = JSON.parse(save);
      Object.assign(
        record.town.crew.find((m) => m.wave === 1),
        patch,
      );
      assert.throws(
        () => r.unpackWorld(JSON.stringify(record), names, [], frame),
        /party|assignment|citizen/,
      );
    }
    const overflow = JSON.parse(save);
    overflow.town.crew.find((m) => m.role === 5).quaySlot = 66;
    assert.throws(() => r.unpackWorld(JSON.stringify(overflow), names, [], frame), /quay/);
    for (const role of [0, 5]) {
      const partial = JSON.parse(save);
      delete partial.town.crew.find((m) => m.role === role).quaySlot;
      assert.throws(() => r.unpackWorld(JSON.stringify(partial), names, [], frame), /quay|party/);
    }
    const missing = JSON.parse(save);
    for (const m of missing.town.crew) delete m.partySize;
    assert.throws(() => r.unpackWorld(JSON.stringify(missing), names, [], frame), /party/);
    const bad = JSON.parse(save);
    bad.town.dispatchGap = null;
    assert.throws(() => r.unpackWorld(JSON.stringify(bad), names, [], frame), /dispatch gap/);
  }
  // Large landings saved before local waves keep their global release order.
  for (const m of town.crew) {
    delete m.partySize;
    delete m.quaySlot;
  }
  const scout = town.crew.find((m) => m.role === 5);
  scout.wave = 25;
  town.dispatchGap = 3;
  const old = r.packWorld(town);
  const resumed = r.unpackWorld(old, names);
  assert(r.packWorld(resumed) === old);
  assert.equal(resumed.crew[scout.index].wave, 25);
  for (const m of resumed.crew) m.preference = -1;
  r.assignments(resumed);
  assert(resumed.crew.every((m) => m.role < 5));
  for (const m of resumed.crew) {
    m.preference = 1;
    m.destination = 2;
  }
  const volunteers = resumed.crew.slice(0, 2);
  for (const m of volunteers) {
    assert(r.programs.edit(m, "else job quay"));
    assert(r.programs.edit(m, "else work lift"));
  }
  r.assignments(resumed);
  assert.equal(volunteers.filter((m) => m.role === 4).length, 1);
  for (const m of volunteers) {
    assert(m.role < 5);
    for (const plan of m.plans)
      assert.equal(plan.last.applied, ["oil", "iron", "still", "forge", "lift"][m.role]);
  }
  assert(resumed.crew.filter((m) => m.role >= 5).every((m) => m.role === 7));
  assert(resumed.crew.filter((m) => m.role === 7).length >= 59);
  assert.equal(resumed.dispatchGap, 2);
  const packed = r.packWorld(resumed);
  assert(r.packWorld(r.unpackWorld(packed, names)) === packed);
}
for (const r of [native, browser]) {
  yardDispatch(r, readCrew().names, 41);
  yardDispatch(r, roster(100), 88);
  denDispatch(r, 64);
  denDispatch(r, 100);
  firstFlood(r);
  partyOrder(r);
  loadedReturn(r);
  dispatch(r);
  for (const size of [64, 100])
    for (const destination of [0, 1, 2]) crowdedTrail(r, destination, size);
  crossing(r);
}
owner();
shortQueue();
wideQuay(100);
if (process.env.IDLIN_LONG === "1") {
  for (const size of [1, 15, 20, 21, 32, 48, 64]) {
    voyage(size, size, 2);
    if (size > 1) voyage(size, Math.min(20, size - 1), 2);
  }
  voyage(64, 15, 1);
  wideQuay(64);
  voyage(100, 100, 2);
  voyage(100, 64, 1);
} else voyage(64, 20, 1);
