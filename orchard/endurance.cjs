// Exercise the owner without a renderer. A second owner restarts from the
// last checked snapshot while the control keeps all its original references.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { localClock } = require("./clock.cjs");
const names = fs
  .readFileSync("content/chat/crowd-15.txt", "utf8")
  .split("\n")
  .filter((line) => line.startsWith("names "))
  .flatMap((line) => line.trim().split(/\s+/).slice(1));
const open = (saved) => localClock(names, saved, null, undefined, true);
const control = open();
let restarted = open();
const hours = process.env.IDLIN_LONG === "1" ? 8 : 1;
const phases = new Set(),
  regions = new Set();
let lastArrival = 0,
  journey = 0,
  peakBytes = 0,
  checks = 0,
  detours = 0;
for (let tick = 1; tick <= 36000 * hours; tick++) {
  if (tick > 1) {
    control.step();
    restarted.step();
  }
  if (tick % 997 === 0) {
    const sender = names[Math.floor(tick / 997) % names.length];
    for (const message of ["!trail", "!bow", "!gather Opal", "!push"]) {
      assert.equal(restarted.chat(sender, message), control.chat(sender, message));
    }
  }
  if (tick % 401 && tick !== 36000 * hours) continue;
  const expected = control.snapshot();
  const actual = restarted.snapshot();
  assert.ok(actual === expected, "Restart diverged at tick " + tick);
  const records = JSON.parse(actual),
    town = records[0];
  assert.equal(town.tick, tick);
  const roster = records[town.crew[0]];
  assert.equal(roster.length, names.length);
  for (const [id] of roster) {
    assert.ok(Number.isSafeInteger(records[id].identity));
    assert.ok(!Object.hasOwn(records[id], "skill"));
  }
  for (const amount of [town.iron, town.fuel, town.parts, town.oil, town.glass]) {
    assert.ok(Number.isSafeInteger(amount) && amount >= 0, "Invalid city stock at " + tick);
  }
  phases.add(town.expedition ? "Basin" : town.phase);
  if (town.journeys !== journey) {
    lastArrival = tick;
    journey = town.journeys;
  }
  assert.ok(tick - lastArrival < 6500, "Travel stalled at " + tick);
  if (town.phase === "landing") regions.add(town.journeys % 6);
  if (town.expedition) detours = Math.max(detours, 1 + Math.floor(town.journeys / 6));
  peakBytes = Math.max(peakBytes, Buffer.byteLength(actual));
  restarted = open(actual);
  checks++;
}
assert.equal(regions.size, 6);
assert.ok(detours >= 2);
assert.ok(
  ["landing", "travel", "Basin", "boarding", "unloading"].every((phase) => phases.has(phase)),
);
console.log({ hours, checks, journey, detours, peakBytes });
