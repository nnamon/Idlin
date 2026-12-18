const fs = require("node:fs");
const { stairHeight, checkGap } = require("./stair-check.cjs");
const assert = require("node:assert/strict");
const names = fs
  .readFileSync("content/chat/crowd-15.txt", "utf8")
  .split("\n")
  .filter((line) => line.startsWith("names "))
  .flatMap((line) => line.split(" ").slice(1));
{
  const { valley, stepVoyage, deckPoint, packWorld, unpackWorld } = require("./runtime.cjs");
  // The next lift opens while the prior gate's carrier is still on the road.
  const roster = Array.from({ length: 15 }, (_, i) => "Reed_" + i);
  const late = require("./legacy-herd.cjs")(
    require("./runtime.cjs"),
    roster,
    1108,
    undefined,
    false,
  );
  assert.equal(late.packs[1].donor, undefined);
  const copy = unpackWorld(packWorld(late), roster);
  for (const run of [late, copy]) {
    while (run.tick < 1116) stepVoyage(run);
    assert.deepEqual(run.crew.find((m) => m.name === "Reed_10").seal, {
      at: 1116,
      carrier: "Reed_11",
    });
    assert.equal(run.packs[1].repaid, undefined);
  }
  assert.equal(packWorld(copy), packWorld(late));
  const town = valley(names, true);
  const departures = [];
  let close = 0,
    longest = 0,
    previous = new Map();
  const checked = new Set();
  let resumed, checkAt;
  while (town.tick < 14488) {
    const phase = town.phase;
    stepVoyage(town);
    if (resumed) {
      stepVoyage(resumed);
      if (town.tick === checkAt) {
        assert.ok(packWorld(resumed) === packWorld(town));
        resumed = null;
      }
    }
    if (phase === "boarding" && town.phase === "travel") departures.push(town.tick);
    if (!["unloading", "boarding"].includes(town.phase)) continue;
    if (!checked.has(town.phase) && town.crew.some((m) => m.transfer?.wait > 0)) {
      resumed = unpackWorld(packWorld(town), names);
      checkAt = town.tick + 75;
      const saved = unpackWorld(packWorld(town), names);
      saved.crew.find((m) => m.transfer?.wait > 0).transfer.wait = -1;
      assert.throws(() => unpackWorld(packWorld(saved), names), /gangway wait/);
      checked.add(town.phase);
    }
    const next = new Map();
    const feet = town.crew
      .filter((m) => m.transfer)
      .map((m) => {
        const { path, at, previous: prior, wait } = m.transfer;
        if (wait) assert.equal(at, prior);
        return [m.index, ...deckPoint(path, at)];
      })
      .filter(([, x, y]) => x <= 830 && y >= 367 && y <= 451);
    for (const [i, x, y] of feet)
      for (const [j, u, v] of feet) {
        if (i >= j || Math.abs(x - u) >= 14 || Math.abs(y - v) >= 17) continue;
        const pair = i + "-" + j;
        const duration = (previous.get(pair) ?? 0) + 1;
        longest = Math.max(longest, duration);
        next.set(pair, duration);
        close++;
      }
    previous = next;
  }
  console.log("Deck pair ticks", close, "longest", longest);
  assert.ok(close < 1100 && longest < 20);
  assert.equal(checked.size, 2);
  assert.equal(resumed, null);
  assert.deepEqual(departures, [2284, 6463, 8107, 9765, 11326, 13006, 14488]);
}
const {
  route,
  basinStride,
  hunt,
  issueOrder,
  fieldActivity,
  fieldDelivery,
  stepBasin,
  fieldCommand,
  valley,
  stepVoyage,
  basinOrder,
  basinDeadline,
  deckPace,
  basinPace,
  bankJewel,
  lensAvailable,
  orderWheel,
  packWorld,
  unpackWorld,
} = require("./runtime.cjs");
{
  const road = route([
    [0, 0],
    [80, 0],
    [138, 36],
  ]);
  const walker = { site: { road }, bundle: 0 };
  const pace = (at) => basinStride(walker, false, at, false);
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8);
  near(pace(13.44), 0.5);
  near((1 + pace(80 + 13.44 * Math.hypot(0.58, 0.36)) - pace(80)) % 1, 0.5);
  walker.bundle = 1;
  near(pace(10.92), 0.5);
  walker.pickup = {
    spur: route([
      [138, 36],
      [160, 36],
    ]),
  };
  near(basinStride(walker, false, road.length + 5.46, true), 0.75);
  delete walker.pickup;
  near(basinStride(walker, false, road.length, true), 0);
}
function embark() {
  const town = valley(names, true);
  for (const member of town.crew.slice(0, 2)) {
    member.find = { kind: "keeper", rank: 2 };
    bankJewel(town, member);
    member.find = { kind: "veil", rank: 1 };
    bankJewel(town, member);
  }
  while (!town.expedition && town.tick < 3000) stepVoyage(town);
  assert.equal(town.tick, 2284);
  return town;
}
{
  let town = embark();
  const field = town.expedition,
    scout = field.crew[0],
    flax = field.sites[3];
  for (const member of field.crew) basinOrder(member, null);
  const owner = town.crew[0];
  const stored = { worn: false, at: town.tick, maker: owner.name };
  const kit = {
    sash: stored,
    laurel: { ...stored, worn: true },
    inlay: 1,
    harness: true,
    grip: true,
    mantle: 2,
    plume: 1,
    tusk: true,
    otterFang: true,
    rosin: "smith",
    seal: { at: 1 },
  };
  Object.assign(owner, kit);
  Object.assign(scout, kit);
  const length =
    Math.ceil(scout.deckPath.length / deckPace) + Math.ceil(flax.road.length / basinPace);
  while (field.tick < basinDeadline - length - 48) stepVoyage(town);
  basinOrder(scout, flax);
  while (field.tick < basinDeadline) stepVoyage(town);
  assert.ok(!scout.laurel && !scout.harness && !scout.mantle && !scout.grip);
  assert.equal(scout.sash, stored);
  const receipt = {
    "#1 Sun brooch": 1,
    "Glass inlay": 1,
    "Ice cleats": 1,
    "Pack harness": 1,
    "Silver mantle": 1,
    "Silver heron feather": 1,
    "Otter fang": 1,
    "Boot resin": 1,
    "Abbey seal": 1,
    "Laurel cloak": 1,
  };
  assert.deepEqual(scout.lostKit, receipt);
  scout.grip = true;
  assert.throws(() => unpackWorld(packWorld(town), names), /Incompatible expedition/);
  scout.grip = false;
  town = unpackWorld(packWorld(town), names);
  // The field and city use the same converted serials, even after a second reload.
  const serial = (base) => town.crew[0].loot.find((p) => p.item.base === base).id;
  const { "Silver mantle": silver, "Laurel cloak": cloak, ...other } = receipt;
  const numbered = {
    ...other,
    ["#" + serial("glass_kit") + " Runner’s kit"]: 1,
    ["#" + serial("silver_mantle") + " Silver mantle"]: silver,
    ["#" + serial("laurel") + " Laurel cloak"]: cloak,
  };
  for (const key of ["Glass inlay", "Ice cleats", "Pack harness"]) delete numbered[key];
  const sashId = serial("sash");
  assert.deepEqual(town.expedition.crew[0].lostKit, numbered);
  const converted = packWorld(town);
  town = unpackWorld(converted, names);
  assert.equal(packWorld(town), converted);
  stepVoyage(town);
  assert.deepEqual(town.crew[0].lastKitLoss, numbered);
  assert.equal(serial("sash"), sashId);
  assert.deepEqual(town.crew[0].sash, stored);
  assert.equal(town.crew[0].laurel, undefined);
  assert.equal(town.crew[0].stash, owner.stash);
  assert.equal(town.crew[0].xp.hunting, owner.xp.hunting);
  assert.equal(town.crew[0].identity, owner.identity);
  assert.deepEqual(town.lastBasin.missing, [scout.name]);
  assert.equal(town.lastBasin.lost, 3);
  assert.equal(town.crew[0].jewel, null);
  assert.equal(town.crew[0].jewels.keeper, undefined);
  assert.equal(town.crew[1].jewel.rank, 2);
  assert.equal(town.lastBasin.stock, 0);
  unpackWorld(packWorld(town), names);
}
{
  const town = embark(),
    field = town.expedition;
  while (!lensAvailable(field) && field.tick < basinDeadline) stepVoyage(town);
  assert.ok(lensAvailable(field));
  field.siege.lens = true;
  field.crew[0].style = "Bow";
  while (town.expedition) stepVoyage(town);
  assert.equal(town.lastBasin.spent, 3);
  const restored = unpackWorld(packWorld(town), names);
  for (const member of restored.crew) {
    const scout = field.crew[member.index];
    assert.equal(
      Object.values(member.basinReceipt).reduce((sum, n) => sum + n, 0),
      scout.saved,
    );
  }
  for (const site of [...field.sites, field.mill]) {
    const cargo = site === field.mill ? "Flour" : site.name;
    assert.equal(
      restored.crew.reduce((sum, m) => sum + (m.basinReceipt[cargo] ?? 0), 0),
      site.banked,
    );
  }
  const total = Object.values(town.stores).reduce((a, b) => a + b, 0);
  assert.equal(
    total + 5 * town.lastBasin.iron + 10 * town.lastBasin.fuel,
    field.banked - 3 - field.siege.spoiled,
  );
  const cargo = JSON.stringify(town.stores);
  while (!town.expedition && town.tick < 26000) stepVoyage(town);
  assert.equal(town.journeys, 6);
  assert.equal(town.expedition.crew[0].style, "Bow");
  assert.equal(JSON.stringify(town.stores), cargo);
  town.expedition.crew[0].site = {};
  assert.throws(() => unpackWorld(packWorld(town), names), /Incompatible expedition/);
  console.log("Next Basin", town.tick, "stores", total);
}

