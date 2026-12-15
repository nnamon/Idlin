const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { readCrew } = require("./crew.cjs");
const { openClock, openVoyage, localClock } = require("./clock.cjs");
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "orchard-crew-"));
const file = path.join(folder, "save.json"),
  config = path.join(folder, "crew.json");
const citizens = Array.from({ length: 15 }, (_, i) => ({ id: "local:" + i, name: "Reed_" + i }));
const write = (list, streamer = "local:0") =>
  fs.writeFileSync(config, JSON.stringify({ streamer, citizens: list }));
const send = (events) =>
  spawnSync(
    process.execPath,
    [path.join(__dirname, "owner.cjs"), file, "--voyage", "--frames", "--crew", config],
    {
      encoding: "utf8",
      input: events.map((event) => JSON.stringify(event)).join("\n") + "\n",
      timeout: 8000,
    },
  );
try {
  for (const list of [
    [],
    [...citizens, { id: "16", name: "Pip" }],
    [citizens[0], citizens[0]],
    [citizens[0], { id: "other", name: "reed_0" }],
    [{ id: "bad id", name: "xx" }],
    [{ id: "local:0", name: "bad name" }],
    [citizens[1]],
  ]) {
    write(list);
    assert.throws(() => readCrew(config));
  }
  let visits = 0;
  for (let n = 1; n <= 15; n++) {
    write(citizens.slice(0, n));
    const { names } = readCrew(config);
    const owner = localClock(names, null, null, undefined, true);
    let saved;
    for (let tick = 1; tick < 12000; tick++) {
      owner.step();
      if (tick % 250 === 0 && !saved && JSON.parse(owner.snapshot())[0].expedition) {
        saved = localClock(names, owner.snapshot(), null, undefined, true);
        visits++;
      } else saved?.step();
    }
    assert.ok(saved && saved.snapshot() === owner.snapshot(), "Voyage restart failed for " + n);
  }
  write(citizens);
  const { names, binding } = readCrew(config);
  // A legacy owner knows only the fingerprint. First upgrade needs the original names.
  const legacy = openVoyage(names, file, undefined, binding);
  legacy.checkpoint();
  const original = fs.readFileSync(file);
  const swapped = citizens.map((person, i) => ({
    ...person,
    name: i === 0 ? "Reed_2" : i === 2 ? "Reed_0" : person.name,
  }));
  write(swapped);
  assert.notEqual(send([]).status, 0);
  assert.deepEqual(fs.readFileSync(file), original);
  write(citizens);
  fs.writeFileSync(file + ".v1", "earlier backup");
  assert.notEqual(send([]).status, 0);
  assert.equal(fs.readFileSync(file + ".v1", "utf8"), "earlier backup");
  assert.deepEqual(fs.readFileSync(file), original);
  fs.renameSync(file + ".v1", file + ".earlier");
  const order = {
    type: "message",
    id: "order-1",
    account: "local:2",
    login: "reed_0",
    display: "Reed_0",
    role: "streamer",
    text: "!trail",
    emotes: [],
  };
  const result = send([
    { sender: "Reed_0", message: "!trail" },
    { senderId: "unknown", message: "!trail" },
    { ...order, account: "unknown", senderId: "local:0", message: "!trail" },
    { ...order, type: "delete", senderId: "local:0", message: "!trail" },
    order,
    order,
  ]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stderr.trim().split("\n"), [
    "rejected",
    "rejected",
    "rejected",
    "rejected",
    "accepted",
    "rejected",
  ]);
  assert.ok(!result.stdout.includes("local:2") && !result.stdout.includes(binding));
  assert.deepEqual(fs.readFileSync(file + ".v1"), original);
  const upgraded = fs.readFileSync(file);
  const envelope = JSON.parse(upgraded);
  assert.equal(envelope.version, 2);
  for (const broken of [
    { ...envelope, version: 3 },
    { ...envelope, version: undefined },
    { ...envelope, keys: envelope.keys.slice().reverse() },
    { ...envelope, keys: [] },
  ]) {
    const bytes = JSON.stringify(broken);
    fs.writeFileSync(file, bytes);
    assert.notEqual(send([]).status, 0);
    assert.equal(fs.readFileSync(file, "utf8"), bytes);
  }
  fs.writeFileSync(file, upgraded);
  write([...citizens].reverse());
  assert.equal(readCrew(config).binding, binding);
  assert.equal(send([{ senderId: "local:2", message: "!kit" }]).status, 0);
  const open = () => openVoyage(names, file, undefined, readCrew(config));
  const owner = open();
  const crew = JSON.parse(owner.snapshot()).filter((row) => row && row.look && row.name);
  assert.deepEqual(
    crew.filter((m) => m.destination === 0).map((m) => m.name),
    ["Reed_2"],
  );
  assert.throws(() => openClock(names, file, undefined, true), /crew file/);
  const before = fs.readFileSync(file);
  for (const [list, streamer] of [
    [citizens, "local:2"],
    [[...citizens.slice(0, 14), { id: "other", name: "Reed_14" }], "local:0"],
  ]) {
    write(list, streamer);
    assert.notEqual(send([]).status, 0);
    assert.deepEqual(fs.readFileSync(file), before);
  }
  write(citizens);
  let now = JSON.parse(owner.snapshot())[0].tick;
  while (now++ < 2900) owner.step();
  owner.stop();
  write(swapped.slice().reverse());
  const renamed = open();
  const control = localClock(names, owner.snapshot(), null, undefined, true);
  assert.equal(renamed.snapshot(), owner.snapshot());
  assert.equal(new Map(renamed.labels).get("Reed_2"), "Reed_0");
  assert.ok(renamed.chat("Reed_0", "!gather Bog oak"));
  assert.ok(control.chat("Reed_2", "!gather Bog oak"));
  assert.notEqual(renamed.snapshot(), owner.snapshot());
  assert.equal(renamed.snapshot(), control.snapshot());
  for (let i = 0; i < 100; i++) {
    renamed.step();
    control.step();
  }
  assert.equal(renamed.snapshot(), control.snapshot());
  const vote = send([
    { senderId: "local:1", sender: "Reed_0", message: "!lens" },
    { ...order, text: "!lens" },
    { ...order, account: "local:0", role: "viewer", text: "!lens" },
    { ...order, account: "local:0", text: "!lens" },
  ]);
  assert.deepEqual(vote.stderr.trim().split("\n"), [
    "rejected",
    "rejected",
    "accepted",
    "rejected",
  ]);
  assert.equal(
    JSON.parse(open().snapshot()).some((row) => row?.lens === true),
    true,
  );
  console.log("Crew sizes resumed in Basin", visits, "and account binding preserved");
} finally {
  fs.rmSync(folder, { recursive: true, force: true });
}
