const assert = require("node:assert/strict");
const fs = require("node:fs");
const { names } = require("./crew.cjs").readCrew();
const native = require("./runtime.cjs");
const { valley, stepVoyage } = native;
const makeLabel = Function(
  "recipes",
  "activityLabel",
  fs.readFileSync("orchard/band.js", "utf8") + "\nreturn workerActivity",
);
const rules = require("./rules.ts");
const label = makeLabel(rules.recipes, (text) => text);
const browser = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();

for (const build of [rules, browser]) {
  const { landingRecipe, recipes, batchCost } = build.recipes;
  assert.equal(landingRecipe(2), recipes["still-v1"]);
  assert.equal(landingRecipe(3), recipes["forge-v1"]);
  assert.equal(landingRecipe(4), undefined);
  const runtime = native.createRuntime(build);
  for (const [size, raised] of [
    [9, 507],
    [10, 891],
  ]) {
    const roster = names.slice(0, size);
    const town = runtime.valley(roster, true);
    town.voyage = true;
    const paid = new Map();
    while (town.tick < raised) {
      runtime.stepVoyage(town);
      for (const m of town.crew) {
        const recipe = landingRecipe(m.role);
        if (!recipe || !m.load || paid.has(m.role)) continue;
        assert.equal(batchCost(recipe, size), size === 9 ? 1 : 2);
        assert.equal(m.action, recipe.working);
        paid.set(m.role, runtime.packWorld(town));
      }
    }
    assert.equal(town.raises, 1);
    assert.equal(town.open, town.duration);
    assert.equal(paid.size, 2);
    for (const save of paid.values()) {
      const resumed = runtime.unpackWorld(save, roster);
      while (resumed.tick < raised) runtime.stepVoyage(resumed);
      assert.equal(runtime.packWorld(resumed), runtime.packWorld(town));
    }
  }

  // A cost known only to the recipe must reach both the owner and the band.
  const trial = { ...recipes["still-v1"], largeCrewCost: 3, stopAt: 2 };
  const book = {
    ...build.recipes,
    landingRecipe: (role) => (role === 2 ? trial : landingRecipe(role)),
  };
  const owner = native.createRuntime({ ...build, recipes: book });
  const activity = makeLabel(book, (text) => text);
  const town = owner.valley(names, true);
  town.voyage = true;
  while (town.tick < 250) owner.stepVoyage(town);
  // Give the idle forge hand a second place at the still.
  const [first, second] = town.crew.filter((m) => m.role === 2 || m.role === 3);
  const road = town.crew.find((m) => m.role === 2).road;
  for (const hand of [first, second]) Object.assign(hand, { role: 2, road, action: trial.idle });
  town.oil = 2;
  assert.equal(activity(town, first), "Waiting for 1 more oil");
  owner.stepVoyage(town);
  assert.equal(town.oil, 2);
  town.oil = 4;
  town.fuel = 2;
  assert.equal(activity(town, first), "Fuel store full");
  owner.stepVoyage(town);
  assert.equal(town.oil, 4);
  town.fuel = 1;
  assert.equal(activity(town, first), "Oil ready");
  assert.equal(activity(town, second), "Waiting for 2 more oil");
  owner.stepVoyage(town);
  assert.equal(town.oil, 1);
  assert.equal(first.action, "Refining oil");
  assert.equal(second.action, "Tending the still");
  // Another delivery fills the store while the first hand is still walking.
  town.fuel = 2;
  while (first.load && town.tick < 370) owner.stepVoyage(town);
  assert.equal(first.load, 0);
  assert.equal(town.fuel, 3);
}

for (const [role, action, input, output, full, ready] of [
  [2, "Tending the still", "oil", "fuel", "Fuel store full", "Oil ready"],
  [3, "Tending the forge", "iron", "parts", "Fittings store full", "Iron ready"],
]) {
  for (const size of [6, 9, 10, 20]) {
    const crew = Array.from({ length: size }, () => ({ role: 0, action: "Waiting" }));
    const hands = [crew[1], crew[4]];
    for (const m of hands) Object.assign(m, { role, action });
    const batch = size < 10 ? 1 : 2;
    for (const stock of [0, 1, 2, 3, 4])
      for (const count of [2, 3]) {
        const town = { crew, phase: "landing", [input]: stock, [output]: count };
        for (const [i, m] of hands.entries()) {
          const left = stock % batch;
          const wait =
            batch === 1 ? "Waiting for " : left ? "Waiting for 1 more " : "Waiting for 2 ";
          assert.equal(
            label(town, m),
            count === 3 ? full : stock >= batch * (i + 1) ? ready : wait + input,
          );
          assert.equal(label({ ...town, phase: "boarding" }, m), action);
        }
      }
  }
}

let readyCount = 0,
  idleCount = 0;
for (let size = 1; size <= 20; size++) {
  const town = valley(names.concat(["A", "B", "C", "D", "E"]).slice(0, size), true);
  town.voyage = true;
  // An earlier carrier can deliver a batch and the worker can use it
  // on the same tick, leaving no change in the end-of-tick total.
  const changed = new Set();
  for (const key of ["oil", "iron", "fuel", "parts"]) {
    let stock = town[key];
    Object.defineProperty(town, key, {
      get: () => stock,
      set(value) {
        if (key === "oil" || key === "iron" ? value > stock : value < stock) changed.add(key);
        stock = value;
      },
    });
  }
  while (town.tick < 13000) {
    const checks = [];
    if (town.phase === "landing")
      for (const m of town.crew) {
        const still = m.role === 2;
        if (
          !(still || m.role === 3) ||
          m.action !== (still ? "Tending the still" : "Tending the forge")
        )
          continue;
        const ready = label(town, m) === (still ? "Oil ready" : "Iron ready");
        checks.push({
          m,
          ready,
          active: still ? "Refining oil" : "Forging fittings",
          input: still ? "oil" : "iron",
          output: still ? "fuel" : "parts",
        });
      }
    changed.clear();
    stepVoyage(town);
    for (const { m, ready, active, input, output } of checks) {
      if (ready) {
        assert.equal(m.action, active);
        readyCount++;
      } else if (!changed.has(input) && !changed.has(output)) {
        assert.notEqual(m.action, active);
        idleCount++;
      }
    }
  }
}
assert.ok(readyCount > 0 && idleCount > 0);
console.log("Workshop next ticks matched", { readyCount, idleCount });
