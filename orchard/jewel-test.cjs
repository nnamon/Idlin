const assert = require("node:assert/strict");
const fs = require("node:fs");
const native = require("./runtime.cjs");
const { names } = require("./crew.cjs").readCrew();

function run(rules) {
  const r = native.createRuntime(rules);
  const { loot, jewels } = rules;
  let t = r.valley(names, true);
  const advance = (tick) => {
    while (t.tick < tick) r.stepVoyage(t);
  };
  const get = (name) => t.crew.find((m) => m.name === name);
  const cmd = (name, order, ok = true) => assert.equal(r.issueOrder(t, name, order), ok, order);
  const piece = (name, kind = "drake") => get(name).loot?.find((p) => p.item.kind === kind);
  function reload() {
    const save = r.packWorld(t);
    t = r.unpackWorld(save, names);
    assert.equal(r.packWorld(t), save);
    for (const frame of [false, true]) {
      const bytes = r.packWorld(t, frame);
      const view = r.unpackWorld(bytes, names, [], frame);
      assert.equal(r.packWorld(view, frame), bytes);
      for (const m of view.crew)
        for (const p of m.loot ?? []) {
          if (p.item.rarity !== "guard") continue;
          assert.equal(m.jewels[p.item.kind], p.item);
          assert.equal(m.jewel === p.item, p.state === "worn");
        }
    }
  }
  const donor = "goofguy",
    guest = "OatmilkOtis",
    other = "quietkoala";
  // A find on the ferry never becomes a piece. The same hunter can
  // already be wearing a numbered jewel received during travel.
  const nine = Array.from({ length: 9 }, (_, i) => "Demo0" + (i + 1));
  const ferry = r.valley(nine, true);
  ferry.voyage = true;
  while (ferry.tick < 8000) r.stepVoyage(ferry);
  for (const name of nine) assert(r.issueOrder(ferry, name, "hunt second"));
  while (ferry.tick < 8500) r.stepVoyage(ferry);
  const scale = ferry.crew[6].loot.find((p) => p.item.kind === "drake").id;
  for (const [from, order] of [
    [6, "store " + scale],
    [6, "give " + scale + " Demo05"],
    [4, "accept " + scale],
    [4, "wear " + scale],
  ])
    assert(r.issueOrder(ferry, nine[from], order));
  while (ferry.tick < 9763) r.stepVoyage(ferry);
  assert.equal(ferry.crew[4].find.kind, "veil");
  const secured = rules.glass.find(ferry.crew[4]).id;
  const sequence = ferry.nextLoot;
  const restart = r.unpackWorld(r.packWorld(ferry), nine);
  for (const world of [ferry, restart]) {
    r.stepVoyage(world);
    const hunter = world.crew[4];
    assert(hunter.rescue);
    assert.equal(rules.glass.find(hunter).id, secured);
    assert.equal(rules.glass.find(hunter).state, "worn");
    assert.equal(hunter.find, null);
    assert.equal(world.nextLoot, sequence);
    assert.equal(hunter.jewel, hunter.loot.find((p) => p.id === scale).item);
    assert.equal(hunter.jewel.finder, "Demo07");
  }
  assert.equal(r.packWorld(ferry), r.packWorld(restart));
  // The pre-serial writer kept the clasp by reference and used insertion
  // order for the next J command. Earlier bags stored just the rank.
  const old = r.valley(names, true);
  while (old.tick < 4935) r.stepVoyage(old);
  const [first, secondOwner] = old.crew;
  const jewel = (kind, setting) => ({
    id: JSON.stringify([first.name, kind]),
    owner: first.name,
    kind,
    rank: 2,
    [setting]: true,
  });
  first.jewels = { keeper: jewel("keeper", "opal"), drake: jewel("drake", "amber") };
  first.jewel = first.jewels.drake;
  secondOwner.jewels = { veil: 1 };
  secondOwner.jewelStored = "veil";
  const next = old.nextLoot ?? 1;
  const graphs = [
    [r.packGraph(old), false],
    [r.packGraph(old, true), true],
  ];
  secondOwner.jewels.veil = {
    id: JSON.stringify([secondOwner.name, "veil"]),
    owner: secondOwner.name,
    kind: "veil",
    rank: 1,
  };
  for (const [bytes, frame] of [
    ...graphs,
    [r.packWorld(old), false],
    [r.packWorld(old, true), true],
  ]) {
    const converted = r.unpackWorld(bytes, names, [], frame);
    const [a, b] = converted.crew;
    assert.equal(converted.jeweled, 3);
    assert.equal(converted.nextLoot, next + 3);
    assert.equal(a.jewel, a.jewels.drake);
    assert.equal(a.jewel.amber, true);
    assert.equal(a.jewels.keeper.opal, true);
    assert.deepEqual(
      a.loot.slice(-2).map((p) => [p.id, p.item.kind, p.state]),
      [
        [next, "keeper", "stored"],
        [next + 1, "drake", "worn"],
      ],
    );
    assert.equal(b.jewelStored, "veil");
    assert.equal(b.loot.at(-1).id, next + 2);
    const packed = r.packWorld(converted, frame);
    assert.equal(r.packWorld(r.unpackWorld(packed, names, [], frame), frame), packed);
  }
  // The Basin party carries the clasp. Changing it mid-trip would leave a
  // save that the loader refuses.
  const basin = r.valley(names, true);
  while (!basin.expedition?.crew.some((s) => s.jewel) && basin.tick < 20000) r.stepVoyage(basin);
  const scout = basin.expedition.crew.find((s) => s.jewel);
  const clasp = basin.crew[scout.index].loot.find((p) => p.item === scout.jewel).id;
  const uninspected = r.packWorld(basin);
  const ledger = (m) => Object.fromEntries(r.fieldInventory(basin, basin.expedition, m));
  const label = "#" + clasp + " " + jewels.name(scout.jewel);
  const worn = ledger(scout).Worn.find(([name]) => name === label);
  assert.equal(worn[2], scout.jewel);
  const lost = ledger({ ...scout, loot: [], jewel: null, lostKit: { [label]: 1 } });
  assert.equal(lost["Lost gear"][0][2], scout.jewel);
  const stone = jewel("drake", "amber");
  const legacy = { ...scout, loot: undefined, jewel: stone, jewels: { drake: stone } };
  assert(ledger(legacy).Worn.some(([name]) => name === jewels.name(stone)));
  assert.equal(legacy.jewels.drake, stone);
  assert.equal(r.packWorld(basin), uninspected);
  for (const order of ["storeJewel", "jewel", "store " + clasp, "setAmber", "setOpal"])
    assert.equal(r.issueOrder(basin, scout.name, order), false, order);
  assert.equal(r.packWorld(r.unpackWorld(r.packWorld(basin), names)), r.packWorld(basin));
  advance(7600);
  assert.equal(get(other).find.kind, "drake");
  for (const change of [{ kind: "unknown" }, { rank: 3 }]) {
    const invalid = JSON.parse(r.packWorld(t));
    Object.assign(invalid.town.crew[get(other).index].find, change);
    assert.throws(() => r.unpackWorld(JSON.stringify(invalid), names), /Invalid jewel find/);
  }
  assert.equal(piece(other), undefined);
  const serial = t.nextLoot;
  advance(7601);
  assert.equal(piece(other).id, serial);
  assert.equal(piece(other).state, "worn");
  reload();
  advance(11443);
  const id = piece(donor).id,
    second = piece(other).id;
  cmd(donor, "setAmber");
  cmd(donor, "store " + id);
  cmd(donor, "give " + id + " " + other, false);
  cmd(donor, "give " + id + " " + guest);
  cmd(other, "storeJewel");
  cmd(other, "give " + second + " " + guest);
  const recipient = get(guest);
  while (loot.giftCount(recipient.loot) < 6 + Number(!!loot.shoulder(recipient)))
    assert.notEqual(loot.drop(t, recipient), undefined);
  loot.bank(recipient);
  reload();
  cmd(guest, "accept " + id);
  assert.equal(piece(guest).state, "stored");
  assert.equal(piece(donor), undefined);
  assert.equal(piece(guest).item.finder, donor);
  assert.equal(jewels.amber(get(guest).jewel, "drake"), 0);
  cmd(guest, "accept " + second, false);
  assert.equal(loot.drop(t, get(guest)), undefined);
  cmd(guest, "wear " + id);
  assert.equal(jewels.amber(get(guest).jewel, "drake"), 1);
  reload();
  const m = get(guest);
  m.fighting = true;
  cmd(guest, "store " + id, false);
  cmd(guest, "storeJewel", false);
  delete m.fighting;
  const count = t.nextLoot;
  for (const rank of [2, 2, 1]) {
    m.find = { kind: "drake", rank };
    const raised = piece(guest).item.rank < rank;
    assert.equal(r.bankJewel(t, m), raised);
    assert.equal(m.find, null);
    assert.equal(t.nextLoot, count);
    assert.equal(piece(guest).id, id);
    assert.equal(m.jewel.finder, donor);
    assert.equal(jewels.amber(m.jewel, "drake"), 2);
  }
  for (const kind of ["veil", "keeper"]) {
    m.find = { kind, rank: 1 };
    r.bankJewel(t, m);
  }
  assert.equal(m.loot.length, 10 + Number(!!loot.shoulder(m)));
  assert.equal(m.jewel.kind, "drake");
  cmd(guest, "jewel");
  assert.equal(m.jewel.kind, "veil");
  cmd(guest, "setAmber");
  assert.equal(jewels.road(m.jewel), 2);
  const stats = loot.inspection(m, piece(guest), 0, 0).stats;
  assert.deepEqual(
    stats.map((s) => [s.label, s.previous, s.value]),
    [
      ["Stagger", -2, -2],
      ["Elite hit", 0, 2],
    ],
  );
  cmd(guest, "jewel");
  assert.equal(m.jewel.kind, "keeper");
  cmd(guest, "storeJewel");
  reload();
  cmd(guest, "jewel");
  assert.equal(get(guest).jewel.kind, "keeper");
  const saved = r.packWorld(t);
  for (const damage of [
    (p) => (p.item.rank = 3),
    (p) => (p.item.finder = "absent"),
    (p) => (p.item.kind = "unknown"),
    (p) => (p.item.kind = "veil"),
    (p) => (p.item.opal = true),
    (p) => (p.state = "worn"),
    (p) => (p.offer = guest),
    (p) => (p.id = second),
  ]) {
    const bad = JSON.parse(saved);
    damage(bad.equipment.find((e) => e.owner === guest).bag.find((p) => p.id === id));
    assert.throws(() => r.unpackWorld(JSON.stringify(bad), names), /jewel|equipment|reward/);
  }
  const before = { ...t, nextLoot: t.nextLoot - t.jeweled, jeweled: 0 };
  cmd(guest, "discard " + id);
  assert.equal(get(guest).jewels.drake, undefined);
  for (let i = 0; i < 12; i++) {
    const a = { ...get(guest), loot: [] },
      b = { ...a, loot: [] };
    loot.drop(before, a);
    loot.drop(t, b);
    assert.deepEqual(a.loot[0].item, b.loot[0].item);
  }
  reload();
  return r.packWorld(t);
}
const bundle = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();
assert.ok(run(require("./rules.ts")) === run(bundle));
console.log("Guard jewel banking, gifts, settings and resume matched in both builds");
