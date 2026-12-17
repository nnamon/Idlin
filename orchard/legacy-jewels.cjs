// Reconstruct the shared clasp and the unnumbered field receipt for old-save tests.
const loot = require("./loot.ts");
module.exports = (prior) => {
  require("./legacy-glass.cjs")(prior);
  delete prior.jeweled;
  for (const [i, m] of prior.crew.entries()) {
    const scout = prior.expedition?.crew[i];
    for (const p of m.loot ?? []) {
      if (p.item.rarity !== "guard") continue;
      const { kind } = p.item;
      const title = loot.describe(p).name;
      const label = "#" + p.id + " " + title;
      if (scout?.lostKit?.[label]) {
        delete scout.lostKit[label];
        scout.lostKit[title] = 1;
      }
      delete p.item.rarity;
      delete p.item.lines;
      delete p.item.base;
      delete p.item.finder;
      p.item.owner = m.name;
      p.item.id = JSON.stringify([m.name, kind]);
    }
    for (const person of [m, scout])
      if (person?.loot) person.loot = person.loot.filter((p) => !p.item.owner);
  }
  return prior;
};
