const fs = require("node:fs");
const assert = require("node:assert/strict");
const names = fs
  .readFileSync("content/chat/crowd-15.txt", "utf8")
  .split("\n")
  .filter((line) => line.startsWith("names "))
  .flatMap((line) => line.split(" ").slice(1));
const {
  valley,
  stepTown,
  packGraph,
  packWorld,
  unpackWorld,
  issueOrder,
  bankJewel,
  hunt,
} = require("./runtime.cjs");
{
  const legacy = valley(names, true);
  stepTown(legacy);
  legacy.crew[0].jewels = { keeper: 1 };
  legacy.crew[0].jewel = { kind: "keeper", rank: 1 };
  const world = unpackWorld(packGraph(legacy), names);
  const owner = world.crew[0];
  const id = owner.loot.find((p) => p.item === owner.jewel).id;
  assert.equal(owner.jewel, owner.jewels.keeper);
  assert.equal(owner.jewel.finder, owner.name);
  assert(issueOrder(world, owner.name, "storeJewel"));
  assert(!issueOrder(world, owner.name, "storeJewel"));
  const restored = unpackWorld(packWorld(world), names);
  const wearer = restored.crew[0];
  wearer.find = { kind: "keeper", rank: 2 };
  bankJewel(restored, wearer);
  assert.equal(wearer.jewel, null);
  assert.equal(wearer.loot.find((p) => p.item === wearer.jewels.keeper).id, id);
  const stagger = () => {
    const target = { ...wearer, role: 7, fighting: true, mantle: 0 };
    hunt({ ...restored, crew: [target] }, { charge: 1, target, rank: 1 }, 2);
    return target.stagger;
  };
  assert.equal(stagger(), 9);
  assert(issueOrder(restored, wearer.name, "jewel"));
  assert.equal(wearer.loot.find((p) => p.item === wearer.jewel).id, id);
  assert.equal(stagger(), 7);
  wearer.jewel.finder = "unknown";
  assert.throws(() => unpackWorld(packWorld(restored), names), /ownership/);
}
const control = valley(names, true);
assert.equal(issueOrder(control, control.crew[0].name, "mantle"), false);
assert.deepEqual(
  control.crew.map((member) => member.look.face),
  control.crew.map((member) => member.index),
);
const shortened = valley(names.slice(1), true);
for (const member of shortened.crew)
  assert.deepEqual(member.look, control.crew.find((other) => other.name === member.name).look);
{
  // Aa and BB have identical name hashes. Include founders after them in sort order.
  const mixed = ["Aa", "BB", "Elspeth", "Fern", "Hazel", ...names.slice(5)];
  const fresh = valley(mixed, true);
  const looks = (world) => world.crew.map((member) => member.look);
  assert.equal(new Set(looks(fresh).map((look) => look.face)).size, mixed.length);
  assert.deepEqual(looks(valley([...mixed].reverse(), true)), looks(fresh));
  for (const member of fresh.crew) {
    const original = valley([member.name], true).crew[0].look;
    if (names.includes(member.name)) assert.equal(member.look.face, original.face);
    assert.equal(member.look.hair, original.hair);
    assert.equal(member.look.garment, original.garment);
  }
  assert.notEqual(fresh.crew[0].look.dye, fresh.crew[1].look.dye);
  stepTown(fresh);
  assert.deepEqual(looks(unpackWorld(packWorld(fresh), mixed)), looks(fresh));
  fresh.crew[1].look.face = fresh.crew[0].look.face;
  assert.deepEqual(looks(unpackWorld(packWorld(fresh), mixed)), looks(fresh));
}
const old = valley(names, true);
stepTown(old);
for (const member of old.crew) delete member.look;
assert.deepEqual(
  unpackWorld(packGraph(old), names).crew.map((member) => member.look),
  control.crew.map((member) => member.look),
);
old.crew[0].look = { face: 0, dye: "indigo" };
assert.deepEqual(unpackWorld(packGraph(old), names).crew[0].look, {
  face: 0,
  dye: "indigo",
  hair: null,
  garment: null,
});
for (const part of ["hair", "garment"]) {
  old.crew[0].look[part] = "invalid";
  assert.throws(() => unpackWorld(packGraph(old), names), /Invalid citizen appearance/);
  delete old.crew[0].look[part];
}
let restored = valley(names, true);
let checkpoints = 0;
for (let tick = 1; tick <= 16080; tick++) {
  stepTown(control);
  stepTown(restored);
  if (
    tick % 120 &&
    ![
      2305, 2311, 4869, 4870, 5072, 5073, 5660, 5661, 5690, 5691, 6317, 6327, 6329, 6492, 6493,
      7199, 7277, 7278, 7917, 7918, 7923, 7924, 8092, 8873, 8874, 8926, 8927, 9520, 9521, 9574,
      9643, 10433, 10434, 10463, 10464, 11033, 11052, 11053, 15877,
    ].includes(tick)
  )
    continue;
  checkpoints++;
  if (tick === 15877) assert.equal(control.boar?.breakAt, tick);
  const text = packWorld(control);
  assert.ok(text === packWorld(restored), `Diverged before tick ${tick}`);
  restored = unpackWorld(text, names);
  assert.ok(packWorld(restored) === text, `Snapshot changed at tick ${tick}`);
}
assert.throws(() => unpackWorld(packWorld(control), names.slice(1)), /roster/);
for (const rank of [1, 2]) {
  const outfit = unpackWorld(packWorld(control), names);
  const wearer = outfit.crew.find((member) => member.mantle === rank);
  assert(wearer);
  const name = wearer.name;
  assert(issueOrder(outfit, name, "mantle"));
  const saved = unpackWorld(packWorld(outfit), names);
  const citizen = saved.crew.find((member) => member.name === name);
  assert.equal(citizen.collarOnly, true);
  assert.equal(citizen.mantle, wearer.mantle);
  assert(issueOrder(saved, name, "mantle"));
  assert.equal(citizen.collarOnly, false);
  citizen.collarOnly = "true";
  assert.throws(() => unpackWorld(packWorld(saved), names), /Invalid citizen appearance/);
}
// The lever operator has no trail yet when the four-seat lift opens.
for (const [journey, tick, berth, current, previous, elapsed = 420, role = 7, point = -1] of [
  [1, 4937, "ridgeBerth", [1070, 512], [1414, 578], 600, 5, 2],
  [3, 9730, "lakeBerth", [-423, 632], [1599, 744], 420, 6],
  [4, 11929, "hillBerth", [300, 583], [1732, 491], 500],
]) {
  const roster = Array.from({ length: 4 }, (_, i) => "Demo" + (i + 1));
  const town = valley(roster, true);
  town.voyage = true;
  const { stepVoyage } = require("./runtime.cjs");
  while (town.tick < tick) stepVoyage(town);
  assert.equal(town.journeys, journey);
  assert.equal(town.phase, "landing");
  const saved = unpackWorld(packWorld(town), roster);
  const legacy = structuredClone(town);
  delete legacy[berth];
  const older = unpackWorld(packWorld(legacy), roster);
  for (const run of [town, saved, older]) while (run.tick < tick + elapsed) stepVoyage(run);
  assert.equal(packWorld(saved), packWorld(town));
  assert.deepEqual(saved.crew.find((m) => m.role === role).road.points.at(point), current);
  if (journey === 4) {
    const road = saved.crew.find((m) => m.role === 7).road;
    const before = [
      "985,602",
      "1057,530",
      "1053,407",
      "1139,341",
      "1137,225",
      "1232,154",
      "1257,72",
      "1302,11",
      "1340,-17",
    ];
    const currentSave = packWorld(saved);
    let oldSave = currentSave;
    for (const [i, p] of road.points.slice(-9).entries())
      oldSave = oldSave.replaceAll("steps/garden/" + p.join(","), "steps/garden/" + before[i]);
    assert.notEqual(oldSave, currentSave);
    const restored = unpackWorld(oldSave, roster);
    for (let i = 0; i < 120; i++) {
      stepVoyage(restored);
      stepVoyage(saved);
    }
    assert.equal(packWorld(restored), packWorld(saved));
  }
  assert.deepEqual(older.crew.find((m) => m.role === role).road.points.at(point), previous);
}
{
  const steps = valley(names, true);
  while (steps.tick < 7954) stepTown(steps);
  const keeper = steps.packs[2];
  keeper.landing = [1292, 12];
  keeper.shots = [
    { style: "Bow", left: 1292, base: 12, index: 10, rank: 0, arrival: 7954, hit: true },
  ];
  const next = unpackWorld(packWorld(steps), names);
  const fight = next.packs[2];
  assert.deepEqual(fight.landing, [348, 612]);
  assert.deepEqual([fight.shots[0].left, fight.shots[0].base], fight.landing);
  const save = packWorld(next);
  assert.equal(packWorld(unpackWorld(save, names)), save);
}
for (const raise of [false, true]) {
  const steps = valley(names, true);
  while (steps.tick < 7700) stepTown(steps);
  const volunteer = steps.crew.find((member) => member.role === 6 && member.offer);
  if (!raise) assert(issueOrder(steps, volunteer.name, "abbey"));
  while (steps.tick < 7991) stepTown(steps);
  assert.equal(steps.packs[1].raised, raise ? 7960 : undefined);
  const hunters = steps.crew.filter((member) => member.role === 7);
  assert.deepEqual(
    hunters.map((member) => member.load),
    [1, 1],
  );
  const saved = unpackWorld(packWorld(steps), names);
  const corrupt = unpackWorld(packWorld(steps), names);
  corrupt.packs[2].clearedAt = corrupt.tick + 1;
  assert.throws(() => unpackWorld(packWorld(corrupt), names), /Invalid stair clearance/);
  while (steps.tick < 8190) {
    stepTown(steps);
    stepTown(saved);
    if (steps.tick === 8013) {
      assert.equal(steps.packs[2].fall, steps.tick);
      assert.deepEqual(
        hunters.map((member) => member.load),
        [2, raise ? 3 : 2],
      );
      assert.equal(packWorld(saved), packWorld(steps));
    }
  }
  assert.deepEqual(
    hunters.map((member) => member.stash),
    [3, raise ? 3 : 2],
  );
  assert.equal(steps.packs[1].released, raise ? undefined : 8105);
  assert.equal(packWorld(saved), packWorld(steps));
}
{
  const tow = valley(names, true);
  while (tow.tick < 9300) stepTown(tow);
  if (!issueOrder(tow, "moss_and_mud", "stay lift_eta > 40")) throw Error("Missing dredger order");
  while (tow.tick < 12489) stepTown(tow);
  assert.equal(tow.capstan, "stored");
  const operator = tow.crew.find((m) => m.winding && m.role === 6 && m.turns === 31);
  assert(issueOrder(tow, operator.name, "tow"));
  const bank = operator.stash;
  let restored = unpackWorld(packWorld(tow), names);
  for (const tick of [12536, 12537, 12554, 12668]) {
    while (tow.tick < tick) {
      stepTown(tow);
      stepTown(restored);
    }
    const snapshot = packWorld(restored);
    assert.ok(snapshot === packWorld(tow), "Tow diverged at " + tick);
    assert.equal(restored.capstan, tick < 12537 ? "stored" : "installed");
    assert.equal(restored.crew[operator.index].load, tick < 12668 ? 1 : 0);
    restored = unpackWorld(snapshot, names);
  }
  assert.equal(operator.stash, bank + 1);
  console.log("Capstan and loaded return matched through tick", tow.tick);
}
const mere = valley(names, true);
while (mere.tick < 6400) stepTown(mere);
const worker = mere.crew.find((member) => member.role === 6 && member.direction > 0);
assert(issueOrder(mere, worker.name, "tow"));
let replay = unpackWorld(packWorld(mere), names);
for (const tick of [6512, 6522, 6605, 6690]) {
  while (mere.tick < tick) {
    stepTown(mere);
    stepTown(replay);
  }
  assert.equal(replay.packs[1].started, 6508);
  if (tick === 6605)
    assert(replay.crew.some((member) => !member.grip && member.load && member.returnRoad));
  const snapshot = packWorld(replay);
  assert.ok(snapshot === packWorld(mere), `Bell route diverged at ${tick}`);
  replay = unpackWorld(snapshot, names);
}
for (const invalid of [{ operator: "unknown" }, { started: replay.tick + 1 }, { started: null }]) {
  const bad = unpackWorld(packWorld(replay), names);
  Object.assign(bad.packs[1], invalid);
  assert.throws(() => unpackWorld(packWorld(bad), names), /Invalid Mere bell/);
}
console.log("Pale Mere bell and loaded return matched through tick", replay.tick);
console.log(checkpoints, "save/resume checkpoints matched through tick", control.tick);

