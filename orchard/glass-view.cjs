// Run with mantle-view.cjs --glass. --control uses the slot-only build.
const assert = require("node:assert/strict");
const { names } = require("./crew.cjs").readCrew();
module.exports = (run, r, control) => {
  const runner = "SirNapsAlot",
    blade = "dunkmaster3000",
    hunter = "joshyboy88";
  const serial = (trip, who) =>
    control
      ? 0
      : trip
          .state()
          .crew.find((m) => m.name === who)
          .loot.find((p) => p.item.rarity === "glass").id;
  function card(trip, tick, stage, who, pattern) {
    trip.advance(tick);
    trip.shot(tick, stage, serial(trip, who), control ? null : pattern, who);
  }
  const trip = run(names, runner);
  trip.shot(5056, "first-before", 0);
  trip.restart();
  card(trip, 5057, "first", runner, /Ice cleats/i);
  trip.shot(5057, "first-row", 0, control ? null : /#\d+ Runner’s kit/i);
  if (!control) trip.refuse(runner, "store " + serial(trip, runner));
  card(trip, 6584, "upgrade-before", runner, /Ice cleats/i);
  card(trip, 6585, "upgrade", runner, /Pack harness/i);
  card(trip, 6590, "edge-one", hunter, /Glass inlay/i);
  card(trip, 8239, "runner-full", "pixel_pete", /Pack harness/i);
  trip.advance(10170);
  for (const stored of [false, true]) {
    if (control && stored) continue;
    const fight = run(names, hunter, trip.save());
    if (stored) fight.order("store " + serial(fight, hunter));
    const tag = stored ? "fight-stored" : "fight";
    card(fight, 10171, tag + "-kit", hunter, stored ? /stored/i : /worn/i);
    fight.shot(10689, tag + "-hit", 0);
    fight.shot(10715, tag + "-kill", 0);
    if (stored) {
      assert.equal(fight.state().packs[0].health, 1);
      fight.shot(10720, tag + "-end", 0);
    }
    assert.equal(fight.state().packs[0].fall, stored ? 10720 : 10715);
  }
  // Keep the pack and the other hunter fixed in both runs.
  for (const stored of [false, true]) {
    if (control && stored) continue;
    const hunt = run(names, hunter, trip.save());
    hunt.order("trail");
    if (stored) hunt.order("store " + serial(hunt, hunter));
    const tag = stored ? "trail-stored" : "trail";
    hunt.shot(10654, tag + "-hit", 0);
    hunt.shot(10707, tag + "-kill", 0);
    if (stored) hunt.shot(10720, tag + "-end", 0);
    assert.equal(hunt.state().packs[0].fall, stored ? 10720 : 10707);
  }
  trip.advance(13128);
  const pattern = run(names, runner, trip.save());
  pattern.order("kit");
  pattern.shot(13129, "preference", 0);
  card(pattern, 17260, "pattern-before", runner, /Runner’s kit/i);
  card(pattern, 17261, "pattern", runner, /Glass blade/i);
  trip.advance(13411);
  for (const who of [blade, "pixel_pete"]) {
    const tag = who === blade ? "blade" : "runner",
      change = run(names, who, trip.save()),
      id = serial(change, who);
    card(change, 13411, tag + "-worn", who, /worn/i);
    if (!control) change.order("store " + id);
    card(change, 13412, tag + "-store", who, /stored/i);
    change.shot(13412, tag + "-rows", 0);
    if (!control) change.order("wear " + id);
    card(change, 13413, tag + "-wear", who, /worn/i);
  }
  for (const stored of [false, true])
    for (const missed of [false, true]) {
      if (control && stored) continue;
      const field = run(names, blade, trip.save()),
        id = serial(field, blade);
      const tag = (stored ? "safe-" : "") + (missed ? "missed" : "fall");
      if (stored) field.order("store " + id);
      field.advance(14488);
      for (const n of names) field.order("recall", n);
      if (!missed && !stored) {
        if (!control) field.refuse(blade, "store " + id);
      }
      const scout = field.state().expedition.crew.find((m) => m.name === blade);
      const start = 14488 - field.state().expedition.tick;
      if (missed)
        field.advance(start + r.basinDeadline - Math.ceil(scout.deckPath.length / r.deckPace) - 20);
      for (const cmd of ["bow", "gather Opal", "push"]) field.order(cmd);
      if (!missed && !stored) card(field, 14489, "inactive", blade, /Inactive/i);
      const probe = field.state();
      while (
        probe.expedition &&
        !["stranded", "fallen"].includes(probe.expedition.crew[scout.index].state)
      )
        r.stepVoyage(probe);
      assert(probe.expedition);
      const tick = probe.tick;
      field.shot(tick - 1, tag + "-before", 0);
      field.shot(tick, tag, 0, stored || control ? null : /#\d+ Glass blade/i);
      const fallen = field.state().expedition.crew[scout.index];
      assert.equal(fallen.state, missed ? "stranded" : "fallen");
      if (!control)
        assert.equal(fallen.lostKit?.["#" + id + " Glass blade"], stored ? undefined : 1);
      field.restart();
      field.shot(
        start + r.basinDeadline + 1,
        tag + "-return",
        stored ? id : 0,
        stored ? /stored/i : null,
      );
      if (!missed && !stored) card(field, 19089, "replacement", blade, /Glass blade/i);
    }
  const late = Array.from({ length: 22 }, (_, i) => "Demo" + (16 + i)),
    town = r.valley(names, true);
  town.voyage = true;
  while (town.tick < 11039)
    r.stepVoyage(town, town.tick > 10000 && town.crew.length === 15 ? late : []);
  const client = "Demo18",
    maker = "pixel_pete",
    loan = run(names, client, r.packWorld(town), late);
  loan.order("lend", maker);
  loan.order("borrow");
  loan.shot(11526, "loan-lace", 0);
  card(loan, 11526, "loan-maker", maker, /Runner’s kit/i);
  loan.shot(11570, "loan-before", 0);
  loan.restart();
  card(loan, 11571, "loan", client, /glass/i);
  if (!control) loan.refuse(client, "store " + serial(loan, client));
  for (let i = 0; i < 2; i++) loan.order("duty");
  loan.shot(12872, "debt", 0);
  if (!control) loan.order("store " + serial(loan, client));
  loan.shot(12873, "debt-store", 0);
  if (!control) loan.order("wear " + serial(loan, client));
  loan.shot(12874, "debt-wear", 0);
  for (let i = 0; i < 2; i++) loan.order("trail");
  loan.shot(14000, "paid", 0);
  assert.equal(loan.state().crew.find((m) => m.name === client).creditor ?? null, null);
  const loaded = r.valley(names, true);
  loaded.voyage = true;
  while (loaded.tick < 5056) r.stepVoyage(loaded);
  require("./glass-bag.cjs")(require("./rules.ts"), loaded, runner);
  const full = run(names, runner, r.packWorld(loaded));
  full.shot(5056, "full-before", 0);
  card(full, 5057, "full", runner, /Ice cleats/i);
  const crowd = run(
    Array.from({ length: 64 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0")),
    "Demo51",
  );
  crowd.shot(4764, "crowd-before", 0);
  card(crowd, 4765, "crowd", "Demo51", /Ice cleats/i);
  if (!control) {
    const converted = run(names, runner, r.packWorld(require("./legacy-glass.cjs")(trip.state())));
    converted.restart();
    card(converted, 13411, "converted", blade, /Glass blade/i);
    const graph = run(names, runner, r.packGraph(require("./legacy-glass.cjs")(trip.state())));
    card(graph, 13411, "graph", blade, /Glass blade/i);
    const publicView = run(names, blade, trip.save());
    publicView.shot(13411, "old-frame", 0, /Glass inlay/i);
    const frame = r.packWorld(require("./legacy-glass.cjs")(trip.state()), true);
    publicView.group.start = frame;
    publicView.group.shots[0].frame = frame;
  }
  const nine = Array.from({ length: 9 }, (_, i) => "Demo0" + (i + 1)),
    ferry = run(nine, "Demo05");
  ferry.advance(8000);
  for (const n of nine) ferry.order("hunt second", n);
  ferry.shot(9763, "flood-before", 0);
  ferry.shot(9764, "flood-secured", 0);
  assert(ferry.state().crew[4].rescue);
  assert(ferry.state().crew[4].inlay || ferry.state().crew[4].grip);
};
