const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createRuntime } = require("./runtime.cjs");
const { names } = require("./crew.cjs").readCrew();

function check(rules) {
  const { available, canBottle, loomHand, book } = rules.shifts;
  const hand = {};
  const town = { crew: [hand], phase: "travel", iron: 1, parts: 0 };
  const order = [
    "bookShops",
    "assignFreight",
    "planKiln",
    "bookMews",
    "bookGarden",
    "bookCommission",
    "dressCourt",
    "staffAnvil",
  ];
  const seen = [];
  book(
    town,
    Object.fromEntries(
      order.map((key) => [
        key,
        (t) => {
          assert.equal(t, town);
          seen.push(key);
        },
      ]),
    ),
  );
  assert.deepEqual(seen, order);
  assert(!available(town, { settingTrip: true }, "freight"));
  for (const shift of ["kiln", "garden", "mews", "loan", "loom", "anvil"]) {
    assert(available(town, hand, shift));
    assert(!available(town, { booking: {} }, shift));
  }
  for (const [job, role, blocked] of [
    ["freight", "driver", ["kiln", "loan", "loom", "anvil"]],
    ["freight", "porter", ["kiln", "loan", "loom", "anvil"]],
    ["freight", "smith", []],
    ["kiln", "maker", ["mews", "garden", "loan", "loom", "anvil"]],
    ["hawk", "keeper", ["loom", "anvil"]],
    ["commission", "client", ["loom", "anvil"]],
    ["commission", "maker", ["loom", "anvil"]],
  ]) {
    const other = { ...town, [job]: { [role]: hand } };
    for (const shift of ["kiln", "mews", "garden", "loan", "loom", "anvil"])
      assert.equal(
        available(other, hand, shift),
        !blocked.includes(shift),
        `${job} ${role} ${shift}`,
      );
    hand.garden = true;
    assert(!canBottle(other, hand));
    delete hand.garden;
  }
  assert(!canBottle(town, hand));
  const grower = { garden: true };
  assert(canBottle(town, grower));
  assert(!canBottle({ ...town, expedition: {} }, grower));
  assert(!canBottle({ ...town, phase: "landing" }, grower));
  for (const shift of ["loom", "anvil"]) assert(!available(town, grower, shift));
  // A booking from the last crossing is replaced at its own step.
  assert(available({ kiln: { maker: hand } }, hand, "kiln"));
  assert(available(town, { embroidery: {} }, "loom"));
  assert(!available(town, { embroidery: {} }, "anvil"));
  assert(!loomHand(town, hand, 1, "iron"));
  town.parts = 3;
  assert(loomHand(town, hand, 1, "iron"));
  assert(!loomHand(town, hand, 0, "iron"));
  assert(!loomHand({ ...town, crew: [hand, {}] }, hand, 1, "iron"));
  assert(!loomHand(town, { booking: {} }, 1, "iron"));

  const r = createRuntime(rules);
  const t = r.valley(names, true);
  const advance = (tick) => {
    while (t.tick < tick) r.stepVoyage(t);
  };
  const resume = () => {
    const copy = r.unpackWorld(r.packWorld(t), names);
    r.stepVoyage(copy);
    r.stepVoyage(t);
    assert.equal(r.packWorld(copy), r.packWorld(t));
    assert.equal(r.packWorld(copy, true), r.packWorld(t, true));
  };
  const client = t.crew.find((m) => m.name === "quietkoala");
  advance(4935);
  assert(r.issueOrder(t, client.name, "laurel"));
  resume();
  advance(6462);
  resume();
  const maker = client.loomOrder.maker;
  assert.equal(t.crew.find((m) => m.name === maker).embroidery.client, client);
  resume();
  advance(6718);
  resume();
  assert.equal(client.loot.find((p) => p.item.base === "laurel").item.maker, maker);
  resume();
}
check(require("./rules.ts"));
check(Function(`${fs.readFileSync("orchard/dist/rules.js", "utf8")}\nreturn orchardRules`)());
console.log("Workshop claims, solo smith and paid loom restarts matched in both builds");