{
  const {
    courier,
    iceReturn,
    abbeyReturn,
    huntEnd,
    winterTrails,
    wearMadder,
  } = require("./runtime.cjs");
  const town = valley(names, true);
  while (town.tick < 610) stepVoyage(town);
  const hunter = town.crew.find((m) => m.role === 5);
  Object.assign(hunter, { load: 1, direction: -1, drinking: town.crew[1].name, progress: 105 });
  town.hawk = { ready: true, owner: hunter, start: town.tick - 38 };
  courier(town);
  assert.equal(hunter.load, 0);
  assert.equal(hunter.drinking, null);
  assert.ok(unpackWorld(packWorld(town), names).hawk.carrying);
  town.open = 600;
  town.packs[1].donor = hunter.name;
  town.packs[1].raised = town.tick - 50;
  for (const basinStyle of ["Bow", "Musket", "Briar"]) {
    const scout = { ...hunter, basinStyle, load: 1, grip: true };
    scout.progress = huntEnd(scout);
    assert.ok(scout.progress < scout.road.length);
    abbeyReturn(town, scout);
    assert.ok(scout.road.refuge);
    const winter = { ...scout, road: winterTrails[0], returnRoad: null };
    winter.progress = huntEnd(winter);
    const gap = winter.road.length - winter.progress;
    iceReturn({ ...town, journeys: 1 }, winter);
    assert.equal(winter.returnRoad, winterTrails[0]);
    assert.ok(Math.abs(winter.road.length - winter.progress - gap) < 0.001);
  }
  const member = town.crew[0];
  member.basinOriginal = member.look;
  member.look = { ...member.look, dye: "madder", floweringHem: true };
  for (const part of ["hair", "garment", "dye"]) assert.ok(issueOrder(town, member.name, part));
  const changed = { ...member.look };
  delete changed.floweringHem;
  const scout = { originalLook: member.basinOriginal, look: member.look };
  wearMadder(scout, false);
  assert.deepEqual(scout.look, changed);
}
{
  const town = contest("bow", true);
  const client = town.crew[0];
  Object.assign(client, {
    stash: 0,
    mantle: 1,
    fur: 2,
    tailoring: true,
    settingTrip: true,
    booking: { begin: 82 },
  });
  while (town.expedition) stepVoyage(town);
  assert.equal(client.booking, null);
  assert.ok(!client.tailoring && !client.settingTrip);
  while (town.travel < 120) stepVoyage(town);
  assert.equal(client.stash, 0);
  assert.equal(client.fur, 2);
}
function contest(style, push, assistance = false, recallAt = 0) {
  const town = embark(),
    field = town.expedition,
    scout = field.crew[0];
  for (const member of field.crew) basinOrder(member, null);
  const order = (text) => fieldCommand(field, scout.name, text);
  assert.ok(order(style));
  assert.ok(order("gather Opal"));
  assert.ok(order("push"));
  assert.ok(order("withdraw"));
  assert.equal(scout.push, false);
  if (push) assert.ok(order("push"));
  while (field.tick < 1100 && !["back", "fallen"].includes(scout.state)) {
    if (recallAt && field.tick === recallAt) assert.ok(order("recall"));
    if (assistance && field.tick === 60)
      assert.ok(fieldCommand(field, field.crew[1].name, "gather Opal"));
    stepVoyage(town);
  }
  return town;
}
{
  const town = contest("bow", false),
    scout = town.expedition.crew[0];
  assert.equal(scout.state, "back");
  assert.equal(scout.wounds, 4);
  assert.equal(fieldActivity(scout, town.expedition), "Wound limit");
  assert.equal(scout.casualties, 0);
  assert.equal(scout.jewel.rank, 2);
  while (town.expedition.tick < 680) stepVoyage(town);
  assert.equal(scout.casualties, 0);
}
{
  const town = contest("sword", false);
  const field = town.expedition;
  while (field.tick < 661) stepVoyage(town);
  assert.equal(fieldActivity(field.crew[0], field), "Fleeing the spring drake");
  const resumed = unpackWorld(packWorld(town), names);
  for (const run of [town, resumed]) {
    const scout = run.expedition.crew[0];
    assert.equal(scout.site.target, scout);
    assert.equal(scout.push, false);
    while (run.expedition.tick < 664) stepVoyage(run);
    assert.equal(scout.state, "fallen");
    assert.equal(scout.lostJewel, "keeper");
    assert.equal(scout.site.hits, 5);
  }
  assert.equal(packWorld(town), packWorld(resumed));
  const early = contest("sword", false, false, 614);
  const escaping = early.expedition.crew[0];
  while (early.expedition.tick < 700) stepVoyage(early);
  assert.equal(escaping.state, "back");
  assert.equal(escaping.casualties, 0);
  assert.equal(escaping.wounds, 4);
  assert.equal(escaping.site.target, null);
  const aided = contest("sword", false, true);
  while (aided.expedition.tick < 680) stepVoyage(aided);
  const runner = aided.expedition.crew[0];
  assert.equal(runner.wounds, 4);
  assert.equal(runner.state, "back");
  assert.equal(runner.site.hp, 0);
  assert.equal(runner.jewel.rank, 2);
}
{
  let town = contest("bow", true);
  const scout = town.expedition.crew[0],
    name = scout.name;
  assert.equal(scout.wounds, 5);
  assert.equal(scout.state, "fallen");
  assert.equal(scout.jewel, null);
  assert.equal(scout.lostJewel, "keeper");
  assert.deepEqual(scout.lostKit, { "#1 Sun brooch": 1 });
  town = unpackWorld(packWorld(town), names);
  const field = town.expedition,
    recovered = field.crew[0];
  recovered.fell++;
  assert.throws(() => unpackWorld(packWorld(town), names), /Incompatible expedition/);
  recovered.fell--;
  for (const order of ["recall", "push", "gather Iron", "sword"])
    assert.equal(fieldCommand(field, name, order), false);
  for (let i = 0; i < 79; i++) stepVoyage(town);
  assert.equal(recovered.state, "fallen");
  stepVoyage(town);
  assert.equal(recovered.state, "home");
  assert.equal(recovered.run, 0);
  assert.equal(recovered.deckAt, recovered.deckPath.length);
  for (const stranded of [false, true]) {
    const retry = unpackWorld(packWorld(town), names);
    const trip = retry.expedition;
    const scout = trip.crew[0];
    const walk = Math.ceil(scout.deckPath.length / deckPace);
    if (stranded) while (trip.tick < basinDeadline - walk - 20) stepVoyage(retry);
    assert.ok(fieldCommand(trip, name, "gather Opal"));
    if (!stranded) {
      scout.site.hp = 1000;
      assert.ok(fieldCommand(trip, name, "push"));
    }
    while (trip.tick < basinDeadline && scout.casualties === 1) stepVoyage(retry);
    assert.equal(scout.state, stranded ? "stranded" : "fallen");
    assert.deepEqual(scout.lostKit, { "#1 Sun brooch": 1 });
    assert.equal(scout.lostJewel, "keeper");
    const priorHauling = retry.crew[0].xp.hauling ?? 0;
    const resumed = unpackWorld(packWorld(retry), names);
    stepVoyage(retry);
    stepVoyage(resumed);
    assert.ok(packWorld(retry) === packWorld(resumed));
    assert.equal(retry.crew[0].xp.hauling ?? 0, priorHauling);
  }
  const fallenXP = town.crew[0].xp.hauling ?? 0;
  while (town.expedition) stepVoyage(town);
  town = unpackWorld(packWorld(town), names);
  assert.equal(town.crew[0].xp.hauling ?? 0, fallenXP);
  assert.deepEqual(town.lastBasin.fallen, [name]);
  assert.equal(town.crew[0].deaths, 1);
  assert.equal(town.crew[0].jewels.veil.rank, 1);
  assert.equal(town.crew[0].jewels.keeper, undefined);
  assert.equal(town.crew[1].jewel.rank, 2);
}
{
  const town = contest("sword", true),
    field = town.expedition,
    scout = field.crew[0];
  const prior = town.crew[0].xp.hunting ?? 0;
  const banked = scout.saved;
  scout.saved = 1.5;
  assert.throws(() => unpackWorld(packWorld(town), names), /Incompatible expedition/);
  scout.saved = banked;
  const beforeHauling = town.crew[0].xp.hauling ?? 0;
  assert.equal(scout.wounds, 4);
  assert.ok(scout.bundle);
  assert.equal(scout.pendingHunting, 0);
  assert.ok(fieldCommand(field, scout.name, "gather Pears"));
  assert.equal(fieldActivity(scout, field), "Delivering opal");
  assert.equal(fieldDelivery(scout), "15 carried · Next: pears · 0 banked");
  while (!scout.saved && field.tick < basinDeadline) stepVoyage(town);
  assert.equal(fieldActivity(scout, field), "Unloading");
  assert.equal(fieldDelivery(scout), "Next: pears · 15 banked · +1200 Hunting XP pending");
  assert.equal(scout.pendingHunting, 1200);
  assert.equal(town.crew[0].xp.hunting ?? 0, prior);
  assert.equal(scout.push, false);
  while (town.expedition) stepVoyage(town);
  assert.equal(town.crew[0].xp.hunting, prior + 1200);
  assert.equal(town.crew[0].xp.hauling, beforeHauling + scout.saved * 3);
  assert.equal(town.crew[0].jewel.rank, 2);
  console.log("Opal retreat, casualty, recovery and delivery passed");
}

