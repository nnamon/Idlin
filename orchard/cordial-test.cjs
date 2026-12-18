const fs = require("node:fs");
const assert = require("node:assert/strict");
const names = fs
  .readFileSync("content/chat/crowd-15.txt", "utf8")
  .split("\n")
  .filter((line) => line.startsWith("names "))
  .flatMap((line) => line.split(" ").slice(1));
const {
  valley,
  stepVoyage,
  issueOrder,
  packWorld,
  unpackWorld,
  hunt,
  newPacks,
} = require("./runtime.cjs");

function advance(t, tick) {
  while (t.tick < tick) stepVoyage(t);
}
const town = valley(names, true);
const name = "dunkmaster3000";
const order = (t, n = name) => issueOrder(t, n, "cordial");
const copy = (t) => unpackWorld(packWorld(t), names);
const find = (t) => t.crew.find((m) => m.name === name);
assert.equal(order(town), false);
advance(town, 4935);
const control = copy(town);
const stock = { ...town.stores };
assert.ok(order(town));
assert.deepEqual(town.stores, {
  ...stock,
  Pears: stock.Pears - 3,
  Salt: stock.Salt - 1,
  Reeds: stock.Reeds - 2,
});
assert.ok(order(town));
assert.deepEqual(town.stores, stock);
assert.ok(order(town));
const busy = copy(town);
assert.ok(order(busy, names[1]));
assert.equal(order(busy, names[3]), false);
advance(busy, 5290);
assert.equal(busy.crew.filter((m) => m.cordial).length, 2);
advance(town, 5144);
assert.equal(order(town), false);
const restored = copy(town);
advance(town, 5157);
assert.equal(find(town).cordial, "tinytoaster");
assert.equal(order(town), false);
const bad = copy(town);
find(bad).cordial = "unknown";
assert.throws(() => copy(bad), /cordial|bottling/);
advance(town, 5365);
advance(control, 5365);
assert.equal(town.oil, control.oil);
advance(town, 5957);
assert.equal(find(town).drinking, "tinytoaster");
assert.equal(find(town).cordial, null);
const run = copy(town);
function arrival(t) {
  advance(t, 5940);
  while (t.tick < 6200 && find(t).action !== "Unloading") stepVoyage(t);
  assert.ok(t.tick < 6200);
  return t.tick;
}
const fast = arrival(town),
  slow = arrival(control);
assert.ok(fast < slow);
assert.equal(find(town).drinking, null);
assert.equal(find(town).delivered, find(control).delivered);
for (const t of [town, restored, run]) advance(t, 7000);
assert.ok(packWorld(restored) === packWorld(town));
assert.ok(packWorld(run) === packWorld(town));
console.log({ fast, slow });

