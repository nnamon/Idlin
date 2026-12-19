const fs = require("fs");
const assert = require("node:assert/strict");
const viewers = fs
  .readFileSync("content/chat/crowd-15.txt", "utf8")
  .split("\n")
  .filter((line) => line.startsWith("names "))
  .flatMap((line) => line.split(" ").slice(1));
const {
  valley,
  bankJewel,
  stepTown,
  assignments,
  shorePoint,
  shelf,
  bankPoint,
  position,
  distance,
  hunt,
  fitGlass,
  winterDrive,
  resolveDrive,
  floodRisk,
  launch,
  issueOrder,
  smallRoute,
  bellPath,
  trailPace,
  footingNote,
} = require("./runtime.cjs");
{
  const town = valley(viewers.slice(0, 3));
  town.journeys = 4;
  assignments(town);
  for (const [role, start, end] of [
    [5, [1008, 94], [937, -45]],
    [7, [383, 672], [338, 611]],
  ]) {
    const path = smallRoute(town, town.crew[0], role);
    assert.ok(distance(position(path, path.stairStart), start) < 0.01);
    assert.ok(distance(position(path, path.stairEnd), end) < 0.01);
  }
}
for (const fitted of [true, false]) {
  const town = valley(viewers, true);
  while (town.tick < 7900) stepTown(town);
  const pair = town.crew.filter((m) => m.role === 7);
  const leader = pair.find((m) => m.grip);
  const follower = pair.find((m) => !m.grip);
  leader.grip = fitted;
  const crossings = new Set();
  while (town.tick < 8100) {
    stepTown(town);
    if (town.tick === town.packs[2].entry + 8) {
      assert(pair.every((m) => m.knock === town.tick && m.stun === 9));
    }
    const note = footingNote(town, follower);
    if (!note) continue;
    const remaining = follower.road.length - follower.progress;
    assert.equal(trailPace(town, follower, remaining), fitted ? 1 : 0.71);
    assert.equal(note, fitted ? "Steps cleared by " + leader.name : "Fallen masonry · slowed");
    crossings.add(follower.direction);
  }
  assert.deepEqual([...crossings], [1, -1]);
  assert.equal(town.packs[2].clearedAt, fitted ? 7918 : undefined);
  assert.equal(town.packs[2].fall, fitted ? 8036 : 8041);
}
for (const staffed of [true, false]) {
  const town = valley(viewers, true);
  const advance = (tick) => {
    while (town.tick < tick) stepTown(town);
  };
  advance(2283);
  if (!staffed) for (const member of town.crew) member.preference = 1;
  advance(2284);
  const job = town.freight;
  const stock = town.iron;
  assert.equal(Boolean(job.smith), staffed);
  const engineering = job.smith?.xp.engineering ?? 0;
  advance(2301);
  if (staffed) assert.equal(job.smith.xp.engineering ?? 0, engineering);
  assert.equal(job.state, staffed ? "forging" : "empty");
  assert.equal(town.iron, stock - Number(staffed));
  advance(2309);
  assert.equal(job.state, staffed ? "forged" : "empty");
  if (staffed) {
    assert.ok(!Object.hasOwn(job.smith, "skill"));
    assert.equal(job.smith.xp.engineering, engineering + 45);
    assert.ok(job.porter.work.left - job.smith.work.left >= 35);
  }
  advance(2314);
  assert.equal(job.state, "carried");
  assert.equal(town.iron, stock - 1);
  advance(2571);
  assert.equal(job.state, "fitted");
  assert.ok(town.counterweight);
}
for (const [offer, request] of [
  [true, false],
  [false, true],
  [true, true],
]) {
  const town = valley(viewers, true, true),
    maker = town.crew[10],
    client = town.crew[0];
  while (town.journeys < 4 && town.tick < 8800) stepTown(town);
  maker.lend = offer;
  client.requestFit = request;
  client.preference = 1;
  client.bootsFirst = true;
  while (town.tick < 9016) stepTown(town);
  assert.equal(!!town.commission, offer && request);
  assert.deepEqual([client.stash, client.grip, maker.stash], [0, false, 3]);
  const before = town.setGlass;
  stepTown(town);
  assert.equal(town.setGlass, before + Number(offer && request));
  assert.equal(client.grip, offer && request);
  if (offer && request) {
    assert.equal(client.creditor, maker.name);
    assert.equal(maker.stash, 2);
  }
  while (town.tick < 9624) stepTown(town);
  assert.equal(client.action, offer && request ? "Hunting" : "Crossing");
  while (town.tick < 9821) stepTown(town);
  assert.equal(maker.stash, 3);
  assert.equal(client.stash, 0);
  assert(!client.creditor && !maker.client);
  assert.equal(
    town.glass,
    town.setGlass + town.crew.reduce((sum, member) => sum + member.stash, 0),
  );
}
{
  const town = valley(viewers, true, true);
  const hunter = (name) => town.crew.find((member) => member.name === name);
  const advance = (tick) => {
    while (town.tick < tick) stepTown(town);
  };
  advance(805);
  assert.equal(hunter("SirNapsAlot").quill, 1);
  advance(996);
  assert.equal(hunter("SirNapsAlot").plume, 1);
  assert.equal(hunter("moss_and_mud").quill, 2);
  assert.ok(floodRisk(town).quills > 0);
  advance(1100);
  assert.equal(hunter("moss_and_mud").quill, 0);
  assert.ok(!hunter("moss_and_mud").plume);
  advance(8362);
  assert.equal(hunter("pixel_pete").plume, 2);
  assert.equal(hunter("pixel_pete").quill, 0);
}
{
  const town = valley(viewers, true);
  const advance = (tick) => {
    while (town.tick < tick) stepTown(town);
  };
  advance(4869);
  assert.equal(town.reelBearing, undefined);
  const beforeUnload = town.parts;
  advance(4870);
  assert.equal(town.reelBearing, "stored");
  assert.equal(town.parts, beforeUnload + 1);
  advance(5072);
  const stock = town.parts;
  advance(5073);
  assert.equal(town.parts, stock + 1);
  assert.equal(town.governor, "stored");
  advance(5660);
  assert(town.freight.driver.work.carrying);
  advance(5661);
  assert(!town.freight.driver.work.carrying && town.freight.driver.work.riveting);
  advance(5690);
  assert.equal(town.governor, "stored");
  advance(5691);
  assert.equal(town.governor, "installed");
  assert.equal(town.governorTick, town.tick);
  advance(7023);
  assert.equal(town.freight, null);
  assert.equal(town.governor, "installed");
  advance(7199);
  assert.equal(town.reelBearing, "stored");
  advance(7200);
  assert.equal(town.reelBearing, "installed");
  advance(7277);
  assert.ok(!town.colours[2]);
  advance(7278);
  assert.equal(town.colours[2].name, "quietkoala");
  assert.equal(town.colours[2].brocade, true);
  advance(9642);
  assert(!town.winchDrum);
  const fittings = town.parts;
  advance(9643);
  assert.equal(town.winchDrum, "stored");
  assert.equal(town.parts, fittings);
  advance(10433);
  assert(town.freight.drum && town.freight.driver.work.carrying);
  advance(10434);
  assert(!town.freight.driver.work.carrying && town.freight.driver.work.riveting);
  advance(10463);
  assert.equal(town.winchDrum, "stored");
  advance(10464);
  assert.equal(town.winchDrum, "installed");
  assert.equal(town.drumTick, town.tick);
  advance(11033);
  assert.equal(town.duration, town.open);
  const plain = structuredClone(town);
  delete plain.winchDrum;
  for (let elapsed = 1; elapsed <= 30; elapsed++) {
    stepTown(town);
    stepTown(plain);
    assert.equal(town.crew[11].progress > 0, elapsed >= 20);
    assert.equal(plain.crew[11].progress > 0, elapsed >= 30);
  }
}
for (const governor of [undefined, "stored", "installed"]) {
  const town = valley(viewers);
  town.counterweight = true;
  town.governor = governor;
  town.crew.find((member) => member.role === 4).salvage = true;
  const rider = town.crew.find((member) => member.role >= 5);
  rider.progress = 90;
  rider.load = 1;
  launch(town);
  assert(town.ferry.weighted);
  assert.equal(town.counterweight, governor === "installed");
}
for (const salvage of [false, true]) {
  const town = valley(viewers),
    [first, second, safe] = town.crew.filter((member) => member.role >= 5);
  town.parts = 1;
  town.crew.find((member) => member.role === 4).salvage = salvage;
  first.load = second.load = safe.load = 2;
  first.seal = {};
  second.pelt = 2;
  second.scrap = ["Reel bearing"];
  second.find = { kind: "drake", rank: 1 };
  first.progress = second.progress = 90;
  safe.progress = 62;
  const risk = floodRisk(town);
  assert.equal(risk.crew.length, 2);
  assert.equal(risk.pelts, 1);
  assert.equal(risk.scrap, 1);
  assert.equal(risk.finds, 1);
  assert.equal(risk.glass, salvage ? 1 : 3);
  launch(town);
  assert.equal(town.lost, risk.glass);
  assert.equal(second.pelt, 0);
  assert.deepEqual(second.scrap, []);
  assert.equal(second.find, null);
  assert.equal(safe.load, 2);
}
for (const ring of [false, true]) {
  const town = valley(viewers, true);
  while (town.tick < 6400) stepTown(town);
  const worker = town.crew.find((member) => member.role === 6 && member.direction > 0);
  if (ring) assert(issueOrder(town, worker.name, "tow"));
  while (town.tick < 6521) stepTown(town);
  assert(!bellPath(town));
  stepTown(town);
  assert.equal(bellPath(town), ring);
  assert.equal(worker.load, ring ? 0 : 1);
  while (town.tick < 6542) stepTown(town);
  const party = town.crew.filter((m) => m.role === 7);
  assert.equal(party.length, 2);
  const banked = [];
  for (const member of party) {
    assert.equal(member.load, 1);
    const remaining = member.road.length - member.progress;
    assert.equal(trailPace(town, member, remaining), ring ? 1 : member.grip ? 0.78 : 0.56);
    assert.equal(footingNote(town, member).includes("Bell rung by " + worker.name), ring);
  }
  while (town.tick < 6660) stepTown(town);
  const hunter = town.crew.find((member) => member.role === 5 && member.load && !member.grip);
  assert.equal(!!hunter.returnRoad, ring);
  const [left, base] = shorePoint(hunter, hunter.progress);
  if (ring) assert(left > 0 && base > 440);
  else assert(left < -100 && base < 360);
  while (town.tick < 6740) {
    stepTown(town);
    for (const member of party)
      if (member.prior && !member.progress && !member.load) banked.push(town.tick);
  }
  assert.deepEqual(banked, ring ? [6676, 6676] : [6681, 6689]);
  assert.equal(hunter.load, ring ? 0 : 1);
}
for (const region of [1, 3]) {
  const town = valley(viewers, true);
  while ((!town.boar || town.journeys !== region) && town.tick < 10000) stepTown(town);
  const beast = town.boar;
  assert.equal(beast.otter, region === 3);
  assert.equal(beast.group.length, 4);
  assert.equal(town.journeys % 2, 1);
  assert(Math.min(town.oil, town.iron) >= 3);
  while (town.tick < beast.started + 400) {
    for (const member of beast.group) {
      const job = member.work;
      if (job?.drive) assert(distance([job.left, job.level], [job.prior, job.previous]) <= 3.71);
    }
    stepTown(town);
  }
  assert(beast.fall && beast.health <= 0);
  assert.equal(beast.group.filter((member) => member.tusk).length, 2);
  for (const member of beast.group) assert(!member.work?.drive);
  const owner = beast.group.find((member) => member.tusk);
  assert.equal(owner.otterFang, region === 3);
  owner.role = 7;
  owner.fighting = true;
  owner.stun = 0;
  owner.strike = 7;
  town.crew.forEach((member) => {
    if (member !== owner) member.fighting = false;
  });
  const pack = { rank: 1, health: 100, charge: 0 };
  hunt(town, pack, 2);
  assert.equal(owner.tusk, false);
  assert.equal(owner.otterFang, false);
  const first = 100 - pack.health;
  owner.strike = 7;
  hunt(town, pack, 2);
  assert.equal(first, 6 + 100 - first - pack.health);
}
for (const interrupt of [true, false]) {
  const town = valley(viewers, true);
  town.journeys = 1;
  town.parts = town.fuel = 2;
  town.iron = 6;
  town.oil = 5;
  assignments(town);
  winterDrive(town);
  assert(!town.boar);
  assert.equal(town.iron, 6);
  town.oil++;
  winterDrive(town);
  assert.deepEqual([town.oil, town.iron], [3, 3]);
  const beast = town.boar,
    [target, partner] = beast.group;
  target.work.engaged = partner.work.engaged = true;
  town.tick = beast.next;
  resolveDrive(town);
  assert.equal(beast.target, target);
  town.tick = beast.impact - 1;
  partner.strike = interrupt ? 7 : 0;
  resolveDrive(town);
  town.tick++;
  resolveDrive(town);
  assert.equal(!!target.stun, !interrupt);
  assert.equal(beast.breakAt === town.tick - 1, interrupt);
}
for (const interrupt of [false, true]) {
  const town = valley(viewers);
  town.journeys = 3;
  town.tick = 200;
  const [hunter, partner] = town.crew.filter((member) => member.role === 7);
  Object.assign(hunter, { fighting: true, strike: 2 });
  Object.assign(partner, { fighting: true, strike: interrupt ? 7 : 0 });
  // This fixture starts after the escorts fall.
  delete town.packs[2].flankers;
  const pack = Object.assign(town.packs[2], { guard: "veil", rank: 1, charge: 3, target: hunter });
  for (let step = 0; step < 3; step++) {
    hunt(town, pack, 2);
    town.tick++;
  }
  if (interrupt) {
    assert.equal(pack.broken, 200);
    assert.equal(pack.interruptedCharge, 2);
    assert.equal(pack.landing, undefined);
    assert.equal(hunter.chilled, undefined);
  } else {
    assert.deepEqual(pack.landing, shorePoint(hunter, hunter.progress));
    assert.equal(hunter.chilled, 202);
    assert.equal(hunter.stun, 13);
    partner.strike = 7;
    pack.health = 1;
    hunt(town, pack, 2);
    assert(pack.spent && hunter.stun === 12 && hunter.chilled === hunter.knock);
  }
}
for (const [winter, grip, mantle, ticks] of [
  [true, false, 0, 9],
  [true, true, 0, 5],
  [false, true, 0, 9],
  [true, false, 1, 7],
  [true, false, 2, 5],
  [true, true, 2, 3],
]) {
  const town = valley(viewers),
    hunter = town.crew.find((member) => member.role === 7);
  town.journeys = Number(winter);
  Object.assign(hunter, { grip, mantle, fighting: true, strike: 3 });
  delete town.packs[2].flankers;
  const pack = Object.assign(town.packs[2], { target: hunter, charge: 1, rank: 1 });
  hunt(town, pack, 2);
  assert.equal(hunter.stagger, ticks);
  assert.equal(hunter.stun, ticks - 1);
  if (winter) {
    const impact = shorePoint(hunter, hunter.progress);
    assert.deepEqual(pack.landing, impact);
    const partner = town.crew.find((member) => member.role === 7 && member !== hunter);
    Object.assign(partner, { fighting: true, load: 1, strike: 0 });
    hunt(town, pack, 2);
    assert.equal(pack.target, partner);
    assert.deepEqual(pack.landing, impact);
  } else assert.equal(pack.landing, undefined);
}
{
  const town = valley(viewers),
    tailor = town.crew[0];
  Object.assign(tailor, { tailoring: true, stash: 1, fur: 1 });
  fitGlass(town, tailor);
  assert.equal(tailor.stash, 0);
  assert.equal(tailor.mantle, 1);
  tailor.fur = 2;
  fitGlass(town, tailor);
  assert.deepEqual([tailor.stash, tailor.mantle, town.setGlass], [0, 2, 1]);
}
for (const veto of [true, false]) {
  const town = valley(viewers, true);
  if (veto)
    for (const member of town.crew) {
      member.divert = false;
      member.callHawk = false;
    }
  while (town.tick < 1240) stepTown(town);
  assert.deepEqual([town.glass, town.lost], veto ? [4, 4] : [6, 1]);
  assert.equal(town.hawk.owner?.name, veto ? undefined : "moss_and_mud");
  assert.equal(town.packs[1].donor, veto ? undefined : "brb_snacks");
  assert.equal(town.crew.filter((member) => member.seal).length, veto ? 0 : 1);
  if (!veto) {
    while (town.tick < 2450) stepTown(town);
    assert.equal(town.packs[1].donor, "frogsong_");
    assert.equal(town.crew.filter((member) => member.seal).length, 2);
    while (town.tick < 3600) stepTown(town);
    assert.equal(town.packs[1].operator, "LuckyLuka_");
  }
}
for (let count = 6; count <= viewers.length; count++) {
  const town = valley(viewers.slice(0, count));
  town.journeys = 1;
  for (const member of town.crew) member.preference = -1;
  assignments(town);
  const docks = [];
  for (const worker of town.crew.filter((member) => member.role < 2)) {
    const dock = bankPoint(worker, 0);
    for (const point of docks) assert(distance(point, dock) > 32, "overlapping receiving points");
    docks.push(dock);
    let previous = dock;
    for (let at = 1; at <= worker.road.length; at++) {
      const point = bankPoint(worker, at);
      assert(distance(previous, point) < 1.7, "yard path jump");
      previous = point;
    }
  }
}
for (const count of [1, 5, 6, 15]) {
  const town = valley(viewers.slice(0, count));
  town.journeys = 1;
  assignments(town);
  const visited = new Set();
  while (!town.raises && town.tick < 5000) {
    stepTown(town);
    for (const member of town.crew) {
      if (member.role > 1 || !member.hold || member.direction < 0) continue;
      assert.deepEqual(bankPoint(member, member.progress), member.role ? [245, 668] : [539, 903]);
      visited.add(member.role);
    }
  }
  assert.equal(visited.size, 2);
  assert.equal(town.raises, 1);
  if (count < 6) assert.equal(town.drive, 1);
}
const party = (town) => town.crew.filter((member) => member.role >= 5);
{
  const town = valley(viewers, true);
  while (town.tick < 805) stepTown(town);
  const herons = town.packs[2];
  assert.equal(herons.entry, 805);
  const health = herons.health;
  while (town.tick < 814) {
    stepTown(town);
    assert.equal(herons.health, health, "Leader hit before touching down");
  }
  stepTown(town);
  assert.equal(herons.lastHit, 815);
  assert.ok(herons.health < health);
}
for (const volunteers of [0, 1, 2]) {
  const town = valley(viewers),
    hunter = town.crew[10],
    workers = town.crew.filter((member) => member.role === 6);
  for (const member of workers.slice(0, volunteers)) member.divert = true;
  let arrival;
  while (town.tick < 1250) {
    const before = shorePoint(hunter, hunter.progress);
    stepTown(town);
    if (!volunteers || town.tick < 975) continue;
    assert.ok(distance(before, shorePoint(hunter, hunter.progress)) < 5.21);
    if (hunter.road.refuge && hunter.progress <= hunter.road.refuge) arrival ??= town.tick;
  }
  const gate = town.packs[1];
  assert.equal(town.floodTick, 1026);
  assert.equal(gate.released, undefined);
  assert.equal(
    workers.reduce((sum, member) => sum + member.stash, 0),
    volunteers ? 1 : 2,
  );
  assert.deepEqual(
    [hunter.stash, hunter.losses, town.glass, town.lost],
    volunteers ? [2, 0, 5, 2] : [0, 2, 4, 4],
  );
  if (volunteers) {
    assert.equal(arrival, 1023);
    assert.equal(gate.donor, workers[0].name);
    assert.equal(gate.sinking, hunter.abbeyReceipt.at);
    assert.equal(hunter.abbeyReceipt.donor, gate.donor);
    assert.equal(hunter.returnRoad, null);
  }
}
for (const split of [false, true]) {
  const town = valley(viewers),
    donor = town.crew.find((member) => member.role === 6);
  donor.divert = true;
  while (town.tick < 983) stepTown(town);
  assert.ok(!donor.seal);
  stepTown(town);
  assert.equal(donor.seal.carrier, "quietkoala");
  // The veteran returns in time to bank the pelt. The novice needs the seal.
  if (!split) donor.xp.hunting = 4500;
  donor.deep = true;
  donor.preference = 1;
  donor.destination = 2;
  if (split) {
    const partner = town.crew.find((member) => member.name === "joshyboy88");
    partner.preference = 1;
    partner.destination = 0;
  }
  while (town.tick < 3555) stepTown(town);
  if (!split) {
    assert.equal(donor.fur, 2);
    assert.equal(donor.stash, 2);
    assert.ok(donor.seal);
    const previous = town.setGlass;
    while (town.tick < 4500 && !donor.mantle) stepTown(town);
    assert.equal(donor.mantle, 2);
    assert.equal(donor.stash, 1);
    assert.equal(donor.fur, 0);
    assert(town.setGlass > previous);
    continue;
  }
  assert.equal(donor.load, 2);
  assert.ok(donor.seal);
  stepTown(town);
  assert.equal(donor.pelt, 0);
  assert.ok(!donor.fur);
  assert.equal(donor.seal, null);
  assert.equal(donor.losses, 1);
  assert.equal(donor.load, 1);
  const held = donor.stash;
  while (donor.rescue && town.tick < 4100) stepTown(town);
  assert.equal(donor.stash, held + 1);
  assert.equal(donor.sealUsed, 3556);
}
for (const late of [false, true]) {
  const town = valley(viewers),
    hunter = town.crew.find((m) => m.name === "quietkoala");
  town.crew.find((member) => member.role === 6).divert = true;
  while (town.tick < 862) stepTown(town);
  if (!late) stepTown(town);
  town.open = 1;
  stepTown(town);
  assert.equal(!!hunter.rescue, late);
  assert.equal(hunter.losses, late ? 1 : 0);
  while (town.tick < 1000) stepTown(town);
  assert.equal(!!town.crew.find((member) => member.name === town.packs[1].donor).seal, !late);
}
for (let count = 1; count <= 5; count++) {
  const town = valley(viewers.slice(0, count));
  const point = (member) =>
    member.role < 2
      ? bankPoint(member, member.progress)
      : member.role >= 5
        ? shorePoint(member, member.progress)
        : position(member.road, member.progress);
  let firstFight;
  while (town.phase === "landing" && town.tick < 3000) {
    const previous = town.crew.map(point);
    stepTown(town);
    for (const member of town.crew) {
      if (member.fighting) firstFight ??= town.tick;
      if (!member.rescue && !member.transfer)
        assert.ok(distance(previous[member.index], point(member)) < 6);
    }
  }
  assert.ok(firstFight < 250);
  assert.ok(town.glass > 0);
  assert.ok(town.shipments >= 2);
  assert.equal(town.drive, 1);
}
for (const requested of [false, true]) {
  const town = valley(viewers),
    { keeper, makers } = town.post;
  assert.equal(keeper.name, "pixel_pete");
  assert.equal(makers.length, 4);
  keeper.callHawk = requested;
  while (town.tick < 1100) {
    stepTown(town);
    if (town.post.flight != null) {
      assert.equal(new Set(town.post.delivered).size, 4);
      assert.ok(town.post.perch);
    }
    if (!town.hawk.owner) assert.equal(town.hawk.ready, town.tick >= town.post.flight + 110);
    if (town.open) assert.ok(!town.crew.some((member) => member.work?.post));
  }
  assert.deepEqual(
    [keeper.stash, keeper.losses, town.glass, town.lost],
    requested ? [1, 1, 5, 3] : [0, 2, 4, 4],
  );
}
{
  const town = valley(viewers),
    herd = town.packs[0];
  while (!town.open && town.tick < 1000) {
    assert.equal(herd.range, 119);
    stepTown(town);
  }
  assert.equal(town.packs[0], herd);
  assert(herd.range < 119);
  while (town.phase !== "travel" && town.tick < 3000) stepTown(town);
  const next = town.ahead;
  while (town.phase === "travel") stepTown(town);
  assert.equal(town.packs, next);
  assert.equal(next[0].range, 226);
}
{
  const town = valley(viewers);
  const porters = town.crew.filter((member) => member.role === 0);
  assert.equal(porters.length, 3);
  for (const lane of [-78, -34, 0, 34, 78]) {
    const porter = { ...porters[0], lane };
    for (let at = 0; at <= porter.road.length; at++) {
      const [left, base] = bankPoint(porter, at);
      for (const [root, ground] of [
        [292, 678],
        [365, 631],
        [351, 590],
      ])
        assert(Math.hypot(left - root, base - ground) > 19, "olive trunk in the road");
    }
  }
  for (const member of porters) member.delay = 0;
  const seen = new Set();
  for (let tick = 0; tick < 500; tick++) {
    stepTown(town);
    const operators = porters.filter((member) => member.direction === 1 && member.hold);
    assert(operators.length <= 1, "two workers on the crank");
    for (const member of operators) {
      assert.deepEqual(bankPoint(member, member.progress), [238, 747]);
      seen.add(member);
    }
  }
  assert.equal(seen.size, porters.length);
  assert(porters.every((member) => member.delivered >= 1));
}
for (const season of [0, 1])
  for (const destination of [0, 1, 2])
    for (let count = 1; count <= 14; count++) {
      const town = valley(viewers);
      town.journeys = season;
      town.fuel = town.parts = 2;
      for (const member of town.crew) {
        member.destination = destination;
        member.preference = member.index < count ? 1 : -1;
      }
      assignments(town);
      assert.equal(party(town).length, count);
      if (count === 2 && destination !== 1) {
        const [rear, front] = party(town)
          .map((hunter) => shorePoint(hunter, hunter.road.length))
          .sort((first, second) => first[1] - second[1]);
        assert(front[0] - rear[0] >= 30, "Hunters overlap at the clearing");
        assert(front[1] - rear[1] >= 18, "Hunters have lost their depth separation");
      }
      for (const member of party(town))
        for (const road of season && destination === 0 ? [member.road, shelf] : [member.road]) {
          member.road = road;
          let last = shorePoint(member, 0);
          for (let at = 1; at < road.length; at++) {
            const point = shorePoint(member, at),
              [left, base] = point;
            if (season) {
              for (const [x, y] of [
                [1200, 553],
                [1330, 707],
              ])
                assert(Math.hypot(left - x, base - y) > 28, "ridge grove collision " + point);
            } else
              assert(
                left < 1308 || left >= 1408 || base <= 396 || base >= 565,
                "keeper collision " + point,
              );
            assert(Math.hypot(left - last[0], base - last[1]) < 2.2, "lane jump " + point);
            last = point;
          }
        }
    }