{
  const town = embark(),
    field = town.expedition;
  const crew = field.crew.slice(10);
  for (const member of crew) basinOrder(member, null);
  const check = (world) => {
    const flight = world.crew
      .slice(10)
      .filter((m) => m.deckAt > m.deckPath.stops[2] && m.deckAt < m.deckPath.length);
    assert.ok(flight.length <= 1, "two workers on the upper flight");
    return flight[0];
  };
  for (let i = 0; i < 50; i++) stepBasin(field);
  const first = check(field);
  assert.ok(first);
  basinOrder(first, field.sites[0]);
  const copy = unpackWorld(packWorld(town), names);
  for (let i = 0; i < 400; i++) {
    stepVoyage(town);
    stepVoyage(copy);
    check(field);
  }
  assert.equal(packWorld(town), packWorld(copy));
  assert.ok(first.run > 0);
  assert.ok(crew.filter((m) => m !== first).every((m) => m.deckAt === m.deckPath.length));
  for (const member of crew) basinOrder(member, field.sites[1]);
  for (let i = 0; i < 400; i++) {
    stepBasin(field);
    check(field);
  }
  assert.ok(crew.every((m) => m.deckAt === 0));
  console.log("Upper stair recall, reversal, save and descent passed");
}

{
  const town = valley(names, true);
  let copy;
  let peak = 0;
  while (town.tick < 14488) {
    stepVoyage(town);
    if (copy) stepVoyage(copy);
    if (town.tick === 9631) copy = unpackWorld(packWorld(town), names);
    if (town.phase !== "boarding") continue;
    const flight = [];
    for (const { transfer } of town.crew) {
      if (!transfer || transfer.path.points.at(-1)[1] >= 310) continue;
      const { path, at, previous } = transfer;
      assert.ok(at >= previous);
      const climbed = stairHeight(path, at);
      if (climbed === null) continue;
      for (const other of flight) checkGap(climbed, other, town.tick);
      flight.push(climbed);
    }
    peak = Math.max(peak, flight.length);
  }
  assert.ok(peak >= 3);
  assert.equal(town.expedition.tick, 0);
  assert.equal(packWorld(town), packWorld(copy));
  console.log("Boarding peak", peak, "next expedition", town.tick);
}

