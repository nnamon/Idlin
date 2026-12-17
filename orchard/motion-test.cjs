const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const { roadMotion, treadPose, treadLength } = vm.runInNewContext(
  fs.readFileSync(__dirname + "/motion.js", "utf8") + "\n({roadMotion,treadPose,treadLength})",
);
const start = roadMotion(0, 1),
  stop = roadMotion(1, 1);
assert.equal(start.miles, 0);
assert.equal(stop.miles, 3920);
assert.equal(stop.odometer, roadMotion(0, 2).odometer);
assert.equal(roadMotion(0.5, 1).miles, 1960);
for (const t of [0.01, 0.1, 0.2, 0.5, 0.8, 0.9, 0.99]) {
  const rate = (roadMotion(t + 1e-6, 1).miles - roadMotion(t - 1e-6, 1).miles) / 2e-6;
  assert(Math.abs(rate - 4900 * roadMotion(t, 1).speed) < 1e-5);
}
for (const pose of [start, stop]) assert(pose.speed === 0 && pose.pitch === 0 && pose.heave === 0);
assert(roadMotion(0.1, 1).pitch < -0.002);
assert(roadMotion(0.9, 1).pitch > 0.002);
let previous = start,
  contacts = 0;
for (let i = 1; i <= 430 * 6; i++) {
  const pose = roadMotion(i / (430 * 6), 1);
  const step = pose.miles - previous.miles;
  assert(step > 0 && step <= 3920 / (430 * 6 * 0.8) + 1e-9);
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
