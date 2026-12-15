const { spawnSync } = require("node:child_process");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const { openVoyage } = require("./clock.cjs");
const unpack = Function(
  ["world", "orders", "save", "siege", "art/beds", "basin", "voyage"]
    .map((id) => fs.readFileSync(path.join(__dirname, id + ".js"), "utf8"))
    .join("\n") + ";return unpackWorld",
)();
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
  assert.ok(JSON.parse(result.stdout.split("\n")[0])[0].voyage);
  return result.stderr.trim().split("\n");
}
const event = (sender, message) => JSON.stringify({ sender, message });
try {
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
  const crew = unpack(saved.snapshot(), names).expedition.crew;
  assert.deepEqual(
    [crew[0].name, crew[0].style, crew[0].site.name],
    ["LuckyLuka_", "Bow", "Bog oak"],
  );
  assert.equal(crew[1].style, "Sword");
  const at = JSON.parse(saved.snapshot())[0].tick;
  for (let i = at; i < 4100; i++) saved.step();
  saved.stop();
  assert.deepEqual(send(event("LuckyLuka_", "!lens"), event("joshyboy88", "!lens")), [
    "rejected",
    "accepted",
  ]);
  assert.ok(unpack(openVoyage(names, file).snapshot(), names).expedition.siege.lens);
  const later = openVoyage(names, file);
  for (let i = JSON.parse(later.snapshot())[0].tick; i < 4935; i++) later.step();
  later.stop();
  assert.equal(unpack(later.snapshot(), names).stores.Pears, undefined);
  assert.deepEqual(send(event("dunkmaster3000", "!cordial")), ["rejected"]);
  const pantry = path.join(folder, "pantry.json");
  const normal = openVoyage(names, pantry);
  for (let i = 1; i < 4935; i++) normal.step();
  assert.ok(normal.chat("dunkmaster3000", "!cordial"));
  normal.stop();
  const placed = unpack(openVoyage(names, pantry).snapshot(), names);
  assert.equal(placed.crew.find((m) => m.bottling)?.bottling.name, "dunkmaster3000");
  const resumed = openVoyage(names, file);
  for (let i = JSON.parse(resumed.snapshot())[0].tick; i < 14500; i++) resumed.step();
  resumed.stop();
  assert.deepEqual(send(event("LuckyLuka_", "!flywheel"), event("joshyboy88", "!flywheel")), [
    "rejected",
    "accepted",
  ]);
  assert.equal(unpack(openVoyage(names, file).snapshot(), names).expedition.siege.ordered, true);
  console.log("Owner input, restart, site orders and streamer lens passed");
} finally {
  fs.rmSync(folder, { recursive: true, force: true });
}
