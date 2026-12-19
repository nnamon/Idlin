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
  for (const phase of ["landing", "boarding", "travel", "unloading"])
    for (const crew of [[], [{ school: "storm", progress: 20 }]]) {
      assert.equal(r.stepMillis({ phase, crew }), 100);
    }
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
          assert.equal(copy.playedMillis(), 100);
          resumedSetup = true;
        }
        const ms = 100;
        if (!town.open) floodAt = undefined;
        if (stage === "landing" && town.open) {
          floodAt ??= total + town.open * 100;
          assert.equal(total + require("./deck.ts").floodMillis(town), floodAt);
          if (town.duration - town.open === 15) {
            const copy = localClock(names, live.snapshot(), null, undefined, true);
            copy.step();
            assert.equal(copy.playedMillis(), 100);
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
      assert.deepEqual([...periods], [100]);
      if (stage === "travel") {
        assert.equal(total - start, 43000);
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
