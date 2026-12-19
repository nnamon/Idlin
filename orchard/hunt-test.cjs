const assert = require("node:assert/strict");
const fs = require("node:fs");
const { localClock } = require("./clock.cjs");
const names = fs
  .readFileSync("content/chat/crowd-15.txt", "utf8")
  .split("\n")
  .filter((line) => line.startsWith("names "))
  .flatMap((line) => line.split(" ").slice(1));
const { packWorld, unpackWorld, stepTown, hunt, issueOrder } = require("./runtime.cjs");
const clock = localClock(names);
assert.ok(clock.chat("pixel_pete", "!bow"));
assert.ok(clock.chat("quietkoala", "!musket"));
assert.ok(clock.chat("SirNapsAlot", "!briar"));
assert.equal(clock.chat("unknown", "!bow"), false);
const town = unpackWorld(clock.snapshot(), names);
const archer = town.crew.find((m) => m.name === "pixel_pete");
const pack = town.packs[0];
function advance(tick) {
  while (town.tick < tick) stepTown(town);
}
advance(722);
assert.equal(archer.road.length - archer.progress, 55);
assert.equal(issueOrder(town, archer.name, "briar"), false);
assert.equal(pack.shots[0].arrival, 725);
const saved = packWorld(town);
const resumed = unpackWorld(saved, names);
const slot = pack.shots[0].spirit;
const hp = pack.flankers[slot].health;
advance(724);
assert.equal(pack.flankers[slot].health, hp);
advance(725);
assert.equal(pack.flankers[slot].health, hp - 3);
assert.equal(archer.contact, 725);
advance(746);
assert.equal(pack.flankers[slot].fall, 745);
assert.equal(pack.health, 4);
advance(752);
const herons = town.packs[2];
const bird = herons.flankers[1];
const windup = bird.windup;
advance(753);
assert.equal(bird.hit, 753);
assert.equal(bird.windup, windup - 1 + 5);
advance(758);
assert.equal(bird.windup, windup - 1);
advance(803);
assert.equal(herons.lastHit, 803);
const charge = herons.charge;
assert.ok(charge > 0);
assert.equal(herons.rootUntil, 808);
advance(807);
assert.equal(herons.charge, charge);
advance(808);
assert.equal(herons.fall, 808);
advance(1000);
while (resumed.tick < town.tick) stepTown(resumed);
assert.equal(packWorld(resumed), packWorld(town));
assert.ok(archer.xp.hunting > 0);
for (const switched of [false, true]) {
  const world = unpackWorld(saved, names);
  const hunter = world.crew[archer.index],
    herd = world.packs[0];
  herd.charge = 1;
  herd.target = hunter;
  if (switched) {
    herd.rank = 1;
    herd.entry = world.tick;
  }
  while (world.tick < 725) {
    world.tick++;
    hunt(world, herd, 0);
  }
  assert.ok(hunter.stun);
  assert.equal(herd.flankers[slot].health, hp - (switched ? 0 : 3));
  assert.equal(hunter.xp.hunting ?? 0, switched ? 0 : 12);
}
console.log("Hunt orders, delayed hits, stagger, rank change and reload passed");
if (process.env.IDLIN_LONG === "1") {
  for (const size of [1, 2, 5, 8, 15, 20]) {
    for (const style of ["sword", "bow", "musket", "briar"]) {
      const roster = names
        .concat(["AshRiver", "BirchBark", "Cedar_9", "Dovetail", "Eider"])
        .slice(0, size);
      const owner = localClock(roster);
      for (const name of roster) assert.ok(owner.chat(name, "!" + style));
      const run = unpackWorld(owner.snapshot(), roster);
      let hits = 0;
      while (run.tick < 12000) {
        stepTown(run);
        for (const party of run.packs) if (party.lastHit === run.tick) hits++;
      }
      assert.ok(hits > 0 && run.journeys >= 2, style + " crew " + size);
      console.log(size, style, run.journeys, hits);
    }
  }
}