function checkPress(runtime) {
  const { valley, stepVoyage, stepTown, issueOrder, packWorld, unpackWorld } = runtime;
  const copy = (t) => unpackWorld(packWorld(t), names);
  const depart = (count) => {
    const t = valley(names, true);
    for (const name of names.slice(2, 2 + count)) assert.ok(issueOrder(t, name, "press"));
    return t;
  };
  function resume(t, tick) {
    while (t.tick < tick) stepVoyage(t);
    const loaded = copy(t);
    assert.equal(packWorld(loaded), packWorld(t));
    return loaded;
  }
  const oil = resume(depart(0), 4935);
  oil.crew[12].distill = true;
  assert.throws(() => copy(oil), /Invalid garden shift/);
  const one = resume(depart(1), 4935);
  assert.equal(one.crew.find((m) => m.distill).name, "goofguy");
  for (const stock of [null, undefined, {}, ["unknown"], ["goofguy"]]) {
    assert.throws(() => copy({ ...one, balm: stock }), /Invalid resin stock/);
  }
  for (const change of [
    { reserved: false },
    { garden: false },
    { picked: true },
    { distill: false },
  ]) {
    const bad = copy(one);
    Object.assign(
      bad.crew.find((m) => m.distill),
      change,
    );
    assert.throws(() => copy(bad), /Invalid garden shift/);
  }
  assert.deepEqual(resume(one, 5159).balm, ["goofguy"]);
  const both = depart(2);
  let run = resume(both, 2000);
  for (const [tick, stock] of [
    [3500, []],
    [5060, []],
    [5061, ["pixel_pete"]],
    [5158, ["pixel_pete"]],
    [5159, ["pixel_pete", "goofguy"]],
    [5610, ["goofguy"]],
    [5637, []],
  ]) {
    run = resume(run, tick);
    assert.deepEqual(run.balm, stock);
    if (tick === 3500) assert.ok(run.expedition);
    if (tick === 5159) {
      for (const balm of [stock.slice().reverse(), stock.slice(1), [stock[0], stock[0]]])
        assert.throws(() => copy({ ...run, balm }), /Invalid resin stock/);
    }
  }
  while (both.tick < run.tick) stepVoyage(both);
  assert.equal(packWorld(run), packWorld(both));

  // The garden rota is set before the detour cancels this trade-in.
  const trade = depart(0);
  while (trade.phase !== "boarding" && trade.tick < 2500) stepVoyage(trade);
  const hand = trade.crew[2];
  Object.assign(hand, {
    stash: 0,
    fur: 0,
    grip: true,
    harness: false,
    inlay: 0,
    bootsFirst: false,
  });
  while (!trade.expedition && trade.tick < 3000) stepVoyage(trade);
  assert.equal(hand.booking.begin, 82);
  for (const command of ["bow", "gather Opal", "push"])
    assert.ok(runtime.fieldCommand(trade.expedition, hand.name, command));
  const back = resume(trade, 4935);
  assert.ok(back.lastBasin.fallen.includes(hand.name));
  assert.equal(back.crew[2].booking, null);
  assert.equal(back.crew[2].garden, false);
  back.lastBasin.fallen = [];
  assert.throws(() => copy(back), /Invalid garden shift/);

  // These reservations leave two forge shifts before the east maker
  // reaches the still. The second fitting arrives after the west draw.
  const late = valley(names, true);
  for (const name of ["quietkoala", "LuckyLuka_"]) assert.ok(issueOrder(late, name, "press"));
  while (late.tick < 4868) stepVoyage(late);
  assert.equal(late.travel, 0);
  Object.assign(late, { meter: "pattern", parts: 0 });
  for (let travel = 0; travel < 430; travel++) {
    assert.equal(late.travel, travel);
    assert.equal(late.meter, travel < 238 ? "pattern" : "installed");
    assert.deepEqual(
      late.balm,
      travel < 193
        ? []
        : travel < 291
          ? ["quietkoala"]
          : ["quietkoala", "LuckyLuka_", "LuckyLuka_"],
    );
    assert.equal(packWorld(copy(late)), packWorld(late));
    if (travel === 291) {
      for (const balm of [
        ["quietkoala", "quietkoala", "LuckyLuka_"],
        [...late.balm].reverse(),
        [...late.balm, "LuckyLuka_"],
      ])
        assert.throws(() => copy({ ...late, balm }), /Invalid resin stock/);
    }
    stepVoyage(late);
  }
  assert.equal(late.phase, "unloading");

  const paired = valley(names, true);
  while (paired.tick < 8300) stepTown(paired);
  const maker = paired.crew[2].name;
  assert.ok(issueOrder(paired, maker, "press"));
  while (paired.tick < 8926) stepTown(paired);
  const loaded = copy(paired);
  assert.equal(loaded.meter, "installed");
  stepTown(loaded);
  assert.deepEqual(copy(loaded).balm, [maker, maker]);
  loaded.balm.push(maker);
  assert.throws(() => copy(loaded), /Invalid resin stock/);
}
const native = require("./runtime.cjs");
checkPress(native);
checkPress(
  native.createRuntime(
    Function(fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules")(),
  ),
);
console.log("Winter press shifts, resin output and partial use matched both builds");