{
  const town = embark();
  assert.equal(orderWheel(town), false);
  while (town.tick < 14488) stepVoyage(town);
  const control = unpackWorld(packWorld(town), names);
  assert.ok(orderWheel(town));
  assert.ok(orderWheel(town));
  assert.deepEqual(town.stores, control.stores);
  assert.ok(orderWheel(town));
  const ready = unpackWorld(packWorld(town), names);
  while (ready.expedition.tick < 1929) stepVoyage(ready);
  assert.deepEqual(ready.stores, control.stores);
  stepVoyage(ready);
  assert.equal(orderWheel(ready), false);
  assert.equal(ready.expedition.siege.reserve, 0);
  const { worldHash } = require("./voyage-hash.cjs");
  assert.equal(ready.expedition.siege.fitted, 1930);
  const fitting = unpackWorld(packWorld(ready), names);
  assert.equal(fitting.expedition.siege.fitted, 1930);
  assert.equal(worldHash(fitting), worldHash(ready));
  const legacy = require("./runtime.cjs").packGraph(ready);
  assert.equal(worldHash(unpackWorld(legacy, names)), worldHash(ready));
  for (const [name, amount] of Object.entries({ Tin: 6, Quartz: 5, "Bog oak": 4 }))
    assert.equal(ready.stores[name], control.stores[name] - amount);
  while (ready.expedition.tick < 2023) stepVoyage(ready);
  assert.equal(ready.expedition.siege.charge, 25);
  assert.equal(ready.expedition.siege.reserve, 1);
  const copy = unpackWorld(packWorld(ready), names);
  const broken = unpackWorld(packWorld(ready), names);
  broken.expedition.siege.reserve = 7;
  assert.throws(() => unpackWorld(packWorld(broken), names), /Incompatible expedition/);
  for (const run of [control, ready, copy]) while (run.expedition) stepVoyage(run);
  assert.equal(packWorld(ready), packWorld(copy));
  assert.equal(control.lastBasin.spoiled, 6);
  assert.equal(ready.lastBasin.spoiled, 0);
  const kept = unpackWorld(packWorld(ready), names);
  while (!kept.expedition && kept.tick < 32000) stepVoyage(kept);
  assert.equal(kept.expedition.siege.reserve, 0);
  assert.ok(orderWheel(kept));
  assert.ok(orderWheel(kept));
  assert.deepEqual(kept.stores, ready.stores);
  console.log(
    "Flywheel persisted. Spoilage",
    control.lastBasin.spoiled,
    "to",
    ready.lastBasin.spoiled,
  );
}

