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
const solo = valley(names.slice(0, 1), true);
solo.stores = { Flax: 3, Silver: 2 };
stepVoyage(solo);
assert.ok(issueOrder(solo, solo.crew[0].name, "sash"));
advance(solo, 19000);
assert.equal(solo.crew[0].sash?.maker, solo.crew[0].name);
const town = valley(names, true);
const client = town.crew.find((m) => m.name === "quietkoala");
const order = (world, person = client) => issueOrder(world, person.name, "sash");
function advance(world, tick) {
  while (world.tick < tick) stepVoyage(world);
}
assert.equal(order(town), false);
advance(town, 4935);
const initial = { ...town.stores };
assert.ok(order(town));
assert.equal(town.stores.Flax, initial.Flax - 3);
assert.equal(town.stores.Silver, initial.Silver - 2);
const cancelled = unpackWorld(packWorld(town), names);
assert.ok(order(cancelled));
assert.deepEqual(cancelled.stores, initial);
for (const member of cancelled.crew.slice(0, 4)) assert.ok(order(cancelled, member));
assert.equal(order(cancelled, cancelled.crew[4]), false);
advance(cancelled, 7059);
assert.equal(cancelled.crew.filter((m) => m.sash).length, 2);
assert.equal(cancelled.crew.filter((m) => m.sashOrder).length, 2);
advance(town, 6842);
const worker = town.crew.find((m) => m.embroidery?.client === client);
assert.ok(worker.work.stitching);
assert.equal(order(town), false);
const resumed = unpackWorld(packWorld(town), names);
assert.equal(resumed.crew[worker.index].embroidery.client, resumed.crew[client.index]);
advance(town, 6884);
assert.ok(!client.sash);
advance(town, 6885);
advance(resumed, 6885);
assert.ok(packWorld(resumed) === packWorld(town));
assert.deepEqual(client.sash, { maker: worker.name, at: 6885, worn: true });
const off = unpackWorld(packWorld(town), names);
assert.ok(order(off));
assert.equal(off.crew[client.index].sash.worn, false);
function stagger(world) {
  const hunter = world.crew[client.index];
  hunter.role = 5;
  hunter.fighting = true;
  const pack = newPacks()[0];
  pack.charge = 1;
  pack.target = hunter;
  hunt(world, pack, 0);
  return hunter.stagger;
}
assert.equal(stagger(off), stagger(resumed) + 1);
advance(town, 14404);
assert.equal(town.expedition.crew[client.index].sash, client.sash);
assert.equal(town.stores.Flax, initial.Flax - 3);
const malformed = unpackWorld(packWorld(town), names);
malformed.crew[client.index].sash.maker = "absent";
assert.throws(() => unpackWorld(packWorld(malformed), names), /Invalid court/);
console.log("Court orders, reservations, loom restart, stagger and next Basin passed");
