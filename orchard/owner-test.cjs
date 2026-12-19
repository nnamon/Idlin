const { spawnSync } = require("node:child_process");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const { localClock, openVoyage } = require("./clock.cjs");
const unpack = require("./runtime.cjs").unpackWorld;
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "orchard-input-"));
const file = path.join(folder, "crew.json");
const names = fs
  .readFileSync("content/chat/crowd-15.txt", "utf8")
  .split("\n")
  .filter((line) => line.startsWith("names "))
  .flatMap((line) => line.split(" ").slice(1));
function send(...lines) {
  const result = spawnSync(
    process.execPath,
    [path.join(__dirname, "owner.cjs"), file, "--voyage", "--frames"],
    { input: lines.join("\n") + "\n", encoding: "utf8", timeout: 8000 },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.ok(JSON.parse(result.stdout.split("\n")[0]).town.voyage);
  return result.stderr.trim().split("\n");
}
const event = (sender, message) => JSON.stringify({ sender, message });
function checkCadence() {
  const { mock } = require("node:test");
  const r = require("./runtime.cjs");
  const town = r.valley(names, true);
  town.voyage = true;
  const setup = { phase: "landing", packs: [{ waiting: true }] };
  const repeat = { phase: "landing", duration: 470, open: 0, crew: [{ role: 5, progress: 0 }] };
  assert.equal(r.stepMillis(repeat), 20);
  for (const active of [{ progress: 1 }, { fighting: true }, { winding: true }])
    assert.equal(
      r.stepMillis({ ...repeat, crew: [...repeat.crew, { role: 6, progress: 0, ...active }] }),
      100,
    );
  assert.equal(r.stepMillis(setup), 20);
  assert.equal(r.stepMillis({ ...setup, ferry: {} }), 100);
  assert.equal(r.stepMillis({ phase: "boarding", ferry: {} }), 32);
  assert.equal(r.stepMillis({ ...setup, earlyIce: 1 }), 100);
  assert.equal(r.stepMillis({ ...setup, open: 1 }), 100);
  assert.equal(r.stepMillis({ ...setup, boar: { group: [{ work: { engaged: true } }] } }), 100);
  assert.equal(r.stepMillis({ phase: "unloading", expedition: {} }), 100);
  for (const count of [1, 5, 64, 100]) {
    const trip = r.valley(
      Array.from({ length: count }, (_, i) => "Demo" + (i + 1)),
      true,
    );
    trip.voyage = true;
    let crossing = 0;
    while (!trip.crew.some((m) => m.fighting) && trip.tick < 1200) {
      if (r.stepMillis(trip) === 40) crossing++;
      r.stepVoyage(trip);
    }
    assert.equal(crossing, 100);
    assert(trip.crew.some((m) => m.fighting));
    assert.equal(r.stepMillis(trip), 100);
  }
  const deck = require("./deck.ts");
  const quay = r.valley(names, true);
  quay.voyage = true;
  while (quay.tick < 6087) r.stepVoyage(quay);
  assert.equal(r.stepMillis(quay), 100);
  r.stepVoyage(quay);
  assert.equal(quay.open, 94);
  assert.equal(r.stepMillis(quay), 32);
  for (const change of [
    { open: 360 },
    { drive: 0 },
    { ferry: {} },
    { expedition: {} },
    { earlyIce: 1 },
    { boar: { group: [{ work: { engaged: true } }] } },
  ])
    assert.equal(r.stepMillis({ ...quay, ...change }), 100);
  assert.equal(r.stepMillis({ ...quay, open: 359 }), 32);
  const scout = quay.crew.find((m) => m.role >= 5);
  for (const key of ["load", "returnRoad", "work", "rescue", "progress", "fighting", "winding"]) {
    const crew = quay.crew.map((m) => (m === scout ? { ...m, [key]: 1 } : m));
    assert.equal(r.stepMillis({ ...quay, crew }), 100, key);
  }
  const restored = localClock(names, r.packWorld(quay), null, undefined, true);
  const before = restored.playedMillis();
  for (let i = 0; i < 94; i++) {
    assert.equal(r.floodRisk(quay).crew.length, 0);
    assert.equal(r.stepMillis(quay), 32);
    restored.step();
    r.stepVoyage(quay);
  }
  assert.equal(quay.phase, "boarding");
  assert.equal(restored.playedMillis() - before, 94 * 32);
  assert.equal(restored.snapshot() === r.packWorld(quay), true);
  const lift = { phase: "landing", journeys: 2, raises: 3, open: 470, duration: 470 };
  for (const winchDrum of ["stored", "installed"]) {
    const steps = winchDrum === "installed" ? 20 : 30;
    const deadline = 47000 - steps * 60;
    for (let i = 0; i <= steps; i++) {
      const frame = { ...lift, winchDrum, open: 470 - i };
      assert.equal(r.stepMillis(frame), i < steps ? 40 : 100);
      assert.equal(deck.floodMillis(frame) + 40 * i, deadline);
    }
  }
  assert.equal(r.stepMillis({ ...lift, journeys: 3 }), 100);
  const ice = { phase: "landing", earlyIce: 400, tick: 459 };
  assert.equal(r.stepMillis(ice), 40);
  assert.equal(r.stepMillis({ ...ice, tick: 460 }), 100);
  assert.equal(r.stepMillis({ ...ice, crew: [{ fighting: true }] }), 100);
  assert.equal(r.stepMillis({ ...ice, ferry: {} }), 100);
  const live = localClock(names, null, null, undefined, true);
  r.stepVoyage(town);
  mock.timers.enable({ apis: ["setInterval"] });
  try {
    live.start();
    live.start();
    let total = 0;
    let floodAt;
    let resumedSetup = false;
    for (const stage of ["landing", "boarding", "field", "travel", "unloading"]) {
      const phase = () => (town.expedition ? "field" : town.phase);
      assert.equal(phase(), stage);
      const periods = new Set();
      const start = total;
      let restart;
      while (phase() === stage && town.tick < 8000) {
        if (stage === "travel" && town.travel === 215) {
          restart = localClock(names, live.snapshot(), null, undefined, true);
          restart.start();
        }
        if (stage === "travel" && town.travel === 429) {
          assert(live.chat(names[0], "!trail"));
          assert(restart.chat(names[0], "!trail"));
          assert(r.issueOrder(town, names[0], "trail"));
        }
        const between =
          stage === "landing" &&
          town.raises === 1 &&
          !town.open &&
          !town.ferry &&
          town.crew
            .filter((m) => m.role >= 5)
            .every((m) => !m.progress && !m.winding && !m.fighting);
        if (between && !resumedSetup) {
          const copy = localClock(names, live.snapshot(), null, undefined, true);
          copy.step();
          assert.equal(copy.playedMillis(), 20);
          resumedSetup = true;
        }
        const ms =
          stage === "landing"
            ? town.packs[0].waiting || between
              ? 20
              : town.open && town.duration - town.open < (town.raises === 1 ? 100 : 30)
                ? 40
                : 100
            : {
                boarding: town.ferry
                  ? 32
                  : town.crew.some((m) => m.role < 2 && m.progress > 0)
                    ? 18
                    : 24,
                field: 100,
                travel: 24,
                unloading: 24,
              }[stage];
        if (!town.open) floodAt = undefined;
        if (stage === "landing" && town.open) {
          floodAt ??= total + town.open * 100 - (town.raises === 1 ? 6000 : 1800);
          assert.equal(total + require("./deck.ts").floodMillis(town), floodAt);
          if (town.duration - town.open === 15) {
            const copy = localClock(names, live.snapshot(), null, undefined, true);
            copy.step();
            assert.equal(copy.playedMillis(), 40);
          }
        }
        periods.add(ms);
        mock.timers.tick(ms - 1);
        assert.equal(live.currentTick(), town.tick);
        mock.timers.tick(1);
        r.stepVoyage(town);
        total += ms;
        assert.equal(live.currentTick(), town.tick);
      }
      if (stage === "landing") assert.deepEqual([...periods], [20, 40, 100]);
      if (stage === "boarding") {
        assert.deepEqual([...periods], [32, 18, 24]);
        // 150 rescue steps, 162 finishing the haul and 166 on deck.
        assert.equal(total - start, 11700);
      }
      if (stage === "travel") {
        assert.equal(total - start, 10320);
        restart.stop();
        assert.equal(restart.snapshot(), live.snapshot());
      }
      assert.equal(live.playedMillis(), total);
      assert.equal(live.snapshot(), r.packWorld(town));
    }
    assert(resumedSetup);
    assert.equal(town.phase, "landing");
    live.stop();
    mock.timers.tick(500);
    assert.equal(live.currentTick(), town.tick);
  } finally {
    mock.timers.reset();
  }
}
try {
  checkCadence();
  const owner = openVoyage(names, file);
  for (let i = 1; i < 2284; i++) owner.step();
  assert.deepEqual(
    send(
      "bad json",
      "null",
      event("unknown", "!recall"),
      event("LuckyLuka_", "!bow"),
      event("LuckyLuka_", "!gather Bog oak"),
    ),
    ["rejected", "rejected", "rejected", "accepted", "accepted"],
  );

  const saved = openVoyage(names, file);
  const crew = unpack(saved.snapshot(), names, [], true).expedition.crew;
  assert.deepEqual(
    [crew[0].name, crew[0].style, crew[0].site.name],
    ["LuckyLuka_", "Bow", "Bog oak"],
  );
  assert.equal(crew[1].style, "Sword");
  const at = JSON.parse(saved.snapshot()).town.tick;
  for (let i = at; i < 4100; i++) saved.step();
  saved.stop();
  assert.deepEqual(send(event("LuckyLuka_", "!lens"), event("joshyboy88", "!lens")), [
    "rejected",
    "accepted",
  ]);
  assert.ok(unpack(openVoyage(names, file).snapshot(), names, [], true).expedition.siege.lens);
  const later = openVoyage(names, file);
  for (let i = JSON.parse(later.snapshot()).town.tick; i < 4935; i++) later.step();
  later.stop();
  assert.equal(unpack(later.snapshot(), names, [], true).stores.Pears, undefined);
  assert.deepEqual(send(event("dunkmaster3000", "!cordial")), ["rejected"]);
  const pantry = path.join(folder, "pantry.json");
  const normal = openVoyage(names, pantry);
  for (let i = 1; i < 4935; i++) normal.step();
  assert.ok(normal.chat("dunkmaster3000", "!cordial"));
  normal.stop();
  const placed = unpack(openVoyage(names, pantry).snapshot(), names, [], true);
  assert.equal(placed.crew.find((m) => m.bottling)?.bottling.name, "dunkmaster3000");
  const resumed = openVoyage(names, file);
  for (let i = JSON.parse(resumed.snapshot()).town.tick; i < 14700; i++) resumed.step();
  resumed.stop();
  assert.deepEqual(send(event("LuckyLuka_", "!flywheel"), event("joshyboy88", "!flywheel")), [
    "rejected",
    "accepted",
  ]);
  assert.equal(
    unpack(openVoyage(names, file).snapshot(), names, [], true).expedition.siege.ordered,
    true,
  );
  const city = openVoyage(names, file);
  assert.match(city.cityHelp(), /!flywheel queued/);
  assert(city.flywheel());
  assert.equal(city.cityHelp("!flywheel", true), "Flywheel cancelled.");
  assert(city.flywheel());
  const start = city.currentTick() - unpack(city.snapshot(), names, [], true).expedition.tick;
  while (city.currentTick() < start + 1929) city.step();
  assert.match(city.cityHelp(), /1s left.*!flywheel queued/s);
  city.step();
  assert(!city.flywheel());
  assert.match(city.cityHelp(), /orders closed.*Flywheel II.*Tin \d+\/12/s);
  city.stop();
  console.log("Owner input, restart, site orders and streamer lens passed");
} finally {
  fs.rmSync(folder, { recursive: true, force: true });
}
