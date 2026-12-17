// Run through the shared owner, broadcast and fresh replay in mantle-view.cjs --court.
const assert = require("node:assert/strict");
const fs = require("node:fs");
module.exports = (run, r) => {
  const names = fs
    .readFileSync("content/chat/crowd-15.txt", "utf8")
    .split("\n")
    .filter((l) => l.startsWith("names "))
    .flatMap((l) => l.split(" ").slice(1));
  const who = "quietkoala",
    friend = "moss_and_mud";
  const loom = run(names, who);
  loom.advance(4935);
  loom.order("laurel");
  loom.shot(4936, "order", 0, /Cloak ordered/i);
  loom.order("laurel");
  loom.shot(4937, "refund", 0);
  loom.order("laurel");
  loom.shot(6686, "weaving", 0, /Weaving/);
  const active = loom.save();
  loom.restart();
  loom.shot(6718, "cloak-before", 0, /Weaving/);
  loom.shot(6719, "cloak", 9, /Laurel cloak/i);
  const first = loom.save();
  const again = run(names, who, active);
  again.shot(6719, "interrupted", 9, /Cosmetic/);
  assert.equal(again.save(), first);
  loom.order("sash");
  loom.shot(6720, "sash-order", 0, /Sash ordered/i);
  loom.shot(10020, "sash-before", 0, /Weaving/);
  loom.shot(10021, "finished", 16, /Stagger/);
  loom.shot(10021, "clasp", 9, /Cosmetic/);
  const finished = loom.save();
  loom.order("store 7", "Ravenclaw_Rae");
  loom.order("give 7 " + who, "Ravenclaw_Rae");
  loom.order("accept 7");
  loom.order("wear 7");
  loom.shot(10022, "both", 9, /Covers #7/);
  loom.shot(10022, "covered", 7, /Covered #9/);
  const both = loom.save();
  const old = JSON.parse(both);
  delete old.town.nextRoll;
  delete old.town.woven;
  const bag = old.equipment.find((e) => e.owner === who);
  bag.bag = bag.bag.filter((p) => p.item.rarity !== "court");
  const legacy = run(names, who, JSON.stringify(old));
  legacy.shot(10022, "legacy", 0, /Silver sash/);
  loom.order("laurel");
  loom.shot(10023, "uncovered", 7, /mantle/i);
  loom.order("laurel");
  loom.order("store 16");
  loom.shot(10024, "store", 16, /stored/i);
  loom.order("wear 16");
  loom.shot(10025, "wear", 16, /worn/i);
  const gift = run(names, who, finished);
  gift.order("store 9");
  gift.order("give 9 " + friend);
  gift.shot(10022, "offer", 9, /Offered\s+moss_and_mud/i);
  gift.restart();
  gift.shot(10022, "restart", 9, /Offered/i);
  gift.order("accept 9", friend);
  gift.shot(10023, "accept", 9, /stored/i, friend);
  gift.order("wear 9", friend);
  gift.order("store 16");
  gift.order("give 16 " + friend);
  gift.order("accept 16", friend);
  gift.order("wear 16", friend);
  gift.shot(10024, "recipient", 16, /worn/i, friend);
  gift.shot(10024, "donor", 0);
  gift.shot(10700, "landing", 9, /worn/i, friend);
  gift.shot(10700, "landing-donor", 0);
  gift.shot(12602, "flood", 0, /Silver sash/i, friend);
  assert(gift.state().crew.find((m) => m.name === friend).rescue);
  const labels = names.map((n) => [n, n === friend ? "Reed" : n === who ? "Juniper" : n]);
  const renamed = run(names, who, finished);
  renamed.group.labels = labels;
  renamed.shot(10021, "rename", 9, /Reed/);
  const busy = run(names, who, first);
  busy.order("store 9");
  busy.order("give 9 " + friend);
  busy.order("sash", friend);
  busy.order("accept 9", friend);
  busy.shot(6720, "gift-in-commission", 9, /stored/i, friend);
  busy.shot(10080, "gift-finished", 0, /Silver sash/i, friend);
  const full = run(names, who, both);
  for (const [id, donor] of [
    [5, "dunkmaster3000"],
    [6, "joshyboy88"],
    [12, "xXxKittyKatxXx"],
  ]) {
    full.order("give " + id + " " + who, donor);
    full.order("accept " + id);
  }
  full.shot(10023, "full", 9, /Full/);
  for (const missed of [false, true]) {
    const loss = run(names, who, full.save());
    loss.advance(14488);
    for (const n of names) loss.order("recall", n);
    const scout = loss.state().expedition.crew.find((m) => m.name === who);
    if (missed)
      loss.advance(14488 + r.basinDeadline - Math.ceil(scout.deckPath.length / r.deckPace) - 20);
    for (const cmd of ["bow", "gather Opal", "push"]) loss.order(cmd);
    const probe = loss.state();
    while (probe.expedition && !probe.expedition.crew[scout.index].lostKit) r.stepVoyage(probe);
    assert(probe.expedition);
    const stage = missed ? "missed" : "fall";
    loss.shot(probe.tick - 1, stage + "-before", 0);
    loss.shot(probe.tick, stage, 0, /#16 Silver sash/i);
    loss.shot(17139, stage + "-return", 5, /stored/i);
  }
};
