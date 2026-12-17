// Fill all twelve existing places just before a paid fitting.
const assert = require("node:assert/strict");
module.exports = (rules, town, name) => {
  const m = town.crew.find((m) => m.name === name);
  const { loot, jewels, court } = rules;
  for (let i = 0; i < 6; i++) loot.drop(town, m);
  loot.bank(m);
  m.fur = 1;
  m.stash++;
  town.glass++;
  assert(loot.fitMantle(town, m));
  for (const kind of ["laurel", "sash"]) {
    const maker = town.crew[0].name;
    m.loomOrder = { kind, maker };
    assert(court.finish(town, m, kind, maker));
  }
  for (const kind of ["drake", "keeper", "veil"]) {
    m.find = { kind, rank: 1 };
    assert(jewels.bank(town, m));
  }
  assert.equal(m.loot.length, 12);
  return town;
};