{
  const town = embark();
  while (town.tick < 11443) stepVoyage(town);
  const order = issueOrder;
  for (const kind of ["keeper", "drake", "veil"]) {
    const wearer = town.crew.find((m) => m.jewel?.kind === kind);
    const { Amber, Silver } = town.stores;
    assert.ok(order(town, wearer.name, "setAmber"));
    assert.equal(order(town, wearer.name, "setAmber"), false);
    assert.equal(town.stores.Amber, Amber - 2);
    assert.equal(town.stores.Silver, Silver - 1);
    const copy = unpackWorld(packWorld(town), names);
    const m = copy.crew[wearer.index];
    const rank = m.jewel.rank;
    assert.equal(m.jewel.amber, true);
    assert.equal(m.jewels[kind], m.jewel);
    assert.ok(order(copy, m.name, "storeJewel"));
    assert.ok(order(copy, m.name, "jewel"));
    const duel = (amber, rank, health, charge) => {
      const target = {
        ...m,
        role: 5,
        fighting: true,
        jewel: { ...m.jewel, amber },
        load: 0,
        stun: 0,
        xp: {},
        inlay: 0,
        mantle: 0,
        tusk: false,
        strike: 7,
        basinStyle: "Sword",
      };
      const world = { ...copy, crew: [target] };
      const pack = { health, rank, charge, target, broken: -100, entry: -100 };
      assert.equal(order(world, target.name, "storeJewel"), false);
      hunt(world, pack, 0);
      return [pack.health, target.stagger, target.load];
    };
    if (kind === "keeper") assert.equal(duel(true, 1, 1, 10)[2], 1 + rank);
    if (kind === "drake") assert.equal(duel(true, 1, 20, 10)[0], 17 - rank);
    if (kind === "veil") assert.equal(duel(true, 1, 20, 1)[1], 9 - 2 * rank);
    assert.equal(duel(true, 0, 20, 10)[0], 17);
    m.jewel.amber = "yes";
    assert.throws(() => unpackWorld(packWorld(copy), names), /ownership/);
  }
  console.log("Amber costs, three hunting effects, locked swaps and save validation passed");
}

