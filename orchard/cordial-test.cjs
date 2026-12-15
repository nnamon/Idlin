const fs = require("node:fs");
const assert = require("node:assert/strict");
const names = fs
  .readFileSync("content/chat/crowd-15.txt", "utf8")
  .split("\n")
  .filter((line) => line.startsWith("names "))
  .flatMap((line) => line.split(" ").slice(1));
const source = ["world", "save", "orders", "siege", "art/beds", "basin", "voyage"]
  .map((name) => fs.readFileSync(`orchard/${name}.js`, "utf8"))
  .join("\n");
const { valley, stepVoyage, issueOrder, packWorld, unpackWorld, hunt, newPacks } = Function(
  source + ";return {valley,stepVoyage,issueOrder,packWorld,unpackWorld,hunt,newPacks}",
)();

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
advance(town, 5940);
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
