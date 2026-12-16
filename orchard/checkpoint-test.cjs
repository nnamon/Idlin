const assert = require("node:assert/strict");
const fs = require("node:fs");
const native = require("./runtime.cjs");
const { names } = require("./crew.cjs").readCrew();
const { worldHash } = require("./voyage-hash.cjs");
const bundled = native.createRuntime(
  Function(fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules")(),
);

for (const r of [native, bundled]) {
  for (const found of [
    ["keeper", "veil", "drake"],
    ["veil", "drake"],
  ]) {
    const original = r.valley(names, true);
    r.stepVoyage(original);
    const owner = original.crew[0];
    for (const kind of found) {
      owner.find = { kind, rank: 1 };
      r.bankJewel(owner);
    }
    if (found.length === 2) owner.jewel = null;
    const expected = owner.jewel ? found[1] : found[0];
    const save = r.packWorld(original);
    const loaded = r.unpackWorld(save, names);
    const legacy = r.unpackWorld(r.packGraph(original), names);
    const frame = r.unpackWorld(r.packWorld(original, true), names, [], true);
    assert.equal(r.packWorld(loaded), save);
    for (const run of [original, loaded, legacy, frame]) {
      assert.deepEqual(Object.keys(run.crew[0].jewels), found);
      assert.ok(r.issueOrder(run, owner.name, "jewel"));
      assert.equal(run.crew[0].jewel.kind, expected);
      for (let i = 0; i < 10; i++) r.stepVoyage(run);
      assert.equal(worldHash(run), worldHash(original));
    }
  }
  const shift = r.valley(names, true);
  r.stepTown(shift);
  const damaged = JSON.parse(r.packWorld(shift));
  damaged.town.crew.find((member) => member.work).work.level = "bad";
  assert.throws(() => r.unpackWorld(JSON.stringify(damaged), names), /Invalid work level/);
  const town = r.valley(names, true);
  town.voyage = true;
  for (const member of town.crew) assert(r.issueOrder(town, member.name, "bow"));
  const check = () => {
    const save = r.packWorld(town);
    const loaded = r.unpackWorld(save, names);
    assert.equal(worldHash(loaded), worldHash(town));
    assert.equal(r.packWorld(loaded), save);
    const previous = r.unpackWorld(r.packGraph(town), names);
    assert.equal(r.packWorld(previous), save);
    assert.equal(native.packWorld(native.unpackWorld(save, names)), save);
    return save;
  };
  while (!town.expedition?.shots.length && town.tick < 5000) r.stepVoyage(town);
  const field = town.expedition,
    shot = field.shots[0];
  assert(field.crew.some((c) => c.name === shot.shooter));
  const save = check();
  const rows = [
    town,
    town.crew[0],
    town.crew[0].look,
    town.packs[0],
    field,
    field.sites[0],
    shot,
    field.crew[0].deckPath,
  ];
  for (const row of rows) row.temporary = town;
  assert.equal(r.packWorld(town), save);
  for (const row of rows) delete row.temporary;
  const parsed = JSON.parse(save);
  assert(!("focus" in parsed.town.expedition));
  assert(!("zoom" in parsed.town.expedition));
  assert.equal(parsed.town.expedition.shots[0].shooter, shot.shooter);
  for (const damage of [
    (d) => (d.$schema = 5),
    (d) => delete d.equipment,
    (d) => delete d.town.crew[0].walk,
    (d) => (d.town.crew[0].load = -1),
    (d) => (d.town.expedition.crew[0].bundle = "bad"),
    (d) => (d.town.phase = "elsewhere"),
    (d) => (d.town.crew[1].name = d.town.crew[0].name),
    (d) => (d.town.crew[0].road = { landmark: "missing" }),
    (d) => (d.town.crew[0].look = "missing"),
    (d) => (d.town.packs[0].target = "missing"),
    (d) => (d.town.expedition.shots[0].left = "bad"),
    (d) => (d.town.expedition.shots[0].site = "missing"),
    (d) => (d.town.expedition.shots[0].shooter = "missing"),
    (d) => delete d.town.expedition.shots[0].shooter,
    (d) => (d.town.expedition.sites[1].id = d.town.expedition.sites[0].id),
    (d) => delete d.town.ahead,
    (d) => (d.town.ahead[0] = null),
    (d) => delete d.town.expedition.siege.flight,
    (d) => delete d.town.expedition.siege,
    (d) => {
      const key = d.town.expedition.crew[0].deckPath;
      d.tables.route[key].trail = key;
    },
  ]) {
    const bad = structuredClone(parsed);
    damage(bad);
    assert.throws(() => r.unpackWorld(JSON.stringify(bad), names), Error, String(damage));
  }
  // Older shots have a release position and no reliable source.
  const old = r.unpackWorld(save, names);
  delete old.expedition.shots[0].shooter;
  const migrated = r.packWorld(r.unpackWorld(r.packGraph(old), names));
  assert.equal(JSON.parse(migrated).town.expedition.shots[0].shooter, null);
  assert.equal(worldHash(r.unpackWorld(migrated, names)), worldHash(old));
  const resumed = r.unpackWorld(save, names);
  for (let i = 0; i < 60; i++) {
    r.stepVoyage(town);
    r.stepVoyage(resumed);
  }
  assert.equal(worldHash(town), worldHash(resumed));
}
console.log("Checkpoint ownership, shot migration and damaged references passed in both builds");