// A scout can take the shelf home without changing rank at the herd.
{
  const { stepVoyage } = require("./runtime.cjs");
  const town = valley(
    Array.from({ length: 64 }, (_, i) => "Demo" + (i + 1)),
    true,
  );
  town.voyage = true;
  let switches = 0;
  while (town.tick < 6100) {
    const old =
      town.journeys === 1 && town.phase === "landing"
        ? town.crew.map((m) => m.role === 5 && m.load && !m.returnRoad && shorePoint(m, m.progress))
        : null;
    stepVoyage(town);
    if (!old) continue;
    for (const m of town.crew)
      if (old[m.index] && m.returnRoad) {
        assert(distance(old[m.index], shorePoint(m, m.progress)) < 12, "shelf handoff");
        switches++;
      }
  }
  assert(switches > 0, "expected a loaded hunter on the shelf");
}
for (const early of [true, false]) {
  const town = valley(viewers);
  while (town.tick < 8000 && (town.journeys !== 3 || town.phase !== "landing")) stepTown(town);
  const hunters = party(town).filter((member) => member.role === 5),
    herd = town.packs[0];
  assert.equal(hunters.length, 2);
  for (const member of hunters) member.deep = !early;
  let approach = 0,
    previous = herd.range;
  const feet = new Map(hunters.map((member) => [member, shorePoint(member, 0)]));
  while (town.tick < 6800 && !hunters.every((member) => member.stash > 0)) {
    stepTown(town);
    if (herd.range < previous) approach++;
    assert(herd.range <= previous && previous - herd.range <= 1.551);
    previous = herd.range;
    for (const member of hunters) {
      const [left, base] = shorePoint(member, member.progress),
        [last, level] = feet.get(member);
      // The run across the lake covers more ground per tick. Check each
      // interpolated half-step, including the change onto the return shelf.
      const middle = shorePoint(member, (member.prior + member.progress) / 2);
      assert(
        distance([last, level], middle) < 10 && distance(middle, [left, base]) < 10,
        `jump ${member.name} ${town.tick}`,
      );
      feet.set(member, [left, base]);
      if (member.fighting) {
        assert.equal(herd.brake, 0);
        assert.equal(member.road.points.at(-1)[0], -316 - herd.range);
      }
    }
  }
  assert(approach > 100 && hunters.every((member) => member.stash > 0));
  assert(early ? herd.stand > 45 : herd.stand === 0);
  console.log(
    "meeting",
    early,
    herd.stand,
    approach,
    hunters.map((member) => member.stash),
  );
}
for (const stay of [false, true]) {
  const town = valley(viewers);
  while (town.tick < 8000 && !party(town).some((member) => member.returnRoad)) stepTown(town);
  const hunter = party(town).find((member) => member.returnRoad),
    herd = town.packs[0];
  assert(hunter.grip && !town.open && town.journeys === 3);
  const start = hunter.stash,
    depart = town.tick;
  hunter.deep = stay;
  while (town.tick < depart + 500 && hunter.stash === start) {
    stepTown(town);
    assert.equal(town.packs[0], herd);
    if (hunter.load === 2 && hunter.progress < hunter.road.length)
      assert(!hunter.returnRoad && town.open);
    if (!stay && hunter.load) assert(hunter.returnRoad);
  }
  assert.equal(hunter.stash - start, stay ? 2 : 1);
  console.log("first ice", hunter.name, stay, town.tick - depart, hunter.stash - start);
}
for (const count of [1, 2, 15])
  for (let index = 0; index < count; index++) {
    const town = valley(viewers.slice(0, count)),
      maker = town.crew[index];
    maker.makeRosin = true;
    while (!town.journeys && town.tick < 15000) stepTown(town);
    assert.equal(town.journeys, 1);
    assert.deepEqual(town.balm, [maker.name]);
    assert.equal(new Set(town.crew.map((member) => member.seat)).size, count);
    assert(!maker.booking && !maker.settingTrip);
  }
{
  const town = valley(viewers, true);
  let upper = false,
    renewed = false;
  while (town.tick < 24000) {
    stepTown(town);
    if (town.phase !== "travel" || !town.travel) continue;
    const names = town.colours.filter(Boolean).map((flag) => flag.name);
    assert.equal(new Set(names).size, names.length);
    for (const member of town.crew) {
      if (!member.embroidery) continue;
      const { slot, begin, path, pace } = member.embroidery;
      assert(!member.booking && !member.garden && ![0, 6, 7, 8].includes(member.seat));
      assert(
        Math.hypot(
          member.work.left - member.work.prior,
          member.work.level - member.work.previous,
        ) <=
          pace + 0.001,
      );
      if (path.points[0][1] < 310) upper = true;
      if (town.travel === begin + 78) {
        assert(member.work.stitching);
        assert(!names.includes(member.name));
        if (town.colours[slot]) renewed = true;
      }
      if (town.travel === begin + 79) assert.equal(town.colours[slot].name, member.name);
    }
  }
  assert(upper && renewed);
}
for (const resin of [true, false]) {
  const town = valley(viewers, true);
  town.seedWheel = "stored";
  for (const member of town.crew) member.makeRosin = resin;
  while (town.phase !== "travel" && town.tick < 4000) stepTown(town);
  const yields = [];
  while (town.phase === "travel") {
    const before = town.oil;
    stepTown(town);
    if (town.crew.some((member) => member.garden && member.work?.resinAge === 53))
      yields.push(town.oil - before);
  }
  assert.equal(town.seedWheel, "installed");
  assert.deepEqual(yields, resin ? [0, 0] : [2, 1]);
  assert.equal(town.extraOil, !resin);
}
for (const recipe of ["oil", "resin"]) {
  const town = valley(viewers, true);
  for (const member of town.crew) member.makeRosin = recipe === "resin";
  while (town.phase !== "travel" && town.tick < 4000) stepTown(town);
  const operators = town.crew.filter((member) => member.garden);
  assert.equal(operators.length, 2);
  let draws = 0;
  for (let time = 0; time < 429; time++) {
    const before = town.oil;
    stepTown(town);
    const working = operators.filter((member) => member.work.tendingResin);
    assert(working.length <= 1);
    for (const member of operators) {
      assert(member.work.level < 310, "grower left the terrace");
      if (member.work.resinAge === 53) {
        draws++;
        assert(member.picked);
        if (recipe === "oil") assert.equal(town.oil, before + 1);
        else assert.equal(town.balm.at(-1), member.name);
      }
    }
  }
  assert.equal(draws, 2);
  assert.equal(town.balm.length, recipe === "oil" ? 0 : 2);
}
{
  const town = valley(viewers, true);
  while (town.tick < 8219) stepTown(town);
  assert.equal(town.meter, undefined);
  stepTown(town);
  assert.equal(town.meter, "pattern");
  while (town.tick < 8300) stepTown(town);
  assert(issueOrder(town, town.crew[2].name, "press"));
  while (town.tick < 8873) stepTown(town);
  const low = structuredClone(town);
  low.parts = 1;
  const before = town.parts;
  stepTown(town);
  stepTown(low);
  assert.equal(town.parts, before - 1);
  assert.equal(low.parts, 1);
  assert.equal(low.meter, "pattern");
  assert.equal(town.meter, "installed");
  while (town.tick < 8927) {
    stepTown(town);
    stepTown(low);
  }
  assert.deepEqual(low.balm, [town.crew[2].name]);
  assert.deepEqual(town.balm, [town.crew[2].name, town.crew[2].name]);
}
for (const press of [false, true]) {
  const town = valley(viewers),
    hunter = town.crew[3],
    grower = town.crew[2];
  hunter.preference = 1;
  hunter.bootsFirst = false;
  grower.makeRosin = press;
  while (!town.journeys && town.tick < 5000) stepTown(town);
  hunter.deep = true;
  town.crew.find((member) => member.wave === 3 && member.role === 5).deep = false;
  assert.equal(town.oil, press ? 6 : 7);
  while (town.tick < 3390) stepTown(town);
  assert.equal(hunter.rosin, press ? grower.name : false);
  assert.equal(town.balm.length, 0);
  while (town.tick < 3522) stepTown(town);
  assert.equal(hunter.stash, press ? 3 : 1);
  assert.equal(hunter.losses, press ? 0 : 2);
  assert(!hunter.rosin);
  assert.equal(hunter.receipt?.amount, press ? 2 : undefined);
  assert.equal(hunter.receipt, grower.receipt);
  console.log("press", press, "bank", hunter.stash, "lost", hunter.losses);
}
for (const stocked of [false, true]) {
  const town = valley(viewers);
  if (stocked) town.fuel = town.parts = 2;
  for (const member of town.crew) {
    member.preference = 1;
    member.destination = 2;
  }
  assignments(town);
  assert.equal(party(town).length, stocked ? 14 : 10);
  assert(party(town).every((member) => member.role === 7));
  assert.equal(town.crew.filter((member) => member.role === 4).length, 1);
}
{
  const town = valley(viewers, true);
  const broken = new Set(),
    deposits = new Set();
  const passages = new Set();
  const merePassages = new Set();
  const worksPassages = new Set();
  const shelfPassages = new Set();
  const yardLoads = new Map();
  const delivered = new Set();
  while (town.tick < 11000) {
    const pack = town.packs[0];
    const previous = town.crew.map((member) => member.scrap?.slice() ?? []);
    const stock = town.parts;
    const capstan = town.capstan;
    const meter = town.meter;
    const wheel = town.seedWheel;
    const drum = town.winchDrum;
    const stores = [town.oil, town.iron];
    stepTown(town);
    if (town.tick === 9300) assert(issueOrder(town, "moss_and_mud", "stay lift_eta > 40"));
    if (town.journeys === 5) {
      const carrier = town.crew[6];
      if (town.tick === 9476) {
        assert.equal(pack.entry, town.tick);
        assert.equal(pack.splitAt, undefined);
      }
      if (town.tick === 9477) {
        assert.equal(pack.splitAt, town.tick);
        assert.equal(carrier.progress, carrier.road.length);
        assert.deepEqual(position(carrier.road, carrier.progress), carrier.road.points.at(-1));
      }
      if (carrier.returnRoad && !carrier.rescue) {
        const [x, y] = shorePoint(carrier, carrier.progress);
        if (x > 1200 && x < 1250) {
          if (carrier.direction > 0) assert(y > 361);
          else {
            assert(y < 360, "Leave at least 13 units above the broken lip");
            assert.equal(carrier.load, 1);
            assert(carrier.prior - carrier.progress < 5.3);
          }
          shelfPassages.add(carrier.direction);
        }
      }
      if (town.tick === 9599)
        assert.deepEqual(carrier.partsReceipt, { at: 9599, names: ["Winch drum"] });
    }
    if (town.journeys === 2 || town.journeys === 3) {
      const mere = town.journeys === 3;
      const occupied = new Set();
      for (const worker of town.crew) {
        const role = worker.role;
        if (role > 1) continue;
        if (mere && worker.direction === 1 && worker.hold > 0) {
          assert(!occupied.has(role), "Two workers at a Mere station");
          occupied.add(role);
        }
        if (worker.direction === 1 && worker.hold === 22) {
          const task = mere
            ? ["Drawing lamp oil", "Unloading the hoist"]
            : ["Pumping waste oil", "Sorting iron ore"];
          assert.equal(worker.action, task[role]);
          assert.equal(worker.progress, worker.road.length);
          yardLoads.set(worker, town.tick);
        }
        if (!yardLoads.has(worker)) continue;
        const age = town.tick - yardLoads.get(worker);
        if (age < 22) assert.equal(worker.load, 0);
        else if (worker.progress > 0) assert.equal(worker.load, 1);
        else {
          assert.equal(worker.load, 0);
          assert.equal(role ? town.iron : town.oil, stores[role] + 1);
          delivered.add(`${town.journeys}:${role}`);
          yardLoads.delete(worker);
        }
      }
    }
    if (town.journeys === 2 || town.journeys === 3) {
      const works = town.journeys === 2;
      for (const member of town.crew) {
        if (member.role < 5 || !(member.progress > 400) || member.road.refuge) continue;
        const waypoint = (
          works
            ? [
                [1058, 467],
                [1115, 820],
                [558, 918],
              ]
            : [
                [-167, 354],
                [-226, 608],
                [-125, 935],
              ]
        )[member.role - 5];
        if (distance(position(member.road, member.progress), waypoint) < 6) {
          (works ? worksPassages : merePassages).add(member.role * member.direction);
          if (works && member.role === 5)
            assert.ok(
              distance(shorePoint(member, member.progress), waypoint) < 20,
              "Walked into the outfall pipe",
            );
        }
      }
    }
    if (!pack.engine) continue;
    if (pack.spent) broken.add(pack.engine);
    for (const member of town.crew) {
      if (town.journeys === 4 && member.role >= 5 && member.progress > 400 && !member.road.refuge) {
        const target = [
          [995, 14],
          [1217, 412],
          [465, 647],
        ][member.role - 5];
        assert.ok(
          member.road.points.some((point) => distance(point, target) < 1),
          "Missed terrace waypoint",
        );
        const trail = member.road.trail ?? member.road;
        if (member.progress >= trail.stairStart && member.progress <= trail.stairEnd) {
          assert.ok(
            distance(shorePoint(member, member.progress), position(trail, member.progress)) < 18,
            "Walked off the stair",
          );
        }
        passages.add(member.role * member.direction);
      }
      if (previous[member.index].length && !member.scrap.length && !member.rescue) {
        assert.equal(member.progress, 0);
        assert.deepEqual(member.partsReceipt, { at: town.tick, names: previous[member.index] });
        const reserved = previous[member.index].includes("Governor") && town.governor === "stored";
        const diverted = !wheel && previous[member.index].includes("Seed wheel");
        const mounted = !drum && previous[member.index].includes("Winch drum");
        const reeled = !capstan && previous[member.index].includes("Capstan");
        if (reeled) assert.equal(town.capstan, "stored");
        const measured = !meter && previous[member.index].includes("Metering gear");
        if (measured) assert.equal(town.meter, "pattern");
        if (diverted) assert.equal(town.seedWheel, "stored");
        assert(
          town.parts >=
            stock +
              previous[member.index].length -
              Number(reserved) -
              Number(diverted) -
              Number(reeled) -
              Number(mounted),
        );
        deposits.add(pack.engine);
      }
    }
  }
  assert.deepEqual([...broken], ["reaper", "sower", "dredger"]);
  assert.deepEqual(shelfPassages, new Set([1, -1]));
  assert.deepEqual(deposits, broken);
  assert.deepEqual(passages, new Set([5, 6, 7, -5, -6, -7]));
  assert.deepEqual(merePassages, new Set([5, 6, 7, -5, -6, -7]));
  // The default pair takes the rail cut home. Keep the sluice glass
  // to exercise the loaded return beside the outfall too.
  const works = valley(viewers, true);
  while (works.tick < 4550) stepTown(works);
  for (const worker of works.crew.filter((m) => m.role === 6 && m.offer))
    assert(issueOrder(works, worker.name, "abbey"));
  while (works.tick < 5300) {
    stepTown(works);
    for (const m of works.crew) {
      if (m.role !== 5 || !m.load || m.direction !== -1 || m.road.refuge) continue;
      const point = [1058, 467];
      if (distance(position(m.road, m.progress), point) < 6) {
        assert.ok(distance(shorePoint(m, m.progress), point) < 20);
        worksPassages.add(-5);
      }
    }
  }
  assert.deepEqual(worksPassages, new Set([5, 6, 7, -5, -6, -7]));
  assert.deepEqual(delivered, new Set(["2:0", "2:1", "3:0", "3:1"]));
  assert.deepEqual(
    new Set(town.crew.flatMap((member) => Object.keys(member.jewels ?? {}))),
    new Set(["keeper", "veil", "drake"]),
  );
  const wearer = town.crew.find((member) => member.jewel);
  const original = wearer.jewel.kind;
  const other = original === "veil" ? "keeper" : "veil";
  wearer.find = { kind: other, rank: 1 };
  bankJewel(town, wearer);
  wearer.role = 0;
  assert.ok(issueOrder(town, wearer.name, "jewel"));
  assert.notEqual(wearer.jewel.kind, original);
  assert.equal(wearer.jewels[wearer.jewel.kind], wearer.jewel);
}
for (let count = 1; count <= viewers.length; count++)
  for (const preference of ["quay", "turns", "field", "herons", "standing"]) {
    const town = valley(viewers.slice(0, count), preference === "standing");
    for (const member of town.crew) {
      member.preference =
        preference === "quay" ? -1 : preference === "turns" || preference === "standing" ? 0 : 1;
      if (preference === "herons") member.destination = 2;
    }
    while (town.tick < 30000) {
      stepTown(town);
      for (const member of town.crew) {
        if (member.fighting) assert(!town.packs[member.role - 5].spent);
        if (town.journeys && town.phase === "landing" && member.role >= 5) {
          assert.notEqual(preference, "quay");
          if (preference === "herons") assert.equal(member.role, 7);
        }
      }
    }
    assert(town.journeys >= 2, `${count} ${preference} stranded`);
    if (count >= 6 && preference === "field")
      assert(town.crew.every((member) => member.expeditions > 0));
    if (count === 15) console.log(preference, town.journeys, town.glass, town.lost);
  }
