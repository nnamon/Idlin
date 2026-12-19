const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { tmpdir } = require("node:os");
const { setImmediate: flush } = require("node:timers/promises");
const { readCrew } = require("./crew.cjs");
const { openVoyage } = require("./clock.cjs");
const { orderInput, openRoom } = require("./input.cjs");

async function check(folder) {
  const file = path.join(folder, "save");
  const config = path.join(folder, "crew.json");
  const citizens = readCrew().names.map((name, i) => ({ id: "local:" + i, name }));
  const [one, two, host] = citizens.map((c) => c.id);
  fs.writeFileSync(config, JSON.stringify({ citizens, streamer: host }));
  const crew = readCrew(config);
  const viewer = openVoyage(crew.names, path.join(folder, "air"), undefined, crew);
  const feed = openRoom(viewer);
  // A read-only adapter has no outbound chat channel.
  const inbound = orderInput(crew, viewer);
  const say = (text, id = text) => inbound({ type: "message", account: one, id, text });
  assert(say("Ready to go"));
  assert(!say("Duplicate", "Ready to go"));
  assert(!say("!status"));
  assert(say("!where"));
  assert(say("!trail"));
  assert(say("!rule hunt stay if ticks>137"));
  assert(!say("!bow something"));
  assert(!say("!lens"));
  assert(say("private !stay if ticks>137"));
  assert(say("localhost:4320/chat#secret"));
  assert.deepEqual(
    feed.read().map((line) => line.text),
    ["Ready to go", "!where", "!trail"],
  );
  assert(say("Fourth"));
  assert(say("Fifth"));
  assert.deepEqual(
    feed.read().map((line) => line.text),
    ["!where", "!trail", "Fourth", "Fifth"],
  );
  assert.equal(feed.read()[0].color, viewer.cloth(citizens[0].name));
  assert(!viewer.frame().includes("Fifth"));
  for (let i = 0; i < 399; i++) viewer.step();
  assert.equal(feed.read()[0].remaining, 80 - 7980 / 100);
  viewer.step();
  assert.deepEqual(feed.read(), []);
  while (viewer.currentTick() < 1950) viewer.step();
  assert.equal(JSON.parse(viewer.snapshot()).town.phase, "boarding");
  assert(say("Running"));
  const repliesAtRamp = [];
  const ramp = orderInput(crew, viewer, { privateReply: (_, reply) => repliesAtRamp.push(reply) });
  const ask = (id) => ramp({ type: "message", account: one, id, text: "!help" });
  for (let i = 0; i < 4; i++) ask("ramp" + i);
  // The ferry docks after six 32 ms steps. The final haul follows at 18 ms.
  const askedAt = viewer.playedMillis();
  for (let i = 0; i < 50; i++) viewer.step();
  assert.equal(viewer.playedMillis() - askedAt, 984);
  ask("early");
  await flush();
  assert.equal(repliesAtRamp.length, 4);
  viewer.step();
  ask("ready");
  await flush();
  assert.equal(repliesAtRamp.length, 5);
  assert.equal(feed.read()[0].remaining, 80 - 1002 / 100);
  feed.close();
  assert(!say("Room closed"));
  const open = () => openVoyage(crew.names, file, undefined, crew);
  // Keep the registered key even if a newer account takes the old display name.
  const limited = readCrew(config, citizens.length + 2);
  const waiting = path.join(folder, "waiting");
  const reload = () => openVoyage(limited.names, waiting, undefined, limited);
  let queue = reload();
  assert(queue.join("a", "Birch"));
  assert(queue.rename("a", "Elm", 1));
  assert(queue.join("b", "Birch"));
  assert(!queue.join("c", "Ash"));
  assert(queue.connection("a", 1, false));
  assert(queue.connection("b", 1, false));
  assert(!queue.join("c", "Elm"));
  assert(queue.join("c", "Ash"));
  assert(queue.standby("b") && !queue.standby("a"));
  queue = reload();
  assert(!queue.connection("b", 1, true));
  assert(queue.connection("b", 2, true));
  assert(queue.standby("a") && !queue.standby("b"));
  assert(queue.connection("a", 2, true));
  assert(queue.standby("a"));
  const full = JSON.parse(fs.readFileSync(waiting));
  assert.equal(full.version, 7);
  assert.deepEqual(full.arrivals.line, [2, 1]);
  for (const line of [null, [], [0, 0], [0, 3], [0, 1, 2], [0, 1], [-1, 2]]) {
    fs.writeFileSync(waiting, JSON.stringify({ ...full, arrivals: { ...full.arrivals, line } }));
    assert.throws(reload, /arrival|standby/);
  }
  fs.writeFileSync(waiting, JSON.stringify(full));
  queue = reload();
  for (let i = 0; i < 6000 && !queue.arrivals().length; i++) queue.step();
  assert.deepEqual(queue.arrivals(), ["Ash", "~16"]);
  assert.equal(queue.arrivalName("b"), "Birch");
  assert.equal(queue.pendingName("a"), "Elm");
  assert.doesNotMatch(queue.frame(), /Elm|standby/);
  const resumed = reload();
  assert.equal(resumed.snapshot(), queue.snapshot());
  assert.deepEqual(resumed.labels, queue.labels);
  assert(resumed.connection("c", 1, false));
  assert(!resumed.join("d", "Pine"));
  assert(resumed.connection("a", 3, true));
  assert(resumed.standby("a"));
  const hints = [];
  const send = orderInput(limited, resumed, { privateReply: (_, reply) => hints.push(reply) });
  assert(!send({ type: "message", account: "a", session: 3, id: "waiting", text: "!trail" }));
  await flush();
  assert.match(hints[0].hint, /Crew full/);
  assert.equal(resumed.arrivalName("c"), "Ash");
  let owner = open();
  const room = [],
    replies = [];
  const transport = {
    publicMessage: (event) => room.push(event),
    privateReply: (account, result) => replies.push([account, result]),
  };
  let dispatch = orderInput(crew, owner, transport);
  const message = (account, id, text, session) =>
    dispatch({ type: "message", account, id, text, session, role: "streamer", display: "Spoof" });
  owner.checkpoint();
  const before = fs.readFileSync(file, "utf8");
  const statusFile = path.join(folder, "status");
  const inspect = () => openVoyage(crew.names, statusFile, undefined, crew);
  const trip = inspect();
  for (const [tick, name, expected] of [
    [749, "pixel_pete", "Hunting · Staggered"],
    [
      2501,
      "brb_snacks",
      "Basin · Facing the furnace drake · Incoming strike · Sword · 0/5 wounds · Amber · 0 banked",
    ],
    [4100, "LuckyLuka_", "Basin · Delivering pears · 0/5 wounds · 3 carried · 9 banked"],
  ]) {
    while (trip.currentTick() < tick) trip.step();
    trip.checkpoint();
    const savedTrip = fs.readFileSync(statusFile, "utf8");
    const account = citizens.find((c) => c.name === name).id;
    for (const current of [trip, inspect()]) {
      const frame = current.frame(),
        snapshot = current.snapshot();
      const send = orderInput(crew, current, transport);
      const ask = (text) => send({ type: "message", account, id: text, text });
      assert(ask("!status"));
      assert(!ask("!status"));
      assert(!ask("!status pixel_pete"));
      await flush();
      assert.deepEqual(replies.splice(0), [
        [account, { accepted: true, hint: expected }],
        [account, { accepted: false, hint: "Send !status to check your own citizen." }],
      ]);
      assert.deepEqual(room, []);
      assert.equal(current.frame(), frame);
      assert.equal(current.snapshot(), snapshot);
      assert.equal(fs.readFileSync(statusFile, "utf8"), savedTrip);
    }
  }
  assert(message(one, "a", "Meet me at the quay"));
  assert(!message(one, "a", "again"));
  for (const text of [
    " !rules hunt",
    "\u200b!help",
    "hello\n!rule hunt stay",
    "x".repeat(281),
    "!" + "x".repeat(48),
  ])
    assert(!message(one, "bad", text));
  assert(!message("stranger", "x", "hello"));
  assert(message(two, "a", "!help hunt"));
  assert(!message(one, "b", "!give 1 Nobody"));
  assert(!message(two, "b", "!rule hunt bad"));
  await flush();
  assert.deepEqual(room.splice(0), [
    { type: "chat", name: citizens[0].name, text: "Meet me at the quay" },
  ]);
  assert.deepEqual(
    replies.map((r) => r[0]),
    [two, one, two],
  );
  assert(replies[0][1].help);
  assert.match(replies[1][1].hint, /refused/);
  assert(replies[2][1].hint);
  assert.equal(fs.readFileSync(file, "utf8"), before);
  assert(message(host, "forge-help", "!help reforge"));
  assert(!message(host, "forge", "!reforge 1 1 fire"));
  await flush();
  assert.deepEqual(
    replies.slice(-2).map(([id]) => id),
    [host, host],
  );
  assert.equal(replies.at(-2)[1].example, "!reforge 1 1 fire");
  assert.match(replies.at(-1)[1].hint, /!help reforge/);
  assert(message(host, "rig-help", "!help hoist"));
  assert(!message(host, "rig", "!hoist 43 keep 1"));
  await flush();
  assert.equal(replies.at(-2)[0], host);
  assert.match(replies.at(-2)[1].help, /!salvage N destroys/);
  assert.equal(replies.at(-2)[1].example, "!hoist 43 keep 1");
  assert.match(replies.at(-1)[1].hint, /!help hoist/);
  const maker = citizens.find((c) => c.name === "pixel_pete").id;
  assert(message(maker, "bind-help", "!help bind"));
  assert(!message(maker, "bind-refused", "!bind 53 keep 1"));
  await flush();
  assert.equal(replies.at(-2)[0], maker);
  assert.equal(replies.at(-2)[1].example, "!bind 53 keep 1");
  assert.match(replies.at(-1)[1].hint, /!help bind/);
  const toolmaker = citizens.find((c) => c.name === "quietkoala").id;
  assert(message(toolmaker, "reel-help", "!help reel"));
  assert(!message(toolmaker, "reel-refused", "!reel 45 keep 1"));
  await flush();
  assert.equal(replies.at(-2)[0], toolmaker);
  assert.match(replies.at(-2)[1].help, /resistance.*14 ticks/);
  assert.match(replies.at(-1)[1].hint, /!help reel/);
  assert(message(toolmaker, "bow-help", "!help fletch"));
  assert(!message(toolmaker, "bow-refused", "!fletch 53 keep 2"));
  await flush();
  assert.equal(replies.at(-2)[0], toolmaker);
  assert.match(replies.at(-2)[1].help, /4 Flax and 6 Salt.*another fighter/);
  assert.equal(replies.at(-2)[1].example, "!fletch 53 keep 2");
  assert.match(replies.at(-1)[1].hint, /!help fletch/);
  assert(message(maker, "starch-help", "!help starch"));
  assert(!message(maker, "starch-refused", "!starch 43 keep 2"));
  await flush();
  assert.equal(replies.at(-2)[0], maker);
  assert.equal(replies.at(-2)[1].example, "!starch 43 keep 2");
  assert.match(replies.at(-1)[1].hint, /!help starch/);
  assert.equal(room.length, 0);
  assert.equal(fs.readFileSync(file, "utf8"), before);
  const edit = "!rule hunt stay if ticks>137";
  assert(message(one, "edit", edit));
  assert(message(one, "inspect", "!rules hunt"));
  assert(message(one, "fourth", "!help"));
  assert(!message(one, "limit", "!help"));
  assert(message(two, "inspect", "!rules hunt"));
  await flush();
  assert.match(JSON.stringify(replies.at(-3)), /ticks>137/);
  assert.doesNotMatch(JSON.stringify(replies.at(-1)), /ticks>137/);
  assert.doesNotMatch(owner.frame(), /ticks>137|local:|Meet me/);
  const arrival = "local:guest";
  assert(dispatch({ type: "join", account: arrival, name: "Iris" }));
  assert(message(arrival, "help", "!help"));
  assert(!message(arrival, "waiting-bag", "!bag"));
  await flush();
  assert.match(replies.at(-1)[1].hint, /board/);
  assert(!message(arrival, "wait", "!trail"));
  await flush();
  assert.match(replies.at(-1)[1].hint, /board/);
  assert(dispatch({ type: "rename", account: arrival, name: "Willow", revision: 1 }));
  assert(dispatch({ type: "join", account: "local:new", name: "Iris" }));
  assert(message(arrival, "name", "hello"));
  assert(message("local:new", "name", "hi"));
  assert(dispatch({ type: "leave", account: arrival, revision: 1 }));
  assert(!message(arrival, "away", "hello"));
  assert(dispatch({ type: "rejoin", account: arrival, revision: 2 }));
  owner = open();
  dispatch = orderInput(crew, owner, transport);
  assert(!message(arrival, "stale", "hello", 1));
  assert(!message(arrival, "stale", "!help", 1));
  assert(message(arrival, "back", "back", 2));
  assert(!message(one, "edit", edit));
  assert(!message(one, "edit", "should not publish"));
  await flush();
  assert.deepEqual(
    room.splice(0).map((m) => m.name),
    ["Willow", "Iris", "Willow"],
  );
  while (owner.currentTick() < 4100) owner.step();
  assert(message(host, "temper-help", "!help temper"));
  assert(!message(host, "temper-silver", "!temper 44 1 silver"));
  await flush();
  assert.equal(replies.at(-2)[0], host);
  assert.equal(replies.at(-2)[1].example, "!temper 44 1 silver");
  assert.match(replies.at(-1)[1].hint, /!help temper/);
  const pete = citizens.find((c) => c.name === "pixel_pete").id;
  const saved = fs.readFileSync(file, "utf8");
  const snapshot = owner.snapshot();
  const frame = owner.frame();
  assert(message(two, "skills", "!skills"));
  assert(!message(two, "skills", "!skills"));
  assert(message(two, "skill-detail", "!skills hauling"));
  assert(!message(two, "skill-other", "!skills pixel_pete"));
  assert(message(two, "skill-four", "!skills hunting"));
  assert(!message(two, "skill-limit", "!skills"));
  await flush();
  assert.deepEqual(
    replies.slice(-4).map(([id]) => id),
    [two, two, two, two],
  );
  assert.match(replies.at(-4)[1].help, /Hunting .*Engineering .*Hauling /);
  assert.match(replies.at(-3)[1].help, /Hauling .*Next/);
  assert.match(replies.at(-2)[1].hint, /!skills engineering/);
  assert.match(replies.at(-1)[1].help, /Hunting .*Next/);
  assert(message(pete, "city", "!help city"));
  assert(!message(pete, "city", "!help city"));
  await flush();
  assert.equal(replies.at(-1)[0], pete);
  assert.match(
    replies.at(-1)[1].hint,
    /Streamer orders.*!flywheel.*Tin 0\/6.*!lens ready.*Engineering 35.*Amber/s,
  );
  assert(message(pete, "gear", "!bag"));
  assert(!message(pete, "gear", "!bag"));
  assert(message(pete, "coat", "!item 1"));
  assert(!message(one, "foreign", "!item 1"));
  await flush();
  assert.deepEqual(
    replies.slice(-3).map(([id]) => id),
    [pete, pete, one],
  );
  assert.match(replies.at(-3)[1].help, /Bag 2\/6.*#1 .*#3 /);
  assert.match(replies.at(-2)[1].help, /lightning res/);
  assert.match(replies.at(-1)[1].hint, /No such item/);
  assert(message(pete, "materials", "!stock bind"));
  assert(!message(pete, "materials", "!stock bind"));
  assert(!message(pete, "throttle", "!stock"));
  await flush();
  assert.equal(replies.at(-1)[0], pete);
  assert.match(
    replies.at(-1)[1].hint,
    /Bindweed.*Your glass .*Reeds 0\/4.*banked.*Copper 0\/2.*!rule site copper if stock<2/,
  );
  assert.equal(room.length, 0);
  assert.equal(fs.readFileSync(file, "utf8"), saved);
  assert.equal(owner.snapshot(), snapshot);
  assert.equal(owner.frame(), frame);
  assert(!message(one, "lens", "!lens"));
  assert(message(host, "lens", "!lens"));
  await flush();
  assert.deepEqual(room.splice(0), [
    { type: "game", text: "The streamer toggled the shield lens." },
  ]);
  assert.match(replies.at(-2)[1].hint, /streamer/);
  assert.match(replies.at(-1)[1].hint, /Shield lens queued.*!lens to cancel/);
  assert.match(owner.cityHelp(), /!lens queued/);
  owner = open();
  dispatch = orderInput(crew, owner, { publicMessage: transport.publicMessage });
  assert(!message(host, "lens", "!lens"));
  assert(!message(one, "silent-skills", "!skills"));
  assert(!message(one, "silent-bag", "!bag"));
  assert(!message(one, "unsupported", "!rules hunt"));
  assert(message(two, "quiet", edit));
  // Record the same two orders in a control without a reply transport.
  const controlFile = path.join(folder, "control");
  fs.copyFileSync(file, controlFile);
  const control = openVoyage(crew.names, controlFile, undefined, crew);
  const silent = orderInput(crew, control);
  for (const [account, id] of [
    [one, "fail"],
    [two, "rejected"],
  ])
    assert(silent({ type: "message", account, id, text: "!clear hunt" }));
  let sends = 0;
  dispatch = orderInput(crew, owner, {
    privateReply() {
      throw Error("private sink closed");
    },
    publicMessage() {
      sends++;
      return new Promise(() => {});
    },
  });
  assert(message(one, "fail", "!clear hunt"));
  for (let i = 0; i < 100; i++) assert(message(two, "slow" + i, "hello"));
  await flush();
  assert.equal(sends, 32);
  dispatch = orderInput(crew, owner, {
    privateReply: async () => {
      throw Error("unavailable");
    },
  });
  assert(message(two, "rejected", "!clear hunt"));
  await flush();
  assert.equal(fs.readFileSync(file, "utf8"), fs.readFileSync(controlFile, "utf8"));
  owner = open();
  for (const account of [one, two])
    assert.deepEqual(owner.inspect(crew.resolve({ senderId: account }), "hunt").rows, []);
  dispatch = orderInput(crew, owner, transport);
  let outstanding = 0;
  const stalled = orderInput(crew, owner, () => {
    outstanding++;
    return new Promise(() => {});
  });
  for (let i = 0; i < 40; i++) {
    if (i % 4 === 0) for (let tick = 0; tick < 10; tick++) owner.step();
    assert(stalled({ type: "message", account: one, id: "slow-help" + i, text: "!help" }));
    assert.equal(outstanding, Math.min(i + 1, 32));
  }
  const count = replies.length;
  fs.writeFileSync(file + ".writing", "");
  assert.throws(() => message(one, "blocked", edit), /EEXIST/);
  await flush();
  assert.equal(replies.length, count);
  assert.deepEqual(room, []);
  console.log(
    "Chat routing, private help, session checks, streamer orders and failed delivery passed",
  );
}
const folder = fs.mkdtempSync(path.join(tmpdir(), "chat-"));
check(folder).finally(() => fs.rmSync(folder, { recursive: true, force: true }));
