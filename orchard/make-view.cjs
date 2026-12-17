// Run through mantle-view.cjs --make. The control uses the same crew,
// stock and direct orders without a make program.
const assert = require("node:assert/strict");
const { names } = require("./crew.cjs").readCrew();
module.exports = (run, r) => {
  const demo = (n) => Array.from({ length: n }, (_, i) => "Demo" + String(i + 1).padStart(2, "0"));
  for (const active of [false, true]) {
    const tag = active ? "" : "control-";
    const stocked = (roster = names) => {
      const t = r.valley(roster, true);
      t.voyage = true;
      while (t.tick < 1700) r.stepVoyage(t);
      t.oil = t.iron = 10;
      while (t.tick < (roster.length === 64 ? 2200 : 2000)) r.stepVoyage(t);
      for (const m of t.crew) m.preference = -1;
      return run(roster, t.crew[9]?.name ?? t.crew[0].name, r.packWorld(t));
    };
    const kiln = stocked();
    kiln.advance(5700);
    if (active) kiln.order("rule make glass if iron>0");
    kiln.advance(6233);
    const maker = kiln.state().kiln.maker.name;
    assert.equal(maker, active ? "moss_and_mud" : "OatmilkOtis");
    kiln.restart();
    for (const [tick, stage] of [
      [6321, "approach"],
      [6363, "fuel"],
      [6400, "mould"],
      [6423, "carry"],
      [6457, "drum"],
      [6473, "before"],
      [6474, "cast"],
      [6490, "control-cast"],
      [6520, "home"],
    ]) {
      kiln.shot(tick, tag + "kiln-" + stage, 0, null, maker);
      if (tick === 6363 || tick === 6457) kiln.restart();
    }
    kiln.shot(7832, tag + "use-before", 0, null, "moss_and_mud");
    kiln.shot(7833, tag + "use", 0, null, "moss_and_mud");
    const loom = run(names, "quietkoala");
    loom.advance(4935);
    loom.order("laurel");
    loom.order("else bench bank", "pixel_pete");
    if (active) loom.order("rule make weave if orders>0", "moss_and_mud");
    loom.advance(6463);
    const weaver = loom.state().crew[11].loomOrder.maker;
    assert.equal(weaver, active ? "moss_and_mud" : "pixel_pete");
    loom.restart();
    loom.shot(6588, tag + "loom-walk", 0, null, weaver);
    loom.shot(6686, tag + "loom-work", 0, null, weaver);
    loom.shot(6718, tag + "loom-before", 0, /Weaving/i);
    const renamed = run(names, "quietkoala", loom.save());
    renamed.group.labels = names.map((n) => [n, n === weaver ? "Alder" : n]);
    renamed.shot(6718, tag + "rename-weaving", 0, /Alder/);
    loom.advance(6719);
    const id = loom.state().crew[11].loot.find((p) => p.item.base === "laurel").id;
    loom.shot(6719, tag + "loom-card", id, new RegExp(weaver, "i"));
    loom.shot(6719, tag + "loom-kit", 0);
    renamed.shot(6719, tag + "rename-finish", id, /Alder/);
    const after = run(names, "quietkoala", loom.save());
    after.group.labels = names.map((n) => [n, n === weaver ? "Reed" : n]);
    after.shot(6719, tag + "rename-card", id, /Reed/);
    after.shot(6719, tag + "rename-kit", 0);
    const late = stocked();
    late.advance(6457);
    if (active) late.order("else make glass");
    late.shot(6490, tag + "late-edit", 0, null, "OatmilkOtis");
    late.shot(7922, tag + "late-next", 0);
    assert.equal(late.state().kiln.maker.index, active ? 9 : 2);
    const reserve = stocked();
    reserve.advance(6232);
    for (const key of ["bench", "stock", "occupied"]) {
      const state = reserve.state();
      if (key === "stock") state.oil = 0;
      const who = state.crew[key === "bench" ? 0 : 9].name;
      const held = run(names, who, r.packWorld(state));
      if (active) {
        held.order("else make glass");
        if (key === "occupied") held.order("else make glass", "OatmilkOtis");
      }
      held.shot(6457, tag + "held-" + key, 0);
      if (active)
        assert.equal(
          r.programs.inspect(
            held.state().crew.find((m) => m.name === who),
            "make",
          ).last.applied,
          "default",
        );
    }
    const duel = stocked();
    for (const m of duel.state().crew) duel.order("else bench bank", m.name);
    duel.advance(4935);
    duel.order("laurel", "quietkoala");
    if (active)
      for (const who of ["moss_and_mud", "quietkoala"]) {
        duel.order("rule make weave if orders>0", who);
        duel.order("rule make glass if held<3", who);
      }
    duel.shot(6455, tag + "contest-kiln", 0);
    duel.shot(6455, tag + "contest-loom", 0, null, "quietkoala");
    if (active) assert.equal(duel.state().kiln.maker.name, "moss_and_mud");
    for (const n of [1, 64]) {
      const group = stocked(demo(n));
      group.advance(n === 1 ? 7000 : 5800);
      if (active) group.order("rule make glass if iron>0");
      group.shot((n === 1 ? 8187 : 7236) + 224, tag + (n === 1 ? "solo" : "crowd-64"), 0);
    }
  }
};
