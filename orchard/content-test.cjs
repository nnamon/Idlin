const assert = require("node:assert/strict");
const fs = require("node:fs");
const { names } = require("./crew.cjs").readCrew();
const { valley, stepTown, packWorld, unpackWorld, newPacks } = require("./runtime.cjs");
const content = require("./content.ts");
const bundled = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules.content",
)();
assert.deepEqual(content.circuit, bundled.circuit);
for (const [index, stop] of content.circuit.entries()) {
  const packs = newPacks(index);
  assert.equal(packs[0].engine, stop.engine);
  assert.equal(packs[2].guard, stop.guard);
}
for (const rules of [content, bundled]) {
  const stop = { ...rules.circuit[2], id: "test-valley" };
  assert.throws(() => rules.defineCircuit([]), /Empty circuit/);
  for (const patch of [{ pace: 1 }, { at: Infinity }, { radius: Infinity }])
    assert.throws(
      () => rules.defineCircuit([{ ...stop, hazard: { ...stop.hazard, ...patch } }]),
      /Invalid hazard/,
    );
  for (const packs of [
    [null, {}, {}],
    [{}, {}, 1],
    [{}, [], {}],
  ])
    assert.throws(() => rules.validateEvents(stop, packs, 1, names), /Invalid encounter/);
  const extended = rules.defineCircuit([stop, ...rules.circuit]);
  rules.validateEvents(extended[0], [{}, {}, { valve: { by: names[0], started: 1 } }], 2, names);
  assert.throws(
    () => rules.validateEvents(extended[1], [{}, {}, { valve: { by: names[0] } }], 2, names),
    /Invalid discharge/,
  );
  assert.throws(() => rules.defineCircuit([stop, stop]), /Invalid stop/);
  assert.throws(() => rules.defineCircuit([{ ...stop, guard: "missing" }]), /Invalid stop/);
  assert.throws(
    () => rules.defineCircuit([{ ...stop, hazard: { ...stop.hazard, pace: 0 } }]),
    /Invalid hazard/,
  );
}
// A legacy graph with two shared routes, a shared point and a back reference.
// The first dynamic record was at index 132 in the original format.
const fixture = [
  {
    tick: 1,
    journeys: 0,
    crew: [133],
    packs: [134],
    path: [0],
    other: [13],
    start: [14],
    self: [132],
  },
  [],
  [[135], [136], [137]],
  {},
  {},
  {},
];
for (let id = 0; id < 132; id++) fixture[0]["slot" + id] = [id];
assert.throws(() =>
  unpackWorld(
    JSON.stringify([{ ...fixture[0], path: ["orchard/press"] }, ...fixture.slice(1)]),
    [],
  ),
);
const migrated = unpackWorld(JSON.stringify(fixture), []);
assert.equal(migrated.self, migrated);
assert.equal(migrated.start, migrated.path.points[0]);
const records = JSON.parse(packWorld(migrated));
const ids = Array.from({ length: 132 }, (_, i) => records[0]["slot" + i][0]);
assert.ok(ids.every((id) => typeof id === "string"));
assert.equal(new Set(ids).size, 132);
assert.deepEqual(records[0].path, ["orchard/press"]);
assert.deepEqual(records[0].other, ["winter/shelf"]);
assert.deepEqual(records[0].self, [0]);
assert.equal(records[0].$schema, 2);
for (const patch of [
  { $schema: 3 },
  { $stop: "mere" },
  { path: ["missing"] },
  { path: [-1] },
  { path: [1, 2] },
  { path: [99999] },
  { path: [false] },
]) {
  assert.throws(
    () => unpackWorld(JSON.stringify([{ ...records[0], ...patch }, ...records.slice(1)]), []),
    /schema|circuit|reference/,
  );
}
const source = (name) => fs.readFileSync("orchard/" + name + ".js", "utf8");
const makeReader = Function(
  "orchardRules",
  source("world") +
    '\nnamedRoute("extra", [[5,6],[7,8]]);\nconst entries = [...fixedPaths].reverse(); fixedPaths.clear(); for (const [id,path] of entries) fixedPaths.set(id,path);\n' +
    source("save") +
    "\nreturn {packWorld,unpackWorld,roads}",
);
const reordered = makeReader(require("./rules.ts"));
const again = reordered.unpackWorld(JSON.stringify(fixture), []);
assert.equal(again.path, reordered.roads[0]);
const world = valley(names, true);
for (let i = 0; i < 610; i++) stepTown(world);
const text = packWorld(world);
assert.equal(reordered.packWorld(reordered.unpackWorld(text, names)), text);
console.log("Legacy routes, reordered landmarks, stop definitions and invalid references passed");
