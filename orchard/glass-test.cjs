const assert = require("node:assert/strict");
const fs = require("node:fs");
const native = require("./runtime.cjs");
const { names } = require("./crew.cjs").readCrew();

function run(rules) {
  const r = native.createRuntime(rules),
    { glass } = rules;
  let t = r.valley(names, true),
    late = [];
  t.voyage = true;
  const advance = (tick) => {
    while (t.tick < tick) r.stepVoyage(t, t.tick > 10000 && t.crew.length === 15 ? late : []);
  };
  const get = (name) => t.crew.find((m) => m.name === name);
  const kit = (name) => glass.find(get(name));
  const cmd = (name, order, ok = true) =>
    assert.equal(r.issueOrder(t, name, order), ok, `${order} at ${t.tick}`);
  function reload() {
    const save = r.packWorld(t);
    t = r.unpackWorld(save, names, late);
    assert.equal(r.packWorld(t) === save, true);
    const frame = r.packWorld(t, true);
    assert.equal(r.packWorld(r.unpackWorld(frame, names, late, true), true) === frame, true);
  }
  const runner = "SirNapsAlot",
    blade = "dunkmaster3000",
    hunter = "joshyboy88";
  advance(5056);
  assert.equal(kit(runner), undefined);
  reload();
  const full = require("./glass-bag.cjs")(rules, r.unpackWorld(r.packWorld(t), names), runner);
  r.stepVoyage(full);
  const bag = r.unpackWorld(r.packWorld(full), names).crew.find((m) => m.name === runner);
  assert.equal(bag.loot.length, 13);
  assert.equal(rules.loot.giftsFull(bag.loot, glass.find(bag)), false);
  const id = t.nextLoot,
    roll = t.nextRoll;
  advance(5057);
  assert.equal(kit(runner).id, id);
  assert.equal(t.nextRoll, roll);
  assert.equal(get(runner).grip, true);
  cmd(runner, `store ${id}`, false);
  reload();
  const empty = r.unpackWorld(r.packWorld(t), names);
  const smith = empty.crew.find((m) => m.name === "frogsong_");
  assert(smith.booking);
  smith.stash = 0;
  const restored = r.unpackWorld(r.packWorld(empty), names);
  while (restored.tick < 5200) r.stepVoyage(restored);
  assert.equal(glass.find(restored.crew[smith.index]), undefined);
  function damage(change, pattern = /glass|equipment|hunt sequence/i) {
    const record = JSON.parse(r.packWorld(t)),
      owner = record.equipment.find((m) => m.owner === runner);
    change(
      owner.bag.find((p) => p.item.rarity === "glass"),
      owner,
      record.town,
    );
    assert.throws(() => r.unpackWorld(JSON.stringify(record), names), pattern);
  }
  for (const bad of [
    { feet: false },
    { back: true, edge: 2 },
    { feet: false, edge: 4 },
    { edge: 1 },
    { lines: [1] },
  ])
    damage((p) => Object.assign(p.item, bad));
  for (const bad of [{ state: "carried" }, { offer: blade }]) damage((p) => Object.assign(p, bad));
  damage((p, m) => m.bag.push(p));
  damage((_p, m) => {
    m.bag = [];
  });
  damage((p, m) => {
    p.state = "stored";
    m.glass.feet = null;
  });
  damage((_p, _m, town) => {
    town.kitVersion = 2;
  });
  damage((_p, _m, town) => {
    delete town.nextRoll;
  });
  // A second kit under a fresh serial, and a roll count that leaves the kit none.
  damage((p, m, town) => {
    m.bag.push({ ...p, id: town.nextLoot++ });
  }, /glass ownership/);
  damage((_p, _m, town) => {
    town.nextRoll++;
  }, /hunt sequence/);
  advance(5058);
  reload();
  advance(6584);
  reload();
  assert.equal(glass.held(get(runner)), 1);
  advance(6585);
  reload();
  assert.equal(kit(runner).id, id);
  assert.equal(get(runner).harness, true);
  // Six kits now share the spare serials. One roll more leaves five.
  damage((_p, _m, town) => {
    town.nextRoll++;
  }, /glass ownership/);
  advance(10170);
  const pete = "pixel_pete";
  const free = r.packWorld(t);
  const pin = kit(pete);
  cmd(pete, "store " + pin.id);
  assert.equal(rules.kiln.fitted(get(pete)), 3);
  cmd(pete, "borrow", false);
  cmd(pete, "kit");
  const effects = rules.loot.inspection(get(pete), pin, 0, 0).stats;
  assert.deepEqual(
    effects.map((s) => [s.label, s.value, s.previous, s.benefit]),
    [
      ["Hunt hit", 1, 0, 1],
      ["Lynx stagger", -4, 0, 1],
      ["Ice slow", 0.5, 1, 1],
      ["Laden pace", 20, 0, 1],
    ],
  );
  advance(11443);
  assert.equal(kit(pete).id, pin.id);
  assert.equal(kit(pete).item.feet, true);
  assert.equal(get(pete).grip, false);
  reload();
  advance(11600);
  assert.equal(t.colours.find((flag) => flag?.name === pete)?.runner, true);
  t = r.unpackWorld(free, names);
  const control = r.packWorld(t),
    weapon = kit(hunter).id;
  cmd(hunter, `store ${weapon}`);
  for (const order of [`give ${weapon} ${blade}`, `discard ${weapon}`]) cmd(hunter, order, false);
  cmd(blade, `accept ${weapon}`, false);
  assert.equal(glass.held(get(hunter)), 2);
  assert.equal(get(hunter).inlay, 0);
  reload();
  cmd(hunter, `wear ${weapon}`);
  assert.equal(get(hunter).inlay, 2);
  cmd(hunter, `store ${weapon}`);
  // Inlays break ties in automatic dispatch. Pin the trail to compare
  // the same hunters on the same swing, with and without the blade.
  const storedSave = r.packWorld(t);
  for (const stored of [false, true]) {
    t = r.unpackWorld(stored ? storedSave : control, names);
    cmd(hunter, "trail");
    advance(10653);
    assert.deepEqual(
      t.crew.filter((m) => m.role === 5).map((m) => m.name),
      [hunter, pete],
    );
    const cart = t.packs[0].flankers[get(hunter).index % 2];
    const hp = cart.health;
    advance(10654);
    assert.equal(get(hunter).contact, t.tick);
    assert.equal(hp - cart.health, stored ? 3 : 5);
    advance(10788);
    assert.equal(t.packs[0].fall, stored ? 10788 : 10774);
  }
  t = r.unpackWorld(storedSave, names);
  const gift = r.unpackWorld(r.packWorld(t), names);
  const recipient = gift.crew.find((m) => m.name === hunter);
  for (let i = rules.loot.giftCount(recipient.loot); i < 5; i++) rules.loot.drop(gift, recipient);
  assert.equal(rules.loot.giftCount(recipient.loot), 5);
  rules.loot.bank(recipient);
  const donor = gift.crew.find((m) => m.name === blade);
  rules.loot.drop(gift, donor);
  rules.loot.bank(donor);
  const reward = donor.loot.at(-1).id;
  assert(r.issueOrder(gift, blade, "give " + reward + " " + hunter));
  assert(r.issueOrder(gift, hunter, "accept " + reward));
  assert.equal(rules.loot.giftCount(recipient.loot), 6);
  assert.equal(glass.held(recipient), 2);
  r.unpackWorld(r.packWorld(gift), names);
  advance(10738);
  assert.equal(t.packs[0].health, 3);
  advance(10739);
  assert.equal(t.packs[0].fall, 10739);
  advance(11443);
  assert(!get(hunter).booking);
  assert.equal(kit(hunter).id, weapon);
  assert.equal(glass.held(get(hunter)), 2);
  assert.equal(get(hunter).inlay, 0);
  t = r.unpackWorld(control, names);
  advance(10733);
  assert.equal(t.packs[0].fall, 10733);
  advance(13128);
  assert.equal(kit(runner).id, id);
  assert.equal(glass.held(get(runner)), 3);
  const branch = r.packWorld(t);
  cmd(runner, "kit");
  advance(17260);
  const before = [get(runner).stash, t.setGlass];
  advance(17261);
  assert.equal(kit(runner).id, id);
  assert.equal(get(runner).inlay, 3);
  assert.deepEqual([get(runner).stash, t.setGlass], before);
  reload();
  for (const stored of [false, true])
    for (const miss of [false, true]) {
      t = r.unpackWorld(branch, names);
      advance(13411);
      const serial = kit(blade).id;
      if (stored) cmd(blade, `store ${serial}`);
      advance(14488);
      cmd(blade, (stored ? "wear " : "store ") + serial, false);
      const field = t.expedition;
      for (const n of names) assert(r.fieldCommand(field, n, "recall"));
      const scout = field.crew.find((m) => m.name === blade);
      if (!stored) {
        const record = JSON.parse(r.packWorld(t));
        record.equipment[scout.index].field.glass.edge = 2;
        assert.throws(() => r.unpackWorld(JSON.stringify(record), names), /expedition/i);
        const stats = rules.loot.inspection(get(blade), kit(blade), 0, 0).stats;
        assert.deepEqual(
          stats.map((s) => [s.label, s.value]),
          [["Hunt hit", 3]],
        );
      }
      const start = t.tick - field.tick;
      if (miss)
        advance(start + r.basinDeadline - Math.ceil(scout.deckPath.length / r.deckPace) - 20);
      for (const order of ["bow", "gather Opal", "push"])
        assert(r.fieldCommand(field, blade, order));
      while (t.expedition && !["stranded", "fallen"].includes(scout.state)) r.stepVoyage(t);
      assert(t.expedition);
      assert.equal(scout.state, miss ? "stranded" : "fallen");
      const label = `#${serial} Glass blade`;
      assert.equal(scout.lostKit?.[label], stored ? undefined : 1);
      if (!stored) {
        scout.lostKit[label] = 2;
        assert.throws(() => r.unpackWorld(r.packWorld(t), names), /expedition/i);
        scout.lostKit[label] = 1;
        const old = require("./legacy-glass.cjs")(r.unpackWorld(r.packWorld(t), names));
        for (const write of [r.packGraph, r.packWorld])
          for (const frame of [false, true]) {
            const copy = r.unpackWorld(write(old, frame), names, [], frame);
            const owner = copy.crew[scout.index],
              receipt = copy.expedition.crew[scout.index].lostKit;
            if (frame) {
              assert(!glass.find(owner));
              assert.equal(receipt["Glass inlay"], 3);
            } else {
              assert.equal(receipt["#" + glass.find(owner).id + " Glass blade"], 1);
              const save = r.packWorld(copy);
              assert(r.packWorld(r.unpackWorld(save, names)) === save);
            }
          }
        if (!miss) {
          // Early Basin saves kept the fallen scout's slots until departure.
          const fallen = old.expedition.crew[scout.index];
          delete fallen.lostKit;
          fallen.inlay = old.crew[scout.index].inlay;
          for (const write of [r.packGraph, r.packWorld]) {
            // Exercise both cleared trophies and a complete field copy.
            if (write === r.packWorld)
              for (const key of ["plume", "seal", "rosin", "tusk"])
                fallen[key] = old.crew[scout.index][key];
            const converted = r.unpackWorld(write(old), names);
            const save = r.packWorld(converted);
            const resumed = r.unpackWorld(save, names);
            assert.equal(r.packWorld(resumed) === save, true);
            const owner = resumed.crew[scout.index];
            const loss = "#" + glass.find(owner).id + " Glass blade";
            while (resumed.tick <= start + r.basinDeadline) r.stepVoyage(resumed);
            assert.equal(glass.find(owner), undefined);
            assert.equal(owner.lastKitLoss[loss], 1);
          }
        }
      }
      reload();
      advance(start + r.basinDeadline + 1);
      assert.equal(kit(blade)?.id, stored ? serial : undefined);
      assert.equal(get(blade).inlay, 0);
      advance(19089);
      if (stored) assert.equal(kit(blade).id, serial);
      else assert.ok(kit(blade).id > serial);
    }
  late = Array.from({ length: 22 }, (_, i) => `Demo${16 + i}`);
  // Join on the same tick as the loan fixture.
  t = r.valley(names, true);
  t.voyage = true;
  advance(11039);
  cmd("pixel_pete", "lend");
  cmd("Demo18", "borrow");
  const handoff = 11568;
  advance(handoff - 1);
  reload();
  const borrower = "Demo18";
  assert.equal(kit(borrower), undefined);
  cmd("pixel_pete", "store " + kit(pete).id, false);
  const corrupt = r.unpackWorld(r.packWorld(t), names, late);
  const client = corrupt.commission.client;
  glass.fit(corrupt, client, 1, false);
  glass.find(client).state = "stored";
  glass.project(client);
  assert.throws(() => r.unpackWorld(r.packWorld(corrupt), names, late), /commission handoff/);
  advance(handoff);
  reload();
  const loan = kit(borrower).id;
  cmd(borrower, `store ${loan}`, false);
  cmd(borrower, "duty");
  cmd(borrower, "duty");
  advance(handoff + 1);
  reload();
  advance(12875);
  assert.equal(t.phase, "travel");
  assert.equal(get(borrower).creditor, "pixel_pete");
  cmd(borrower, `store ${loan}`);
  reload();
  cmd(borrower, "trail");
  cmd(borrower, "trail");
  advance(14000);
  assert.equal(get(borrower).creditor ?? null, null);
  assert.equal(kit(borrower).state, "stored");
  reload();
  return r.packWorld(t);
}
const bundle = Function(
  `${fs.readFileSync("orchard/dist/rules.js", "utf8")}\nreturn orchardRules`,
)();
assert.equal(run(require("./rules.ts")), run(bundle));
console.log("Glass fitting, storage, combat, losses and loans matched in both builds");
