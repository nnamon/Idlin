const assert = require("node:assert/strict");
const fs = require("node:fs");
const { names } = require("./crew.cjs").readCrew();
const { createRuntime } = require("./runtime.cjs");

function check(rules) {
  const r = createRuntime(rules),
    l = rules.loot;
  function voyage(roster) {
    let t = r.valley(roster, true);
    t.voyage = true;
    return {
      get t() {
        return t;
      },
      advance(at) {
        while (t.tick < at) r.stepVoyage(t);
        assert.equal(t.tick, at);
      },
      reload() {
        for (const frame of [true, false]) {
          const save = r.packWorld(t, frame);
          const copy = r.unpackWorld(save, roster, [], frame);
          assert.equal(r.packWorld(copy, frame), save);
          if (!frame) t = copy;
        }
      },
    };
  }
  const v = voyage(names);
  v.advance(31982);
  const pete = () => v.t.crew[10];
  const order = (cmd) => r.issueOrder(v.t, "pixel_pete", cmd);
  const first = () => pete().loot.find((p) => p.id === 1);
  const item = JSON.stringify(first().item);
  const damaged = r.unpackWorld(r.packWorld(v.t), names);
  damaged.crew[10].loot.find((p) => p.id === 52).state = "stashed";
  assert.throws(() => r.unpackWorld(r.packWorld(damaged), names), /Invalid/);
  const seq = () => [v.t.nextLoot, v.t.nextRoll];
  const before = seq();
  assert.equal(l.load(pete().loot), 6);
  for (const cmd of ["stash 7", "stash 59", "stash 52", "stash 1 other", "take 1", "stash 01"])
    assert(!order(cmd), cmd);
  assert(order("wear 1"));
  assert(!order("stash 1"));
  assert(order("store 1"));
  assert(order("stash 1"));
  assert.equal(l.load(pete().loot), 5);
  assert.equal(l.stashed(pete().loot), 1);
  assert.deepEqual(seq(), before);
  for (const cmd of ["wear 1", "store 1", "stash 1", "give 1 quietkoala", "discard 1"])
    assert(!order(cmd), cmd);
  v.reload();
  v.advance(34450);
  assert.equal(pete().loot.at(-1).state, "carried");
  assert(!order("stash 64"));
  assert(!order("take 1"));
  v.reload();
  v.advance(34944);
  assert.equal(pete().loot.at(-1).id, 64);
  assert.equal(pete().loot.at(-1).state, "stored");
  assert(!order("take 1"));
  assert(order("stash 3"));
  assert(order("take 1"));
  assert.equal(first().state, "stored");
  assert.equal(JSON.stringify(first().item), item);
  v.reload();

  const large = voyage(names.concat(["A", "B", "C", "D", "E"]));
  large.advance(5000);
  const josh = large.t.crew.find((m) => m.name === "joshyboy88");
  assert(r.issueOrder(large.t, josh.name, "stash 4"));
  assert(!l.weapon(josh));
  while (!large.t.expedition && large.t.tick < 14788) r.stepVoyage(large.t);
  const field = large.t.expedition;
  for (const ally of field.crew) r.basinOrder(ally, null);
  for (const cmd of ["bow", "gather Opal", "push"])
    assert(r.fieldCommand(field, josh.name, cmd, large.t));
  assert(!l.order(large.t, josh, "take 4"));
  large.advance(14788);
  assert(field.crew[josh.index].lostKit);
  assert(!field.crew[josh.index].lostKit["#4 short blade"]);
  large.reload();
  while (large.t.expedition) r.stepVoyage(large.t);
  assert.equal(large.t.crew[josh.index].loot.find((p) => p.id === 4).state, "stashed");
  large.reload();

  const roster = Array.from({ length: 64 }, (_, i) => "Demo" + (i + 1));
  const big = voyage(roster);
  big.advance(5000);
  const town = big.t;
  const [donor, target] = town.crew;
  const fill = (m) => {
    l.drop(town, m);
    l.bank(m);
    return m.loot.at(-1);
  };
  for (const m of [donor, target]) {
    while (l.load(m.loot ?? []) < 6) fill(m);
    for (let i = 0; i < 12; i++) {
      const p = m.loot.find((p) => p.state === "stored" && p.item.level);
      assert(l.order(town, m, "stash " + p.id));
      fill(m);
    }
    assert.equal(l.stashed(m.loot), 12);
    assert.equal(l.load(m.loot), 6);
    assert.equal(l.giftCount(m.loot), 6);
    const roll = town.nextRoll;
    l.drop(town, m);
    assert.equal(town.nextRoll, roll);
    assert(!l.order(town, m, "stash " + m.loot.at(-1).id));
  }
  const offered = donor.loot.at(-1),
    give = "give " + offered.id + " " + target.name;
  assert(!l.order(town, donor, give));
  const free = () => assert(l.order(town, target, "discard " + target.loot.at(-1).id));
  free();
  assert(l.order(town, donor, give));
  assert(l.order(town, donor, "discard " + donor.loot.at(-2).id));
  assert(l.order(town, donor, "take " + donor.loot.find((p) => p.state === "stashed").id));
  assert(!l.order(town, donor, "stash " + offered.id));
  fill(target);
  assert(!l.order(town, target, "accept " + offered.id));
  big.reload();
  const recipient = big.t.crew[1];
  assert(l.order(big.t, recipient, "discard " + recipient.loot.at(-1).id));
  assert(l.order(big.t, recipient, "accept " + offered.id));
  big.reload();
  for (const change of [
    (bag) => {
      bag.at(-1).state = "stashed";
    },
    (bag) => {
      bag.find((p) => p.state === "stashed").offer = donor.name;
    },
    (bag) => {
      bag.find((p) => p.state === "stashed").state = "stored";
    },
  ]) {
    const bad = r.unpackWorld(r.packWorld(big.t), roster);
    change(bad.crew[1].loot);
    assert.throws(() => r.unpackWorld(r.packWorld(bad), roster), /Invalid/);
  }
  return r.packWorld(big.t);
}
const bundled = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();
assert.equal(check(require("./rules.ts")), check(bundled));
console.log("Shipboard stash, drops, gifts, loss and 64-seat saves matched both builds");