{
  const { valley, stepVoyage, fieldCommand, issueOrder, packWorld, unpackWorld, basinOrder } =
    require("./runtime.cjs");
  const town = valley(names, true);
  while (!town.expedition && town.tick < 5000) stepVoyage(town);
  const first = town.expedition;
  for (const [index, style] of ["bow", "briar", "sword"].entries()) {
    const name = first.crew[index].name;
    assert.ok(fieldCommand(first, name, style));
    assert.ok(fieldCommand(first, name, "gather Opal"));
  }
  while (town.tick < 11443) stepVoyage(town);
  const wearer = town.crew.find((m) => m.jewel?.rank === 2);
  const name = wearer.name;
  const start = packWorld(town);
  const price = [town.stores.Opal, town.stores.Silver];
  assert.ok(issueOrder(town, name, "setOpal"));
  assert.ok(!issueOrder(town, name, "setAmber"));
  assert.ok(!issueOrder(town, name, "setOpal"));
  assert.deepEqual([town.stores.Opal, town.stores.Silver], [price[0] - 6, price[1] - 2]);
  const mounted = packWorld(town);
  wearer.jewel.amber = true;
  assert.throws(() => unpackWorld(packWorld(town), names), /jewel ownership/);
  delete wearer.jewel.amber;
  wearer.jewel.opal = 2;
  assert.throws(() => unpackWorld(packWorld(town), names), /jewel ownership/);
  const journey = (save, help, store = false) => {
    const run = unpackWorld(save, names);
    if (store) assert.ok(issueOrder(run, name, "storeJewel"));
    while (!run.expedition && run.tick < 17000) stepVoyage(run);
    const field = run.expedition,
      scout = field.crew[wearer.index];
    for (const member of field.crew) basinOrder(member, null);
    assert.ok(fieldCommand(field, name, "sword"));
    assert.ok(fieldCommand(field, name, "gather Opal"));
    let copy;
    while (field.tick < 820) {
      if (help && field.tick === 52) {
        assert.ok(fieldCommand(field, field.crew[0].name, "bow"));
        assert.ok(fieldCommand(field, field.crew[0].name, "gather Opal"));
      }
      stepVoyage(run);
      if (copy) stepVoyage(copy);
      else if (scout.state === "hurt") copy = unpackWorld(packWorld(run), names);
    }
    assert.ok(copy && packWorld(copy) === packWorld(run));
    const result = [scout.wounds, scout.bundle, scout.site.fall, field.crew[0].wounds];
    if (!help) {
      assert.equal(scout.casualties, 1);
      while (run.expedition && run.tick < 19000) stepVoyage(run);
      assert.ok(!run.expedition);
      assert.equal(!!run.crew[wearer.index].jewels?.keeper?.opal, store);
    }
    return result;
  };
  // The drake locks onto the helper at 608. Three shorter staggers
  // let the wearer finish it before the helper takes the hit at 628.
  assert.deepEqual(journey(start, true), [3, 15, 632, 1]);
  assert.deepEqual(journey(mounted, true), [3, 15, 626, 0]);
  journey(mounted, false);
  journey(mounted, false, true);
  console.log("Opal setting, contested harvest, interrupted recovery and loss passed");
}

