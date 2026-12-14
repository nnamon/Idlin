const fs = require("node:fs");
const assert = require("node:assert/strict");
const names = fs
  .readFileSync("content/chat/crowd-15.txt", "utf8")
  .split("\n")
  .filter((line) => line.startsWith("names "))
  .flatMap((line) => line.split(" ").slice(1));
const source = ["world", "save"]
  .map((name) => fs.readFileSync(`orchard/${name}.js`, "utf8"))
  .join("\n");
const { valley, stepTown, packWorld, unpackWorld } = Function(
  `${source};return {valley,stepTown,packWorld,unpackWorld}`,
)();
const control = valley(names, true);
let restored = valley(names, true);
for (let tick = 1; tick <= 12000; tick++) {
  stepTown(control);
  stepTown(restored);
  if (tick % 120) continue;
  const text = packWorld(control);
  assert.ok(text === packWorld(restored), `Diverged before tick ${tick}`);
  restored = unpackWorld(text, names);
  assert.ok(packWorld(restored) === text, `Snapshot changed at tick ${tick}`);
}
assert.throws(() => unpackWorld(packWorld(control), names.slice(1)), /roster/);
console.log("100 save/resume checkpoints matched through tick", control.tick);
