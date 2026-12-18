const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { readCrew } = require("./crew.cjs");
const { orderInput } = require("./input.cjs");
const { openClock, openVoyage, localClock } = require("./clock.cjs");
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "orchard-crew-"));
const file = path.join(folder, "save.json"),
  config = path.join(folder, "crew.json");
const citizens = Array.from({ length: 20 }, (_, i) => ({ id: "local:" + i, name: "Reed_" + i }));
const write = (list, streamer = "local:0") =>
  fs.writeFileSync(config, JSON.stringify({ streamer, citizens: list }));
const send = (events) =>
  spawnSync(
    process.execPath,
    [path.join(__dirname, "owner.cjs"), file, "--voyage", "--frames", "--crew", config],
    {
      encoding: "utf8",
      input: events.map((event) => JSON.stringify(event)).join("\n") + "\n",
      timeout: 8000,
    },
  );
try {
  const full = Array.from({ length: 101 }, (_, i) => ({ id: "local:" + i, name: "Reed_" + i }));
  write(full.slice(0, 100));
  assert.equal(readCrew(config).names.length, 100);
  for (const list of [
    [],
    full,
    [citizens[0], citizens[0]],
    [citizens[0], { id: "other", name: "reed_0" }],
    [{ id: "bad id", name: "xx" }],
    [{ id: "local:0", name: "bad name" }],
    [citizens[1]],
  ]) {
    write(list);
    assert.throws(() => readCrew(config));
  }
  let visits = 0;
  for (let n = 1; n <= 20; n++) {
    write(citizens.slice(0, n));
    const { names } = readCrew(config);
    const owner = localClock(names, null, null, undefined, true);
    let saved;
    for (let tick = 1; tick < 12000; tick++) {
      owner.step();
      if (tick % 250 === 0 && !saved && JSON.parse(owner.snapshot()).town.expedition) {
        saved = localClock(names, owner.snapshot(), null, undefined, true);
        visits++;
      } else saved?.step();
    }
    assert.ok(saved && saved.snapshot() === owner.snapshot(), "Voyage restart failed for " + n);
  }
  // Everyone asks for a fitting on the same crossing. The furthest
  // freight hand must finish at the bench and walk back before unloading.
  const { valley, stepTown, deckPoint, unpackWorld, packWorld } = require("./runtime.cjs");
  const crowd = valley(
    citizens.map((c) => c.name),
    true,
  );
  while (crowd.phase !== "boarding" && crowd.tick < 4000) stepTown(crowd);
  for (const member of crowd.crew) member.stash = 1;
  while (crowd.phase === "boarding" && crowd.tick < 5000) stepTown(crowd);
  assert.equal(crowd.phase, "travel");
  for (const member of crowd.crew.slice(16, 18)) {
    const path = member.transfer.path;
    const [x] = path.points.at(-1);
    assert.deepEqual(path.points.at(-2), [x < 433 ? 397 : 497, 410]);
    for (let at = path.stops.at(-3); at < path.length; at++) {
      const [left, base] = deckPoint(path, at);
      if (left >= 585 && left <= 672) assert.ok(base <= 411);
      assert.ok(Math.hypot(left - 433, base - 433) > 20);
    }
  }
  const booked = new Map();
  for (const { booking } of crowd.crew) {
    assert.ok(booking);
    const walk = Math.ceil(booking.path.length / 4.8);
    assert.ok(booking.begin >= walk && booking.begin + 40 + walk < 430);
    assert.ok(booking.begin >= (booked.get(booking.index) ?? 0));
    booked.set(booking.index, booking.begin + 40);
  }
  while (crowd.phase === "travel") stepTown(crowd);
  assert.ok(crowd.crew.every((m) => m.inlay || m.grip));
  write(citizens);
  const { names, binding } = readCrew(config);
  // A legacy owner knows only the fingerprint. First upgrade needs the original names.
  const legacy = openVoyage(names, file, undefined, binding);
  for (const unbound of [legacy, openVoyage(names, path.join(folder, "unbound"))]) {
    assert.equal(
      unbound.deliver(names[0], "ignored", () => assert.fail("Unbound delivery")),
      false,
    );
  }
  legacy.checkpoint();
  const original = fs.readFileSync(file);
  const swapped = citizens.map((person, i) => ({
    ...person,
    name: i === 0 ? "Reed_2" : i === 2 ? "Reed_0" : person.name,
  }));
  write(swapped);
  assert.notEqual(send([]).status, 0);
  assert.deepEqual(fs.readFileSync(file), original);
  write(citizens);
  fs.writeFileSync(file + ".v1", "earlier backup");
  assert.notEqual(send([]).status, 0);
  assert.equal(fs.readFileSync(file + ".v1", "utf8"), "earlier backup");
  assert.deepEqual(fs.readFileSync(file), original);
  fs.renameSync(file + ".v1", file + ".earlier");
  const order = {
    type: "message",
    id: "order-1",
    account: "local:2",
    login: "reed_0",
    display: "Reed_0",
    role: "streamer",
    text: "!trail",
    emotes: [],
  };
  {
    const group = [...citizens, { id: "local:20", name: "Reed_20" }];
    const save = path.join(folder, "called.json");
    const start = () => {
      write(group);
      const roster = readCrew(config);
      const clock = openVoyage(roster.names, save, undefined, roster);
      return { clock, send: orderInput(roster, clock) };
    };
    const before = start();
    const call = { ...order, text: "!where" };
    assert(before.send(call));
    group[2] = { ...group[2], name: "Juniper" };
    const after = start();
    assert.equal(new Map(after.clock.labels).get("Reed_2"), "Juniper");
    assert.equal(after.send(call), false);
    assert.equal(after.clock.snapshot(), before.clock.snapshot());
    assert.deepEqual(
      unpackWorld(after.clock.snapshot(), [...names, "Reed_20"], [], true).calls.map((c) => c.name),
      ["Reed_2"],
    );
    write(citizens);
  }
  const result = send([
    { sender: "Reed_0", message: "!trail" },
    { senderId: "unknown", message: "!trail" },
    { ...order, account: "unknown", senderId: "local:0", message: "!trail" },
    { ...order, type: "delete", senderId: "local:0", message: "!trail" },
    order,
    order,
  ]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stderr.trim().split("\n"), [
    "rejected",
    "rejected",
    "rejected",
    "rejected",
    "accepted",
    "rejected",
  ]);
  assert.ok(!result.stdout.includes("local:2") && !result.stdout.includes(binding));
  assert.deepEqual(fs.readFileSync(file + ".v1"), original);
  const upgraded = fs.readFileSync(file);
  const envelope = JSON.parse(upgraded);
  assert.equal(envelope.version, 4);
  const [[key, [digest]]] = envelope.deliveries;
  assert.equal(key, "Reed_2");
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.ok(!result.stdout.includes(digest) && !upgraded.includes(order.id));
  const priorVersion = { ...envelope, version: 2, deliveries: undefined };
  fs.writeFileSync(file, JSON.stringify(priorVersion));
  assert.deepEqual(
    JSON.parse(openVoyage(names, file, undefined, readCrew(config)).snapshot()),
    JSON.parse(
      require("./runtime.cjs").packWorld(
        require("./runtime.cjs").unpackWorld(JSON.stringify(envelope.world), names),
        true,
      ),
    ),
  );
  for (const broken of [
    { ...envelope, world: { ...envelope.world, $schema: 999 } },
    { ...envelope, world: { ...envelope.world, town: null } },
    { ...envelope, version: 3 },
    { ...envelope, version: 2 },
    ...[
      undefined,
      null,
      [],
      [["unknown", [digest]]],
      [[key, []]],
      [[key, ["invalid"]]],
      [[key, [digest, digest]]],
      [...envelope.deliveries, ...envelope.deliveries],
      [[key, Array.from({ length: 129 }, (_, i) => String(i).padStart(64, "0"))]],
    ].map((deliveries) => ({ ...envelope, deliveries })),
    { ...envelope, version: undefined },
    { ...envelope, keys: envelope.keys.slice().reverse() },
    { ...envelope, keys: [] },
  ]) {
    const bytes = JSON.stringify(broken);
    fs.writeFileSync(file, bytes);
    assert.notEqual(send([]).status, 0);
    assert.equal(fs.readFileSync(file, "utf8"), bytes);
  }
  fs.writeFileSync(file, upgraded);
  write([...citizens].reverse());
  assert.equal(readCrew(config).binding, binding);
  assert.equal(send([{ senderId: "local:2", message: "!kit" }]).status, 0);
  const open = () => openVoyage(names, file, undefined, readCrew(config));
  const owner = open();
  const crew = JSON.parse(owner.snapshot()).town.crew;
  assert.deepEqual(
    crew.filter((m) => m.destination === 0).map((m) => m.name),
    ["Reed_2"],
  );
  assert.throws(() => openClock(names, file, undefined, true), /crew file/);
  const before = fs.readFileSync(file);
  for (const [list, streamer] of [
    [citizens, "local:2"],
    [[...citizens.slice(0, 19), { id: "other", name: "Reed_19" }], "local:0"],
  ]) {
    write(list, streamer);
    assert.notEqual(send([]).status, 0);
    assert.deepEqual(fs.readFileSync(file), before);
  }
  write(citizens);
  let now = JSON.parse(owner.snapshot()).town.tick;
  while (now++ < 2900) owner.step();
  owner.stop();
  write(swapped.slice().reverse());
  const renamed = open();
  const control = localClock(
    names,
    JSON.stringify(JSON.parse(fs.readFileSync(file)).world),
    null,
    undefined,
    true,
  );
  assert.equal(renamed.snapshot(), owner.snapshot());
  assert.equal(new Map(renamed.labels).get("Reed_2"), "Reed_0");
  assert.equal(orderInput(readCrew(config), renamed)({ ...order, text: "!gather Bog oak" }), false);
  assert.equal(renamed.snapshot(), owner.snapshot());
  assert.ok(renamed.chat("Reed_0", "!gather Bog oak"));
  assert.ok(control.chat("Reed_2", "!gather Bog oak"));
  assert.notEqual(renamed.snapshot(), owner.snapshot());
  assert.equal(renamed.snapshot(), control.frame());
  for (let i = 0; i < 100; i++) {
    renamed.step();
    control.step();
  }
  assert.equal(renamed.snapshot(), control.frame());
  const lens = { ...order, account: "local:0", text: "!lens" };
  const vote = send([
    { senderId: "local:1", sender: "Reed_0", message: "!lens" },
    { ...order, text: "!lens" },
    { ...order, account: "local:0", role: "viewer", text: "!lens" },
    { ...order, account: "local:0", text: "!lens" },
  ]);
  assert.deepEqual(vote.stderr.trim().split("\n"), [
    "rejected",
    "rejected",
    "accepted",
    "rejected",
  ]);
  const afterVote = fs.readFileSync(file);
  assert.equal(send([lens]).stderr.trim(), "rejected");
  assert.deepEqual(fs.readFileSync(file), afterVote);
  assert.equal(JSON.parse(open().snapshot()).town.expedition.siege.lens, true);
  const window = Array.from({ length: 128 }, (_, i) => ({ ...lens, id: "toggle-" + i }));
  const batch = send(window);
  assert.equal(batch.status, 0, batch.stderr);
  assert.deepEqual(batch.stderr.trim().split("\n"), Array(128).fill("accepted"));
  assert.equal(send([window[0]]).stderr.trim(), "rejected");
  assert.equal(send([lens]).stderr.trim(), "accepted");
  assert.equal(send([window[0]]).stderr.trim(), "accepted");
  const stable = fs.readFileSync(file);
  fs.writeFileSync(file + ".writing", "busy");
  const retry = { ...lens, id: "after-failure" };
  const interrupted = open();
  assert.throws(() => orderInput(readCrew(config), interrupted)(retry), /EEXIST/);
  assert.throws(() => interrupted.stop(), /EEXIST/);
  fs.unlinkSync(file + ".writing");
  assert.throws(() => interrupted.checkpoint(), /EEXIST/);
  assert.deepEqual(fs.readFileSync(file), stable);
  assert.equal(send([retry]).stderr.trim(), "accepted");
  console.log("Crew sizes resumed in Basin", visits, "and account binding preserved");
  for (const count of [1, 5, 9, 14, 15, 19]) {
    write(citizens.slice(0, count));
    const crew = readCrew(config, 20);
    const pathA = path.join(folder, "join-" + count);
    const pathB = pathA + ".copy";
    const load = (file) => openVoyage(crew.names, file, undefined, crew);
    let live = load(pathA);
    const state = () => JSON.parse(live.snapshot()).town;
    while (!state().expedition && state().tick < 5000) live.step();
    assert.ok(state().expedition);
    const dispatch = orderInput(crew, live);
    const event = { type: "join", name: "Ada", account: "arriving:1" };
    for (const invalid of [
      { ...event, account: "local:0" },
      { ...event, name: "reed_0" },
      { ...event, name: "bad name" },
    ])
      assert.equal(dispatch(invalid), false);
    const before = live.snapshot();
    assert.ok(dispatch(event));
    assert.equal(dispatch(event), false);
    assert.equal(dispatch({ senderId: event.account, message: "!trail" }), false);
    assert.equal(live.snapshot(), before);
    if (count === 19)
      assert.equal(dispatch({ ...event, name: "Bee", account: "arriving:2" }), false);
    fs.copyFileSync(pathA, pathB);
    const replay = load(pathB);
    for (let i = 0; i < 4500 && !live.arrivals().length; i++) {
      live.step();
      replay.step();
    }
    assert.equal(state().phase, "unloading");
    assert.deepEqual(live.arrivals(), ["Ada"]);
    assert.equal(live.snapshot(), replay.snapshot());
    const restored = load(pathA);
    assert.equal(restored.snapshot(), live.snapshot());
    live = restored;
    const resumed = orderInput(crew, live);
    assert.equal(resumed(event), false);
    assert.equal(resumed({ senderId: event.account, message: "!lens" }), false);
    const incoming = { ...order, account: event.account };
    assert.ok(resumed(incoming));
    assert.equal(orderInput(crew, load(pathA))(incoming), false);
    assert.ok(!live.snapshot().includes(event.account));
    const members = JSON.parse(live.snapshot()).town.crew;
    if (count >= 15) {
      const active = unpackWorld(live.snapshot(), crew.names, live.arrivals(), true).crew;
      const arrival = active.find((m) => m.name === "Ada");
      const peers = active.filter((m) => m !== arrival && m.look.face === arrival.look.face);
      assert.equal(peers.length, 1);
      for (const part of ["hair", "garment", "dye"])
        assert.notEqual(arrival.look[part], peers[0].look[part]);
    }
    assert.deepEqual(
      members.filter((row) => row.destination === 0).map((row) => row.name),
      ["Ada"],
    );
    for (let i = 0; i < 12000; i++) {
      live.step();
      if (i % 500 === 0) {
        live.checkpoint();
        assert.equal(load(pathA).snapshot(), live.snapshot());
      }
    }
    assert.ok(state().journeys > 1);
  }
  console.log("Pending joins, admission, account orders and replay passed for six crew sizes");
  write(citizens.slice(0, 2));
  const ordinary = readCrew(config);
  const townFile = path.join(folder, "ordinary");
  const resumeTown = () => openClock(ordinary.names, townFile, undefined, false, ordinary);
  const town = resumeTown();
  assert.ok(town.join("later:1", "Zoe"));
  assert.ok(town.join("later:2", "Ada"));
  const originalOrder = { ...order, account: "local:0" };
  assert.ok(orderInput(ordinary, town)(originalOrder));
  const saved = JSON.parse(fs.readFileSync(townFile, "utf8"));
  assert.equal(saved.version, 4);
  assert.equal(saved.arrivals.aboard, 0);
  const waiting = resumeTown();
  assert.equal(waiting.snapshot(), town.snapshot());
  assert.equal(orderInput(ordinary, waiting)(originalOrder), false);
  const forged = JSON.stringify({ ...saved, deliveries: [["Zoe", saved.deliveries[0][1]]] });
  fs.writeFileSync(townFile, forged);
  assert.throws(resumeTown, /Invalid delivery history/);
  assert.equal(fs.readFileSync(townFile, "utf8"), forged);
  const { seats } = saved.arrivals;
  for (const arrivals of [
    { seats: [], aboard: 0 },
    { seats, aboard: 3 },
    { seats, aboard: "0" },
    { seats: [seats[0], [seats[0][0], "Ada"]], aboard: 0 },
  ]) {
    const invalid = JSON.stringify({ ...saved, arrivals });
    fs.writeFileSync(townFile, invalid);
    assert.throws(resumeTown, /Invalid admission|Invalid arrival/);
    assert.equal(fs.readFileSync(townFile, "utf8"), invalid);
  }
  // A rename can precede the first chat delivery.
  const v3 = { ...saved, version: 3, deliveries: undefined };
  for (const prior of [v3, saved]) {
    fs.writeFileSync(townFile, JSON.stringify(prior));
    const before = resumeTown();
    assert.ok(before.connection("later:1", 1, false));
    const upgraded = JSON.parse(fs.readFileSync(townFile));
    assert.equal(upgraded.version, 6);
    assert.deepEqual(upgraded.deliveries, prior.deliveries);
    assert.equal(upgraded.arrivals.seats[0].length, 4);
    assert.equal(resumeTown().snapshot(), before.snapshot());
    assert.equal(resumeTown().allows("later:1"), false);
    for (const invalid of [
      { ...prior, connections: upgraded.connections },
      { ...upgraded, arrivals: prior.arrivals },
    ]) {
      fs.writeFileSync(townFile, JSON.stringify(invalid));
      assert.throws(resumeTown, /Unsupported owner save version|Invalid arrival/);
    }
  }
  fs.writeFileSync(townFile, JSON.stringify(v3));
  const noReceipts = resumeTown();
  const frames = [];
  const detach = noReceipts.attach((frame) => frames.push(frame));
  assert.ok(noReceipts.rename("later:1", "Iris", 1));
  detach();
  assert.deepEqual(frames, [noReceipts.snapshot()]);
  const v5 = JSON.parse(fs.readFileSync(townFile));
  assert.equal(v5.version, 5);
  assert.ok(!Object.hasOwn(v5, "deliveries"));
  const reopened = resumeTown();
  assert.equal(reopened.snapshot(), noReceipts.snapshot());
  assert.equal(reopened.rename("later:1", "Moss", 1), false);
  const unchanged = seats.map(([hash, name]) => [hash, name, name, 0]);
  for (const malformed of [
    { ...v5, arrivals: undefined },
    { ...v5, arrivals: v3.arrivals },
    { ...v5, arrivals: { seats: unchanged, aboard: 0 } },
    { ...v3, arrivals: v5.arrivals },
    { ...saved, arrivals: v5.arrivals },
  ]) {
    const bytes = JSON.stringify(malformed);
    fs.writeFileSync(townFile, bytes);
    assert.throws(resumeTown, /Invalid arrival|Unsupported owner save version/);
    assert.equal(fs.readFileSync(townFile, "utf8"), bytes);
  }
  fs.writeFileSync(townFile, JSON.stringify(saved));
  const queuedOwner = resumeTown();
  const change = { type: "rename", account: "later:1", name: "Iris", revision: 2 };
  const sendRename = orderInput(ordinary, queuedOwner);
  for (const account of ["local:0", "unknown", null])
    assert.equal(sendRename({ ...change, account }), false);
  for (const name of ["ada", "bad name", "~2", ordinary.names[0]])
    assert.equal(sendRename({ ...change, name }), false);
  assert.ok(sendRename(change));
  assert.equal(queuedOwner.arrivalName(change.account), undefined);
  assert.ok(queuedOwner.join("later:3", "Zoe"));
  const updated = JSON.parse(fs.readFileSync(townFile));
  assert.equal(updated.version, 5);
  assert.deepEqual(updated.deliveries, saved.deliveries);
  for (const revision of [-1, 0, 1.5, null, "2"]) {
    const invalid = structuredClone(updated);
    invalid.arrivals.seats[0][3] = revision;
    const bytes = JSON.stringify(invalid);
    fs.writeFileSync(townFile, bytes);
    assert.throws(resumeTown, /Invalid arrival/);
    assert.equal(fs.readFileSync(townFile, "utf8"), bytes);
  }
  fs.writeFileSync(townFile, JSON.stringify(updated));
  const pending = resumeTown();
  for (let i = 0; i < 5000 && !pending.arrivals().length; i++) pending.step();
  assert.deepEqual(pending.arrivals(), ["Zoe", "Ada", "~4"]);
  assert.equal(resumeTown().snapshot(), pending.snapshot());
  assert.equal(pending.arrivalName("later:1"), "Iris");
  assert.equal(pending.arrivalName("later:3"), "Zoe");
  const speak = orderInput(ordinary, pending);
  for (const revision of [1, 2]) assert.equal(speak({ ...change, name: "Moss", revision }), false);
  const call = { ...order, account: change.account, text: "!hunt first" };
  assert.ok(speak(call));
  const sameTick = pending.snapshot();
  assert.ok(speak({ ...change, name: "IRIS", revision: 3 }));
  const restored = resumeTown();
  assert.equal(restored.snapshot(), sameTick);
  assert.equal(restored.arrivalName(change.account), "IRIS");
  assert.equal(orderInput(ordinary, restored)(call), false);
  assert.ok(orderInput(ordinary, restored)({ ...call, account: "later:3" }));

  // An original key can remain in the world after its display name is free.
  const recycled = path.join(folder, "recycled");
  const reopen = () => {
    const roster = readCrew(config);
    return openClock(roster.names, recycled, undefined, false, roster);
  };
  const settlers = citizens.slice(0, 5);
  write(settlers);
  const originalOwner = reopen();
  const firstOrder = { ...order, account: "local:0", text: "!hunt second" };
  assert.ok(orderInput(readCrew(config), originalOwner)(firstOrder));
  const oldKey = settlers[0].name;
  const loot = require("./loot.ts");
  const stored = JSON.parse(fs.readFileSync(recycled));
  const baseline = unpackWorld(JSON.stringify(stored.world), stored.keys);
  const founder = baseline.crew.find((member) => member.name === oldKey);
  loot.drop(baseline, founder);
  loot.bank(founder);
  stored.world = JSON.parse(packWorld(baseline));
  fs.writeFileSync(recycled, JSON.stringify(stored));
  settlers[0] = { ...settlers[0], name: "Rowan" };
  write(settlers);
  const queue = reopen();
  assert.equal(queue.join("newcomer", "ROWAN"), false);
  assert.ok(queue.join("newcomer", oldKey));
  assert.equal(queue.join("second", oldKey.toLowerCase()), false);
  assert.equal(queue.chat(oldKey, "!trail"), false);
  assert.equal(queue.chat("Rowan", "!give 1 " + oldKey), false);
  const newcomer = { ...firstOrder, account: "newcomer", text: "!hunt first" };
  assert.equal(orderInput(readCrew(config), queue)(newcomer), false);
  const boarded = reopen();
  for (let i = 0; i < 6000 && !boarded.arrivals().length; i++) boarded.step();
  const [newKey] = boarded.arrivals();
  assert.ok(newKey && newKey !== oldKey);
  const labels = new Map(boarded.labels);
  assert.equal(labels.get(oldKey), "Rowan");
  assert.equal(labels.get(newKey), oldKey);
  const orders = orderInput(readCrew(config), boarded);
  assert.equal(orders(firstOrder), false);
  assert.ok(orders(newcomer));
  const again = reopen();
  assert.equal(orderInput(readCrew(config), again)(newcomer), false);
  const players = JSON.parse(again.snapshot()).town.crew;
  assert.equal(players.find((m) => m.name === oldKey).huntPlan, "second");
  assert.equal(players.find((m) => m.name === newKey).huntPlan, "first");
  assert.equal(again.chat(newKey, "!trail"), false);
  assert.equal(again.snapshot(), boarded.snapshot());
  for (let i = 0; i < 5000 && JSON.parse(again.snapshot()).town.phase !== "travel"; i++)
    again.step();
  assert.equal(again.chat(oldKey, "!wear 1"), false);
  assert.equal(again.chat("Rowan", "!give 1 " + newKey), false);
  assert.ok(again.chat("Rowan", "!give 1 " + oldKey));
  const gift = reopen();
  assert.equal(gift.chat("Rowan", "!accept 1"), false);
  assert.ok(gift.chat(oldKey, "!accept 1"));
  const recipient = reopen();
  assert.ok(recipient.chat(oldKey, "!wear 1"));
  assert.ok(recipient.rename("newcomer", "Fern_2", 1));
  const equipped = reopen();
  const kitFile = path.join(folder, "offline-kit");
  fs.copyFileSync(recycled, kitFile);
  const kitCrew = readCrew(config);
  const openKit = () => openClock(kitCrew.names, kitFile, undefined, false, kitCrew);
  const kit = openKit();
  assert.ok(orderInput(kitCrew, kit)({ type: "leave", account: "newcomer", revision: 3 }));
  const away = openKit();
  assert.equal(away.snapshot(), equipped.snapshot());
  for (let n = 0; n < 30; n++) {
    equipped.step();
    away.step();
  }
  assert.equal(equipped.snapshot(), away.snapshot());
  const kitInput = orderInput(kitCrew, away);
  assert.ok(kitInput({ type: "rejoin", account: "newcomer", revision: 4 }));
  assert.equal(kitInput({ ...newcomer, session: 4 }), false);
  assert.ok(kitInput({ ...newcomer, id: "store-after", session: 4, text: "!store 1" }));
  assert.equal(equipped.chat(oldKey, "!store 1"), false);
  assert.ok(equipped.chat("Fern_2", "!store 1"));
  assert.ok(equipped.chat("Fern_2", "!give 1 Rowan"));
  assert.ok(reopen().chat("Rowan", "!accept 1"));
  const permissions = orderInput(readCrew(config), {
    ...gift,
    lens: () => true,
    flywheel: () => true,
  });
  for (const message of ["!lens", "!flywheel"]) {
    assert.equal(permissions({ senderId: "newcomer", message }), false);
    assert.equal(permissions({ senderId: "local:0", message }), true);
  }

  // Take the same two accounts into the next Basin expedition.
  const voyageFile = path.join(folder, "recycled-voyage");
  const voyageSave = JSON.parse(fs.readFileSync(recycled));
  voyageSave.world.town.voyage = true;
  fs.writeFileSync(voyageFile, JSON.stringify(voyageSave));
  const roster = readCrew(config);
  const trip = openVoyage(roster.names, voyageFile, undefined, roster);
  for (let i = 0; i < 24000 && !JSON.parse(trip.snapshot()).town.expedition; i += 50)
    for (let j = 0; j < 50; j++) trip.step();
  assert.ok(orderInput(roster, trip)({ senderId: "newcomer", message: "!recall" }));
  const field = unpackWorld(trip.snapshot(), stored.keys, trip.arrivals(), true).expedition;
  assert.ok(field.crew.find((m) => m.name === newKey).recall);
  assert.ok(!field.crew.find((m) => m.name === oldKey).recall);

  // A disconnect changes input permissions without changing the voyage.
  const disconnected = path.join(folder, "disconnected");
  const loadTrip = () => openVoyage(roster.names, disconnected, undefined, roster);
  trip.checkpoint();
  fs.copyFileSync(voyageFile, disconnected);
  const liveTrip = loadTrip();
  const leave = { type: "leave", account: "newcomer", revision: 1 };
  const back = { type: "rejoin", account: "newcomer", revision: 2 };
  const fieldOrder = { ...newcomer, id: "new-trip", text: "!gather Opal" };
  assert.ok(orderInput(roster, liveTrip)(leave));
  const offline = loadTrip();
  const sendOffline = orderInput(roster, offline);
  assert.equal(sendOffline(fieldOrder), false);
  assert.equal(sendOffline({ senderId: leave.account, message: "!recall" }), false);
  for (let i = 0; i < 125; i++) {
    offline.step();
    trip.step();
  }
  assert.equal(offline.snapshot(), trip.snapshot());
  assert.ok(sendOffline(back));
  assert.equal(sendOffline(leave), false);
  assert.equal(sendOffline(back), false);
  const returned = loadTrip();
  const dispatchReturn = orderInput(roster, returned);
  for (const session of [undefined, 1, 3, "2", null])
    assert.equal(dispatchReturn({ ...fieldOrder, session }), false);
  assert.ok(dispatchReturn({ ...fieldOrder, session: 2 }));
  assert.equal(orderInput(roster, loadTrip())({ ...fieldOrder, session: 2 }), false);

  // Offline seats can board and change labels without becoming controllable.
  const sessionsFile = path.join(folder, "sessions");
  const resumeSession = () => openClock(roster.names, sessionsFile, undefined, false, roster);
  const firstSession = resumeSession();
  const enter = orderInput(roster, firstSession);
  for (const account of ["absent", null, "", {}]) assert.equal(enter({ ...leave, account }), false);
  for (const revision of [0, -1, 1.5, "1", Number.MAX_SAFE_INTEGER + 1])
    assert.equal(enter({ ...leave, account: "local:0", revision }), false);
  assert.ok(enter({ ...leave, account: "local:0" }));
  const privateSave = JSON.parse(fs.readFileSync(sessionsFile));
  assert.equal(privateSave.version, 6);
  assert.ok(!privateSave.arrivals && !privateSave.deliveries);
  const [[sessionKey]] = privateSave.connections;
  for (const connections of [
    undefined,
    null,
    [],
    [
      [sessionKey, 1, false],
      [sessionKey, 2, true],
    ],
    [["unknown", 1, true]],
    [[sessionKey, 0, false]],
    [[sessionKey, 1, "false"]],
    [[sessionKey, 1, true, 0]],
  ]) {
    const text = JSON.stringify({ ...privateSave, connections });
    fs.writeFileSync(sessionsFile, text);
    assert.throws(resumeSession, /connection|Unsupported owner save version/);
    assert.equal(fs.readFileSync(sessionsFile, "utf8"), text);
  }
  fs.writeFileSync(sessionsFile, JSON.stringify(privateSave));
  // A failed checkpoint must not reopen the account in memory.
  const interruptedSession = resumeSession();
  fs.writeFileSync(sessionsFile + ".writing", "occupied");
  assert.throws(() => interruptedSession.connection("local:0", 2, true), /EEXIST/);
  assert.equal(interruptedSession.allows("local:0", 2), false);
  assert.throws(() => interruptedSession.connection("local:0", 1, false), /EEXIST/);
  assert.deepEqual(JSON.parse(fs.readFileSync(sessionsFile)), privateSave);
  fs.unlinkSync(sessionsFile + ".writing");
  const pendingOwner = resumeSession();
  const input = orderInput(roster, { ...pendingOwner, flywheel: () => true, lens: () => true });
  for (const message of ["!flywheel", "!lens"])
    assert.equal(input({ senderId: "local:0", message }), false);
  const cityOrder = { ...firstOrder, text: "!lens", session: 2 };
  assert.equal(input(cityOrder), false);
  assert.ok(input({ ...back, account: "local:0" }));
  assert.equal(input({ ...cityOrder, session: 1 }), false);
  assert.ok(input(cityOrder));
  const other = { ...back, account: "local:1" };
  const otherOrder = { ...firstOrder, account: other.account, session: 2 };
  assert.equal(input(otherOrder), false);
  assert.ok(input(other));
  assert.ok(input({ ...other, revision: 3 }));
  assert.equal(input(otherOrder), false);
  assert.ok(input({ ...otherOrder, session: 3 }));
  assert.equal(input({ senderId: "local:0", message: "!lens" }), false);
  assert.ok(input({ senderId: "local:0", message: "!lens", session: 2 }));
  assert.ok(input({ type: "join", account: "newcomer", name: "Eva" }));
  assert.ok(input(leave));
  const boardOffline = resumeSession();
  assert.ok(boardOffline.rename("newcomer", "Iris", 1));
  for (let i = 0; i < 6000 && !boardOffline.arrivals().length; i++) boardOffline.step();
  assert.equal(boardOffline.arrivalName("newcomer"), "Iris");
  const boardInput = orderInput(roster, resumeSession());
  assert.equal(boardInput(newcomer), false);
  assert.ok(boardInput(back));
  assert.equal(boardInput({ ...newcomer, id: "forbidden-lens", text: "!lens", session: 2 }), false);
  assert.ok(boardInput({ ...newcomer, session: 2 }));
  assert.equal(orderInput(roster, resumeSession())({ ...newcomer, session: 2 }), false);

  // K hashes to slot zero, also the preferred face of LuckyLuka_.
  write([{ ...citizens[0], name: "K" }]);
  const single = readCrew(config);
  const reload = () =>
    openClock(single.names, path.join(folder, "founder"), undefined, false, single);
  const settled = reload();
  const faces = () => Object.values(JSON.parse(settled.snapshot()).tables.look).map((r) => r.face);
  assert.deepEqual(faces(), [0]);
  assert.ok(settled.join("late:founder", "LuckyLuka_"));
  for (let i = 0; i < 5000 && !settled.arrivals().length; i++) settled.step();
  assert.equal(faces()[0], 0);
  assert.equal(new Set(faces()).size, 2);
  assert.equal(reload().snapshot(), settled.snapshot());
} finally {
  fs.rmSync(folder, { recursive: true, force: true });
}
