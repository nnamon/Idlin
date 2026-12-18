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
    const front = town.packs[0];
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