{
  const works = valley(names, true);
  const advance = (town, tick) => {
    while (town.tick < tick) stepTown(town);
  };
  const copy = (town) => unpackWorld(packWorld(town), names);
  const job = (town) => issueOrder(town, "xXxKittyKatxXx", "valve");
  assert.equal(job(works), false);
  advance(works, 4620);
  const hot = copy(works);
  assert.ok(job(works));
  assert.equal(issueOrder(works, "frogsong_", "valve"), false);
  assert.ok(job(works));
  assert.ok(!works.packs[2].valve);
  assert.ok(job(works));
  const recalled = copy(works);
  assert.ok(issueOrder(recalled, "xXxKittyKatxXx", "home"));
  assert.ok(!recalled.packs[2].valve);
  assert.ok(issueOrder(recalled, "frogsong_", "valve"));
  advance(works, 4671);
  const scout = works.crew[13];
  const valve = works.packs[2].valve;
  assert.equal(valve.started, 4665);
  assert.equal(scout.prior, scout.progress);
  assert.equal(scout.action, "Closing the discharge valve");
  assert.equal(job(works), false);
  const invalid = copy(works);
  invalid.packs[2].valve.started = invalid.tick + 1;
  assert.throws(() => copy(invalid), /Invalid discharge valve/);
  const resumed = copy(works);
  advance(works, 4683);
  advance(hot, 4683);
  assert.ok(hot.crew[13].progress - scout.progress >= 18 * 5);
  const times = [];
  for (const world of [works, hot]) {
    const crew = world.crew.filter((m) => m.role === 7);
    const arrivals = [];
    while (world.tick < 5000) {
      stepTown(world);
      for (const [i, m] of crew.entries()) if (m.action === "Unloading") arrivals[i] ??= world.tick;
    }
    assert.equal(arrivals.filter(Boolean).length, 2);
    times.push(arrivals);
  }
  for (let i = 0; i < 2; i++) assert.ok(times[0][i] < times[1][i]);
  advance(resumed, 5000);
  assert.ok(packWorld(works) === packWorld(resumed));
  advance(works, 6050);
  assert.ok(!works.packs[2].valve);
  console.log("Calder return ticks, cooled and hot", times);
}
