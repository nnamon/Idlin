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
  const find = (name, test) =>
    loom
      .state()
      .crew.find((m) => m.name === name)
      .loot.find(test).id;
  loom.advance(6719);
  const cloak = find(who, (p) => p.item.base === "laurel");
  loom.shot(6719, "cloak", cloak, /Laurel cloak/i);
  const first = loom.save();
  const again = run(names, who, active);
  again.shot(6719, "interrupted", cloak, /Cosmetic/);
  assert.equal(again.save(), first);
  loom.order("sash");
  loom.shot(6720, "sash-order", 0, /Sash ordered/i);
  loom.shot(10020, "sash-before", 0, /Weaving/);
  loom.advance(10021);
  const sash = find(who, (p) => p.item.base === "sash"),
    mantle = find("Ravenclaw_Rae", (p) => p.item.rarity === "tailored");
  loom.shot(10021, "finished", sash, /Stagger/);
  loom.shot(10021, "clasp", cloak, /Cosmetic/);
  const finished = loom.save();
  loom.order("store " + mantle, "Ravenclaw_Rae");
  loom.order("give " + mantle + " " + who, "Ravenclaw_Rae");
  loom.order("accept " + mantle);
  loom.order("wear " + mantle);
  loom.shot(10022, "both", cloak, new RegExp("Covers #" + mantle));
  loom.shot(10022, "covered", mantle, new RegExp("Covered #" + cloak));
  const both = loom.save();
  const old = JSON.parse(r.packWorld(require("./legacy-glass.cjs")(loom.state())));
  delete old.town.nextRoll;
  delete old.town.woven;
  const bag = old.equipment.find((e) => e.owner === who);
  bag.bag = bag.bag.filter((p) => p.item.rarity !== "court");
  const legacy = run(names, who, JSON.stringify(old));
  legacy.shot(10022, "legacy", 0, /Silver sash/);
  loom.order("laurel");
  loom.shot(10023, "uncovered", mantle, /mantle/i);
  loom.order("laurel");
  loom.order("store " + sash);
  loom.shot(10024, "store", sash, /stored/i);
  loom.order("wear " + sash);
  loom.shot(10025, "wear", sash, /worn/i);
  const gift = run(names, who, finished);
  gift.order("store " + cloak);
  gift.order("give " + cloak + " " + friend);
  gift.shot(10022, "offer", cloak, /Offered\s+moss_and_mud/i);
  gift.restart();
  gift.shot(10022, "restart", cloak, /Offered/i);
  gift.order("accept " + cloak, friend);
  gift.shot(10023, "accept", cloak, /stored/i, friend);
  gift.order("wear " + cloak, friend);
  gift.order("store " + sash);
  gift.order("give " + sash + " " + friend);
  gift.order("accept " + sash, friend);
  gift.order("wear " + sash, friend);
  gift.shot(10024, "recipient", sash, /worn/i, friend);
  gift.shot(10024, "donor", 0);
  gift.shot(10700, "landing", cloak, /worn/i, friend);
  gift.shot(10700, "landing-donor", 0);
  gift.shot(12602, "flood", 0, /Silver sash/i, friend);
  assert(gift.state().crew.find((m) => m.name === friend).rescue);
  const labels = names.map((n) => [n, n === friend ? "Reed" : n === who ? "Juniper" : n]);
  const renamed = run(names, who, finished);
  renamed.group.labels = labels;
  renamed.shot(10021, "rename", cloak, /Reed/);
  const busy = run(names, who, first);
  busy.order("store " + cloak);
  busy.order("give " + cloak + " " + friend);
  busy.order("sash", friend);
  busy.order("accept " + cloak, friend);
  busy.shot(6720, "gift-in-commission", cloak, /stored/i, friend);
  busy.shot(10080, "gift-finished", 0, /Silver sash/i, friend);
  const full = run(names, who, both);
  const gifts = ["dunkmaster3000", "joshyboy88", "xXxKittyKatxXx"].map((name) => [
    find(name, (p) => p.state === "stored" && ["charm", "padded_coat"].includes(p.item.base)),
    name,
  ]);
  for (const [id, donor] of gifts) {
    full.order("give " + id + " " + who, donor);
    full.order("accept " + id);
  }
  full.shot(10023, "full", cloak, /Full/);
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
    loss.shot(probe.tick, stage, 0, new RegExp("#" + sash + " Silver sash", "i"));
    loss.shot(17139, stage + "-return", gifts[0][0], /stored/i);
  }
};
