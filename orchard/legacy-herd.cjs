// Reconstruct the old opening lifts up to a saved encounter. The order of
// kills determines which citizen receives each numbered drop.
module.exports = (runtime, names, tick, style, voyage = true) => {
  // Reproduce the original queue for the old Bindweed trade. Dispatch
  // changes who gets the numbered staff before this save is loaded.
  const rules = require("./rules.ts");
  const opening =
    style === "briar"
      ? require("./runtime.cjs").createRuntime({
          ...rules,
          formations: { ...rules.formations, yardWait: rules.formations.wait },
        })
      : runtime;
  const town = opening.valley(names, true);
  if (voyage) town.voyage = true;
  while (town.tick < tick) {
    const guard = town.packs[2];
    if (guard.guard === "keeper" && guard.spirits) soloKeeper(town);
    const front = town.packs[0];
    if (front.nova && guard.flankers && front.waiting) soloDen(town.packs);
    if (
      front.waiting &&
      front.flankers?.[0].max === 6 &&
      !front.nova &&
      !front.engine &&
      !front.thorns
    ) {
      delete front.flankers;
      front.health += 12;
    }
    opening.stepVoyage(town);
    if (town.tick === 1 && style)
      for (const m of town.crew) runtime.programs.edit(m, "else style " + style);
  }
  return runtime.unpackWorld(runtime.packWorld(town), names);
};

// Rebuild the pre-moth shield before first contact. Silencing both moths
// would grant the same second rare roll as the Rattle under test.
function soloKeeper(town) {
  const pack = town.packs[2];
  if (pack.guard !== "keeper" || !pack.spirits?.every((s) => s.health === s.max && s.aim === -1))
    throw Error("Expected an untouched keeper");
  pack.health += pack.spirits.reduce((total, s) => total + s.max, 0);
  delete pack.spirits;
  return town;
}
module.exports.soloKeeper = soloKeeper;

function soloDen(packs) {
  const den = packs[2];
  if (!packs[0].nova || !den.flankers?.every((cat) => cat.health === cat.max && cat.aim === -1))
    throw Error("Expected an untouched den");
  if (den.flankers[0].max === 6) den.health += 12;
  delete den.flankers;
}
module.exports.soloDen = soloDen;
