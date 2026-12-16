const assert = require("node:assert/strict");
const fs = require("node:fs");
const { names } = require("./crew.cjs").readCrew();
const { valley, stepVoyage } = require("./runtime.cjs");
const label = Function(
  "activityLabel",
  fs.readFileSync("orchard/band.js", "utf8") + "\nreturn workerActivity",
)((text) => text);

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
