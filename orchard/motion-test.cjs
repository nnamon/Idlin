const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const {
  pitStroke,
  roadMotion,
  treadPose,
  treadLength,
  groundSpans,
  groundMix,
  countryCamera,
  outskirts,
} = vm.runInNewContext(
  fs.readFileSync(__dirname + "/motion.js", "utf8") +
    "\n({pitStroke,roadMotion,treadPose,treadLength,groundSpans,groundMix,countryCamera,outskirts})",
);
const start = roadMotion(0, 1),
  stop = roadMotion(1, 1);
assert.equal(start.miles, 0);
assert.equal(stop.miles, 2940);
// The shorter route preserves the old ground speed in real time.
assert.equal(stop.miles * 32, 3920 * require("./deck.ts").stepMillis({ phase: "travel" }));
assert.equal(stop.odometer, roadMotion(0, 2).odometer);
assert.equal(roadMotion(0.5, 1).miles, 1470);
for (const t of [0.01, 0.1, 0.2, 0.5, 0.8, 0.9, 0.99]) {
  const rate = (roadMotion(t + 1e-6, 1).miles - roadMotion(t - 1e-6, 1).miles) / 2e-6;
  assert(Math.abs(rate - (2940 / 0.8) * roadMotion(t, 1).speed) < 1e-5);
}
for (const pose of [start, stop]) assert(pose.speed === 0 && pose.pitch === 0 && pose.heave === 0);
assert(roadMotion(0.1, 1).pitch < -0.002);
assert(roadMotion(0.9, 1).pitch > 0.002);
assert.equal(groundMix(groundSpans[0] + 3840), 1);
assert.equal(groundMix(groundSpans[1]), 0);
assert.equal(groundMix(groundSpans[1] + 280), 0.5);
assert.equal(outskirts(0, 0, 1920).opacity, 1);
assert.equal(outskirts(1470, 1300, 2500).opacity, 0);
assert.equal(outskirts(2940, 2940, 4860).opacity, 1);
let previous = start,
  contacts = 0;
for (let i = 1; i <= 430 * 6; i++) {
  const pose = roadMotion(i / (430 * 6), 1);
  const m = pose.miles;
  const { west, east } = countryCamera(m);
  const bank = outskirts(m, west, east);
  if (bank.opacity > 0) {
    assert(bank.left <= west + 1e-6 && bank.left + 1920 >= east - 1e-6, "Exposed bank edge");
  }
  assert(west >= groundSpans[0] + 560 && east <= groundSpans[1] + 3840);

  const step = pose.miles - previous.miles;
  assert(step > 0 && step <= 2940 / (430 * 6 * 0.8) + 1e-9);
  assert(Math.abs(pose.pitch - previous.pitch) < 0.00004);
  assert(Math.abs(pose.heave - previous.heave) < 0.04);
  for (let j = 0; j < 52; j++) {
    const along = (pose.odometer + (j * treadLength) / 52) % treadLength;
    const [x, y] = treadPose(along),
      [prior, level] = treadPose((along - step + treadLength) % treadLength);
    if (y === 35 && level === 35) {
      assert(Math.abs(x - prior + step) < 1e-9);
      contacts++;
    }
  }
  previous = pose;
}
assert(contacts > 34000);
console.log("Rolling contact samples", contacts);

const miner = { role: 1, direction: 1, road: { length: 75 }, progress: 75, hold: 22 };
assert.equal(pitStroke([miner], 0), 0);
assert.equal(pitStroke([{ ...miner, hold: 18 }], 1), 0.5);
assert.equal(pitStroke([{ ...miner, hold: 1 }], 1), 0);
const raised = { ...miner, hold: 11 };
for (const skip of [
  { role: 0 },
  { direction: -1 },
  { progress: 74 },
  { hold: 0 },
  { work: true },
  { transfer: true },
  { rescue: true },
]) {
  assert.equal(pitStroke([{ ...raised, ...skip }], 0), 0);
}
assert.equal(pitStroke([miner, raised], 0), 1);
assert.equal(pitStroke([raised, miner], 0), 1);
