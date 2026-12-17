const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const runtime = require("./runtime.cjs");
const { wardStart } = require("./ward.ts");
const played = [];
const document = { hidden: false };
let seconds = 0;
class AudioContext {
  sampleRate = 44100;
  state = "running";
  get currentTime() {
    return seconds;
  }
  resume() {}
  close() {
    this.state = "closed";
  }
  createBuffer(_channels, count) {
    const data = new Float32Array(count);
    return { getChannelData: () => data };
  }
  createBufferSource() {
    return {
      connect() {},
      start() {
        played.push(this.buffer);
      },
    };
  }
}
const api = vm.runInNewContext(
  fs.readFileSync(__dirname + "/sound.js", "utf8") +
    "\n({toggleSound,voyageSound,musketReport,get buffers(){return sounds}})",
  { AudioContext, document, wardStart },
);
const town = runtime.valley(require("./crew.cjs").readCrew().names, true);
town.voyage = true;
api.voyageSound(town);
assert.equal(api.buffers, undefined);
api.toggleSound();
const buffers = api.buffers;
for (const buffer of Object.values(buffers)) {
  const samples = buffer.getChannelData(0);
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  assert(peak > 0.025 && peak < 0.8);
}
while (town.tick < 10000) {
  const field = town.expedition ?? town;
  seconds = town.tick / 10;
  api.voyageSound(field);
  const count = played.length;
  api.voyageSound(field);
  assert.equal(played.length, count);
  if (town.expedition?.tick === wardStart) break;
  runtime.stepVoyage(town);
}
assert(played.includes(buffers.hit));
assert(played.includes(buffers.drop));
assert.equal(played.at(-1), buffers.horn);
assert.equal(played.filter((b) => b === buffers.horn).length, 1);
// A skipped frame may contain several hits. Play a single cue for the interval.
api.voyageSound({ tick: 10, packs: [] });
seconds += 1;
const count = played.length;
const pack = {
  contacts: [
    { at: 11, damage: 2 },
    { at: 12, damage: 3 },
  ],
};
api.voyageSound({ tick: 13, packs: [pack] });
pack.contacts.push({ at: 14, damage: 2 });
seconds += 0.1;
api.voyageSound({ tick: 14, packs: [pack] });
assert.deepEqual(played.slice(count), [buffers.hit]);
const before = played.length;
function frame(tick) {
  seconds += 1;
  api.voyageSound({
    tick,
    packs: [
      {
        contacts: [
          { at: tick, damage: 2 },
          { at: tick, serial: 1 },
        ],
      },
    ],
  });
}
frame(100);
frame(120);
frame(80);
document.hidden = true;
frame(81);
document.hidden = false;
frame(81);
assert.equal(played.length, before);
frame(82);
assert.deepEqual(played.slice(before), [buffers.drop]);
api.musketReport(82);
api.musketReport(82);
api.musketReport(83);
assert.equal(played.length, before + 2);
api.toggleSound();
frame(83);
api.musketReport(84);
assert.equal(played.length, before + 2);
console.log("Voyage audio, loot priority, shield warning, skipped frames and mute passed");