{
  const roster = Array.from({ length: 14 }, (_, i) => "Demo" + (i + 1));
  const city = valley(roster, true);
  city.voyage = true;
  const restore = (run) => unpackWorld(packWorld(run), roster);
  const advance = (run, tick) => {
    while (run.tick < tick) stepVoyage(run);
  };
  // Recovery distance varies with the approach to the ridge. Place the order
  // when the next expedition opens, before anyone has started work.
  const nextBasin = () => {
    const limit = city.tick + 16000;
    do stepVoyage(city);
    while (city.expedition?.tick !== 0 && city.tick < limit);
    assert.equal(city.expedition?.tick, 0);
    return city.tick;
  };
  nextBasin();
  nextBasin();
  assert.ok(orderWheel(city));
  const prior = city.crew.map((m) => ({ ...m.xp }));
  const strokes = roster.map(() => 0);
  while (city.expedition.tick < basinDeadline) {
    stepVoyage(city);
    const { tick, crew } = city.expedition;
    if (tick < 1930 || tick >= 2620) continue;
    for (const m of crew) {
      if (
        m.state === "home" &&
        !m.delay &&
        m.deckAt === m.deckPath.length &&
        (tick + m.index * 7) % 24 === 12
      )
        strokes[m.index]++;
    }
  }
  const cargo = city.expedition.crew.map((m) => m.saved);
  assert.ok(strokes.includes(0) && strokes.some((n) => n > 10));
  assert.ok(cargo.includes(0) && cargo.some((n) => n > 0));
  for (const m of city.crew) {
    assert.equal(m.xp.engineering ?? 0, (prior[m.index].engineering ?? 0) + 60 * strokes[m.index]);
    assert.equal(m.xp.hauling, prior[m.index].hauling);
  }
  const departing = restore(city);
  stepVoyage(city);
  stepVoyage(departing);
  assert.equal(packWorld(city), packWorld(departing));
  for (const m of city.crew)
    assert.equal(m.xp.hauling ?? 0, (prior[m.index].hauling ?? 0) + 80 * cargo[m.index]);
  for (const [tier, tin, quartz, oak] of [
    [2, 12, 10, 8],
    [3, 6, 18, 12],
  ]) {
    const start = nextBasin();
    const before = { ...city.stores };
    const control = restore(city);
    assert.ok(orderWheel(city));
    assert.ok(orderWheel(city));
    assert.equal(city.expedition.siege.ordered, false);
    assert.deepEqual(city.stores, before);
    assert.ok(orderWheel(city));
    advance(city, start + 1929);
    assert.deepEqual(city.stores, before);
    const copy = restore(city);
    const short = restore(city);
    short.stores.Quartz = quartz - 1;
    assert.throws(() => restore(short), /Incompatible expedition/);
    stepVoyage(short);
    assert.equal(short.stores.Tin, before.Tin);
    assert.equal(short.expedition.siege.ordered, false);
    stepVoyage(city);
    assert.equal(city.flywheel, tier);
    assert.equal(orderWheel(city), false);
    assert.deepEqual(city.stores, {
      ...before,
      Tin: before.Tin - tin,
      Quartz: before.Quartz - quartz,
      "Bog oak": before["Bog oak"] - oak,
    });
    const full = 3 * tier + 3;
    advance(city, start + 2180);
    assert.equal(city.expedition.siege.reserve, full);
    const filled = restore(city);
    const frame = packWorld(city, true);
    assert.equal(packWorld(unpackWorld(frame, roster, [], true), true), frame);
    const bad = restore(city);
    bad.expedition.siege.reserve++;
    assert.throws(() => restore(bad), /Incompatible expedition/);
    for (const value of [1, 2.5, 6, "3", "4", "5"]) {
      bad.flywheel = value;
      assert.throws(() => restore(bad), /Invalid flywheel/);
    }
    for (const run of [control, city, copy, filled]) advance(run, start + 2222);
    assert.equal(packWorld(copy), packWorld(city));
    assert.equal(packWorld(filled), packWorld(city));
    assert.equal(city.expedition.siege.reserve, full - 7);
    assert.equal(control.expedition.siege.spoiled, tier === 2 ? 1 : 0);
    assert.equal(city.expedition.siege.spoiled, 0);
  }
  nextBasin();
  assert.equal(city.flywheel, 3);
  assert.equal(city.expedition.siege.reserve, 0);
  city.stores.Silver = 23;
  assert.equal(orderWheel(city), false);
}
