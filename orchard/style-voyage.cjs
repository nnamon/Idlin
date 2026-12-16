const assert = require("node:assert/strict");
const r = require("./runtime.cjs"),
  loot = require("./loot.ts"),
  base = require("./crew.cjs").readCrew().names;
// These crews bank a matching drop at each unlock. Branch at the same
// travel save for the two fights so the other hunters and orders agree.
const runs = {
  Critical: [5, "moss_and_mud5"],
  Sword: [40, "OatmilkOtis", "E40", "brb_snacks"],
  Bow: [1, "OatmilkOtis", "Ravenclaw_Rae", "frogsong_"],
  Musket: [0, "OatmilkOtis", "brb_snacks", "B"],
  Briar: [9, "moss_and_mud9", "pixel_pete9", "joshyboy889"],
};
function samples(style) {
  const [seed, ...hunters] = runs[style];
  const critical = style === "Critical";
  if (critical) style = "Sword";
  const names = base
    .map((n) => (critical || style === "Briar" ? n + seed : n))
    .concat(["A", "B", "C", "D", "E" + seed]);
  const town = r.valley(names, true);
  town.voyage = true;
  const order = (world, name, text) =>
    assert.ok(r.issueOrder(world, name, text), name + " " + text);
  if (!critical) for (const m of town.crew) order(town, m.name, style.toLowerCase());
  const kept = new Map(),
    levels = [1, 20, 45],
    result = [];
  let last;
  while (town.tick < 100000 && result.length < hunters.length) {
    r.stepVoyage(town);
    if (town.expedition || town.phase !== "travel" || last === town.journeys) continue;
    last = town.journeys;
    for (const m of town.crew)
      for (const p of [...(m.loot ?? [])]) {
        if (p.state !== "stored") continue;
        const level = p.item.level;
        if (
          (!critical || p.id === 5) &&
          levels.includes(level) &&
          loot.weaponStyle(p) === style &&
          !kept.has(level)
        )
          kept.set(level, [m.name, p.id]);
        if (kept.get(level)?.[1] !== p.id) order(town, m.name, "discard " + p.id);
      }
    const i = result.length,
      level = levels[i],
      name = hunters[i];
    if (!kept.has(level)) continue;
    const t = r.unpackWorld(r.packWorld(town), names);
    const accept = (tier) => {
      const [from, id] = kept.get(tier);
      if (from !== name) {
        order(t, from, "give " + id + " " + name);
        order(t, name, "accept " + id);
      }
      return id;
    };
    if (i) order(t, name, "wear " + accept(levels[i - 1]));
    const id = accept(level);
    const before = r.packWorld(t);
    order(t, name, "wear " + id);
    const after = r.packWorld(t);
    const fight = (save) => {
      const world = r.unpackWorld(save, names),
        hunter = world.crew.find((m) => m.name === name);
      let first,
        damage,
        contacts = 0;
      const frames = [];
      while (world.tick < t.tick + 1600) {
        const pack = world.packs[0],
          xp = hunter.xp?.hunting ?? 0;
        r.stepVoyage(world);
        if (hunter.contact === world.tick && hunter.role === 5) {
          if (!first) {
            first = world.tick;
            // The first contact is nonlethal. Four XP are awarded per
            // point actually taken, separately for each hunter.
            assert.equal(pack.rank, 0);
            damage = (hunter.xp.hunting - xp) / 4;
          }
          contacts++;
          frames.push(r.packWorld(world, true));
        }
        if (first && pack.rank) return { first, damage, contacts, end: world.tick, frames };
      }
      throw Error(style + " " + level + " " + name + " " + t.tick);
    };
    const prior = fight(before),
      current = fight(after);
    result.push({ name, id, level, before, after, prior, current });
  }
  assert.equal(result.length, hunters.length);
  return { names, result };
}
module.exports = { samples, runs };
