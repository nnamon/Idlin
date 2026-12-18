// Use mantle-view.cjs --jewel for the owner, broadcast and fresh replay.
const assert = require("node:assert/strict");
const { names } = require("./crew.cjs").readCrew();
module.exports = (run, r) => {
  const donor = "goofguy",
    guest = "OatmilkOtis",
    other = "quietkoala";
  const serial = (trip, who, kind = "drake") =>
    trip
      .state()
      .crew.find((m) => m.name === who)
      .loot.find((p) => p.item.kind === kind).id;
  const trip = run(names, other);
  trip.shot(7600, "carried", 0, /Copper scale/i);
  trip.shot(7601, "bank-kit", 0, /#\d+ Copper scale/i);
  trip.shot(7601, "bank", serial(trip, other), /Rank 1/i);
  trip.advance(11443);
  const id = serial(trip, donor);
  const bare = trip.save();
  trip.order("setAmber", donor);
  trip.shot(11444, "set", id, /Elite hit/i, donor);
  trip.order("store " + id, donor);
  trip.refuse(donor, "give " + id + " " + other);
  trip.order("give " + id + " " + guest, donor);
  trip.shot(11445, "offer", id, /Offered\s+OatmilkOtis/i, donor);
  trip.restart();
  trip.shot(11445, "restart", id, /Offered/i, donor);
  const renamed = run(names, donor, trip.save());
  renamed.group.labels = names.map((n) => [n, n === donor ? "Alder" : n === guest ? "Reed" : n]);
  renamed.shot(11445, "rename", id, /Offered\s+Reed/i);
  renamed.order("accept " + id, guest);
  renamed.shot(11446, "accept", id, /stored/i, guest);
  renamed.order("wear " + id, guest);
  renamed.shot(11447, "wear", id, /Alder/, guest);
  renamed.shot(11447, "donor", 0);
  const rival = serial(trip, other);
  trip.order("store " + rival);
  trip.order("give " + rival + " " + guest);
  trip.order("accept " + rival, guest);
  trip.refuse(guest, "accept " + id);
  trip.shot(11446, "duplicate", id, /Duplicate/i, donor);
  // Run the same elite fight twice with a traded scale. The companion
  // finishes the pack on the same swing in both runs.
  for (const amber of [false, true]) {
    const fight = run(names, guest, bare);
    if (amber) fight.order("setAmber", donor);
    fight.order("store " + id, donor);
    fight.order("give " + id + " " + guest, donor);
    fight.order("accept " + id);
    fight.order("wear " + id);
    fight.order("hunt second");
    const variant = amber ? "amber" : "bare";
    fight.advance(13959);
    assert.equal(fight.state().packs[2].health, 19);
    fight.shot(13960, variant + "-contact", id, /Copper scale/i);
    const state = fight.state();
    assert.equal(state.crew.find((m) => m.name === guest).contact, 13960);
    assert.equal(state.packs[2].health, amber ? 14 : 15);
    fight.shot(13983, variant + "-kill", 0);
    assert.equal(fight.state().packs[2].fall, 13983);

    const glass = run(names, guest, bare);
    const brooch = serial(glass, "pixel_pete", "keeper");
    if (amber) glass.order("setAmber", "pixel_pete");
    glass.order("store " + brooch, "pixel_pete");
    glass.order("give " + brooch + " " + guest, "pixel_pete");
    glass.order("accept " + brooch);
    glass.order("wear " + brooch);
    glass.order("hunt second");
    glass.shot(13983, variant + "-glass", 0, /River glass/i);
    assert.equal(glass.state().crew.find((m) => m.name === guest).load, amber ? 4 : 2);
  }
  const opal = run(names, "pixel_pete");
  opal.advance(2284);
  for (const [i, style] of ["bow", "briar", "sword"].entries()) {
    opal.order(style, names[i]);
    opal.order("gather Opal", names[i]);
  }
  opal.advance(11443);
  const wearer = opal.state().crew.find((m) => m.jewel?.rank === 2);
  const keeper = serial(opal, wearer.name, wearer.jewel.kind);
  opal.order("setOpal", wearer.name);
  opal.shot(11444, "opal", keeper, /Basin stagger/i, wearer.name);

  const kit = run(names, donor, bare);
  kit.order("setAmber");
  for (const [owner, kind] of [
    ["pixel_pete", "keeper"],
    ["LuckyLuka_", "veil"],
  ]) {
    const spare = serial(kit, owner, kind);
    kit.order("store " + spare, owner);
    kit.order("give " + spare + " " + donor, owner);
    kit.order("accept " + spare);
  }
  kit.shot(11444, "orders", 0, /Sun brooch/i);
  const three = kit.save();
  kit.order("jewel");
  kit.shot(11445, "cycle", 0, /Sun brooch/i);
  kit.order("storeJewel");
  kit.shot(11446, "removed", 0, /Stored/i);
  kit.order("jewel");
  kit.order("discard " + id);
  kit.shot(11447, "discard", 0, /Sun brooch/i);
  assert(!kit.state().crew.find((m) => m.name === donor).jewels.drake);
  for (const stage of ["fall", "missed", "return"]) {
    const field = run(names, donor, three);
    field.advance(14488);
    for (const n of names) field.order("recall", n);
    const scout = field.state().expedition.crew.find((m) => m.name === donor);
    if (stage === "return") {
      field.shot(14489, "inactive", id, /Inactive/);
      field.shot(17139, stage, id, /worn/i);
      continue;
    }
    if (stage === "missed")
      field.advance(14488 + r.basinDeadline - Math.ceil(scout.deckPath.length / r.deckPace) - 20);
    for (const cmd of ["bow", "gather Opal", "push"]) field.order(cmd);
    const state = field.state();
    while (state.expedition && !state.expedition.crew[scout.index].lostKit) r.stepVoyage(state);
    assert.equal(state.expedition?.crew[scout.index].lostKit["#" + id + " Copper scale"], 1, stage);
    field.shot(state.tick - 1, stage + "-before", 0, /Copper scale/i);
    field.shot(state.tick, stage, 0, new RegExp("#" + id + " Copper scale", "i"));
    field.restart();
    field.shot(17139, stage + "-return", serial(field, donor, "keeper"), /stored/i);
    assert(!field.state().crew.find((m) => m.name === donor).jewels.drake);
  }
  const nine = Array.from({ length: 9 }, (_, i) => "Demo0" + (i + 1));
  const ferry = run(nine, "Demo05");
  ferry.advance(8000);
  for (const n of nine) ferry.order("hunt second", n);
  ferry.advance(8500);
  const scale = serial(ferry, "Demo07");
  ferry.order("store " + scale, "Demo07");
  ferry.order("give " + scale + " Demo05", "Demo07");
  ferry.order("accept " + scale);
  ferry.order("wear " + scale);
  ferry.shot(9753, "flood-before", 0, /Copper scale/i);
  const before = ferry.state();
  assert(before.crew[4].find);
  ferry.shot(9754, "flood", 0, /Copper scale/i);
  const after = ferry.state();
  assert(after.crew[4].rescue);
  assert.equal(after.crew[4].find, null);
  assert.equal(after.nextLoot, before.nextLoot);
  assert.equal(after.crew[4].jewel.kind, "drake");
  const layers = run(names, other);
  layers.advance(4935);
  layers.order("laurel");
  layers.advance(6719);
  layers.order("sash");
  layers.advance(10021);
  const mantle = layers
    .state()
    .crew.find((m) => m.name === "Ravenclaw_Rae")
    .loot.find((p) => p.item.rarity === "tailored").id;
  layers.order("store " + mantle, "Ravenclaw_Rae");
  layers.order("give " + mantle + " " + other, "Ravenclaw_Rae");
  layers.order("accept " + mantle);
  layers.order("wear " + mantle);
  layers.order("setAmber");
  layers.advance(10022);
  const scaleId = serial(layers, other);
  layers.shot(10022, "layers", scaleId, /Amber/i);
  const kitBefore = layers.state();
  const converted = run(names, other, r.packWorld(require("./legacy-jewels.cjs")(kitBefore)));
  converted.restart();
  converted.shot(10022, "legacy", 0, /Copper scale/i);
  layers.order("storeJewel");
  layers.shot(10023, "unpin", scaleId, /stored/i);
  layers.order("jewel");
  layers.shot(10024, "repin", scaleId, /worn/i);
  layers.order("laurel");
  layers.shot(10025, "mantle-sash", scaleId, /Amber/i);
  layers.order("sash");
  layers.shot(10026, "mantle", scaleId, /Amber/i);
  layers.order("store " + mantle);
  layers.order("sash");
  layers.shot(10027, "sash", scaleId, /Amber/i);
  const full = run(names, "pixel_pete", bare);
  full.advance(31522);
  full.shot(31522, "full", serial(full, "pixel_pete"), /Rank 2/i);
  const crowd = run(
    Array.from({ length: 64 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0")),
    "Demo43",
  );
  crowd.shot(19965, "no-gain-before", 0, /Copper scale/i, "Demo25");
  const same = serial(crowd, "Demo25");
  crowd.shot(19966, "no-gain", same, /scale/i, "Demo25");
  const repeat = crowd.state();
  assert(!repeat.news.some((m) => m.name === "Demo25" && m.reason === "jewel"));
  assert(repeat.news.some((m) => m.name === "Demo11" && m.reason === "jewel"));
  assert(repeat.highlights.some((m) => m.name === "Demo58" && m.reason === "jewel"));
  crowd.advance(47839);
  const pin = serial(crowd, "Demo43", "keeper");
  crowd.shot(47839, "upgrade-before", pin, /Laurel pin/i);
  crowd.shot(47840, "upgrade", pin, /Sun brooch/i);
  assert.equal(serial(crowd, "Demo43", "keeper"), pin);
  assert(crowd.state().highlights.some((m) => m.name === "Demo43" && m.reason === "jewel"));
};
