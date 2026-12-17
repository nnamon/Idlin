const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { twitchReader } = require("./twitch.cjs");
const { readCrew } = require("./crew.cjs");
const { openClock } = require("./clock.cjs");
const { orderInput } = require("./input.cjs");

const identity = {
  user_id: "12",
  client_id: "example",
  scopes: ["user:read:chat"],
  expires_in: 7200,
};
const subscription = {
  id: "test-sub",
  status: "enabled",
  type: "channel.chat.message",
  version: "1",
  condition: { user_id: "12", broadcaster_user_id: "12" },
};
const token = "test-only";
const event = {
  broadcaster_user_id: "12",
  chatter_user_id: "34",
  chatter_user_login: "iris",
  chatter_user_name: "Iris",
  message_id: "example",
  message: { text: "!hunt second" },
};
const flush = () => new Promise((resolve) => setImmediate(resolve));
function harness(dispatch, auth = identity, subscribeStatus = 202) {
  const calls = [],
    sockets = [],
    logs = [],
    timers = new Set(),
    errors = [];
  let time = 0;
  const stop = twitchReader({
    streamer: "twitch:12",
    token,
    dispatch,
    log: (line) => logs.push(line),
    fail: (error) => errors.push(error),
    now: () => time,
    schedule(fn, ms) {
      const timer = { fn, ms };
      timers.add(timer);
      return timer;
    },
    cancel(timer) {
      timers.delete(timer);
    },
    async request(url, options) {
      calls.push({ url, ...options });
      if (url === "https://id.twitch.tv/oauth2/validate")
        return { ok: true, status: 200, json: async () => auth };
      return { status: subscribeStatus, json: async () => ({ data: [subscription] }) };
    },
    socket(url) {
      const ws = {
        url,
        close() {
          this.closed = true;
          this.onclose();
        },
        packet(message_type, payload) {
          this.onmessage({ data: JSON.stringify({ metadata: { message_type }, payload }) });
        },
        welcome() {
          this.packet("session_welcome", {
            session: { id: "session", keepalive_timeout_seconds: 10 },
          });
        },
        notify(changes = {}, sub = subscription) {
          this.packet("notification", { subscription: sub, event: { ...event, ...changes } });
        },
      };
      sockets.push(ws);
      return ws;
    },
  });
  return {
    calls,
    sockets,
    logs,
    errors,
    timers,
    stop,
    advance(ms) {
      time += ms;
    },
    fire(ms) {
      const timer = [...timers].find((t) => Math.abs(t.ms - ms) < 1);
      assert.ok(timer, "Missing timer " + ms);
      timers.delete(timer);
      time += ms;
      timer.fn();
    },
  };
}

// Preload an isolated transport in the actual owner process.
function checkCli(folder, crewFile, crew) {
  const save = path.join(folder, "cli.json");
  const preload = path.join(folder, "transport.cjs");
  const order = {
    ...event,
    chatter_user_id: "12",
    chatter_user_login: "orla",
    chatter_user_name: "Orla",
    message: { text: "!hunt first" },
  };
  fs.writeFileSync(
    preload,
    `
    global.fetch = async (url) => url.endsWith("/validate")
      ? { ok: true, status: 200, json: async () => (${JSON.stringify(identity)}) }
      : { status: 202, json: async () => ({ data: [${JSON.stringify(subscription)}] }) };
    global.WebSocket = class {
      constructor() {
        setImmediate(() => {
          this.sendEvent("session_welcome", {session: {id: "test", keepalive_timeout_seconds: 10}});
          this.sendEvent("notification", {subscription: ${JSON.stringify(subscription)}, event: ${JSON.stringify(order)}});
          setTimeout(() => process.kill(process.pid, "SIGINT"), 150);
        });
      }
      sendEvent(message_type, payload) {
        this.onmessage({ data: JSON.stringify({metadata: {message_type}, payload}) });
      }
      close() {}
    };
  `,
  );
  const ownerFile = path.resolve(process.argv[2] ?? __dirname, "owner.cjs");
  const child = spawnSync(
    process.execPath,
    ["--require", preload, ownerFile, save, "--crew", crewFile, "--twitch"],
    {
      env: { IDLIN_TWITCH_TOKEN: token },
      input: '{"senderId":"twitch:12","message":"!hunt second"}\n',
      encoding: "utf8",
      timeout: 5000,
    },
  );
  assert.equal(child.status, 0, child.stderr);
  assert.equal(child.stderr.trim(), "Twitch chat connected.");
  const snapshot = openClock(crew.names, save, undefined, false, crew).snapshot();
  assert.ok(JSON.parse(snapshot).town.crew.some((row) => row?.huntPlan === "first"));
}

async function check(folder) {
  assert.throws(() => twitchReader({ streamer: "local:12", token }), /Twitch requires/);
  assert.throws(() => twitchReader({ streamer: "twitch:12", token: "" }), /Twitch requires/);
  for (const auth of [
    { ...identity, user_id: "34" },
    { ...identity, expires_in: 0 },
    { ...identity, scopes: [] },
    { ...identity, scopes: ["user:read:chat", "user:write:chat"] },
  ]) {
    const reader = harness(assert.fail, auth);
    await flush();
    assert.equal(reader.sockets.length, 0);
    assert.equal(reader.timers.size, 0);
    assert.doesNotMatch(reader.logs.join(" "), /test-only/);
  }
  const earlyEvents = [];
  const overlap = harness((e) => earlyEvents.push(e));
  await flush();
  overlap.sockets[0].welcome();
  overlap.sockets[0].notify({}, { ...subscription, id: "foreign" });
  overlap.sockets[0].notify();
  assert.equal(earlyEvents.length, 0);
  await flush();
  assert.deepEqual(earlyEvents, [{ type: "join", account: "twitch:34", name: "Iris" }]);
  overlap.stop();
  const rejected = harness(assert.fail, identity, 403);
  await flush();
  rejected.sockets[0].welcome();
  await flush();
  assert.ok(rejected.sockets[0].closed);
  assert.equal(rejected.timers.size, 0);
  const crewFile = path.join(folder, "crew.json"),
    save = path.join(folder, "save.json");
  fs.writeFileSync(
    crewFile,
    JSON.stringify({ streamer: "twitch:12", citizens: [{ id: "twitch:12", name: "Orla" }] }),
  );
  const crew = readCrew(crewFile);
  checkCli(folder, crewFile, crew);
  const open = () => openClock(crew.names, save, undefined, false, crew);
  let owner = open();
  let city = 0;
  const route = () =>
    orderInput(crew, {
      ...owner,
      lens: () => {
        city++;
        return true;
      },
    });
  let dispatch = route();
  const reader = harness((e) => dispatch(e));
  await flush();
  const [original] = reader.sockets;
  assert.equal(original.url, "wss://eventsub.wss.twitch.tv/ws");
  assert.equal(reader.calls[0].headers.Authorization, "OAuth " + token);
  original.welcome();
  await flush();
  const post = reader.calls[1];
  assert.equal(post.url, "https://api.twitch.tv/helix/eventsub/subscriptions");
  assert.equal(post.method, "POST");
  assert.equal(post.headers.Authorization, "Bearer " + token);
  assert.equal(post.headers["Client-Id"], identity.client_id);
  assert.deepEqual(JSON.parse(post.body), {
    type: subscription.type,
    version: "1",
    condition: subscription.condition,
    transport: { method: "websocket", session_id: "session" },
  });
  assert.ok(reader.calls.every((call) => call.redirect === "error"));
  original.onmessage({ data: "malformed" });
  original.notify({ broadcaster_user_id: "99" });
  original.notify({ source_broadcaster_user_id: "99" });
  original.notify({ chatter_user_login: "nightbot" });
  original.notify({ chatter_user_id: "twitch:12" });
  original.notify({}, { ...subscription, id: "wrong" });
  original.notify({}, { ...subscription, condition: { ...subscription.condition, user_id: "34" } });
  assert.ok(!fs.existsSync(save));
  original.notify({ source_broadcaster_user_id: "12" });
  assert.equal(JSON.parse(fs.readFileSync(save)).arrivals.aboard, 0);
  for (let i = 0; i < 6000 && !owner.arrivals().length; i++) owner.step();
  assert.deepEqual(owner.arrivals(), ["Iris"]);
  const before = owner.snapshot();
  original.notify();
  assert.equal(owner.snapshot(), before);
  original.notify({ message_id: "second" });
  assert.notEqual(owner.snapshot(), before);
  const cityOrder = {
    message_id: "city",
    message: { text: "!lens" },
    chatter_user_login: "orla",
    chatter_user_name: "Orla",
  };
  original.notify(cityOrder);
  assert.equal(city, 0);
  original.notify({ ...cityOrder, chatter_user_id: "12", message_id: "city-1" });
  assert.equal(city, 1);
  for (let i = 2; i <= 7; i++)
    original.notify({ ...cityOrder, chatter_user_id: "12", message_id: "city-" + i });
  assert.equal(city, 5);
  reader.advance(1000);
  original.notify({ ...cityOrder, chatter_user_id: "12", message_id: "more" });
  assert.equal(city, 6);
  original.packet("session_keepalive", {});
  original.packet("session_reconnect", {
    session: { reconnect_url: "wss://cell-a.eventsub.wss.twitch.tv/ws?resume=1" },
  });
  const next = reader.sockets[1];
  assert.ok(!original.closed);
  assert.deepEqual([...reader.timers].map((t) => t.ms).sort(), [10000, 3590000]);
  original.notify({ ...cityOrder, chatter_user_id: "12", message_id: "handover" });
  assert.equal(
    [...reader.timers].some((t) => t.ms === 11000),
    false,
  );
  next.welcome();
  assert.ok(original.closed);
  assert.equal(reader.calls.length, 2);
  next.notify({ ...cityOrder, chatter_user_id: "12", message_id: "handover" });
  original.notify({ ...cityOrder, chatter_user_id: "12", message_id: "closed" });
  assert.equal(city, 7);
  reader.fire(11000);
  assert.ok(next.closed);
  reader.fire(1000);
  await flush();
  const cold = reader.sockets[2];
  cold.welcome();
  await flush();
  assert.equal(reader.calls.length, 4);
  owner = open();
  dispatch = route();
  cold.notify({ ...cityOrder, chatter_user_id: "12", message_id: "handover" });
  assert.equal(city, 7);
  reader.fire(3590000);
  reader.advance(10001);
  cold.notify({ ...cityOrder, chatter_user_id: "12", message_id: "expired" });
  assert.equal(city, 7);
  await flush();
  assert.equal(reader.calls.length, 5);
  cold.packet("session_reconnect", { session: { reconnect_url: "wss://example.invalid/ws" } });
  assert.equal(reader.sockets.length, 3);
  reader.stop();
  assert.equal(reader.timers.size, 0);
  assert.deepEqual(reader.errors, []);
  assert.doesNotMatch(
    fs.readFileSync(save, "utf8") + owner.snapshot() + reader.logs.join(" "),
    /test-only|twitch:|!hunt second|!lens|handover/,
  );
  const during = [];
  const renewal = harness((e) => during.push(e));
  await flush();
  renewal.sockets[0].welcome();
  await flush();
  renewal.fire(3590000);
  renewal.advance(1000);
  renewal.sockets[0].notify();
  assert.equal(during.length, 1);
  renewal.stop();
  for (const url of [
    "ws://eventsub.wss.twitch.tv/ws",
    "wss://eventsub.wss.twitch.tv.example.invalid/ws",
    "wss://unrelated-eventsub.wss.twitch.tv/ws",
    "wss://eventsub.wss.twitch.tv:444/ws",
    "wss://user@eventsub.wss.twitch.tv/ws",
  ]) {
    const invalid = harness(assert.fail);
    await flush();
    const [ws] = invalid.sockets;
    ws.welcome();
    await flush();
    ws.packet("session_reconnect", { session: { reconnect_url: url } });
    assert.ok(ws.closed);
    assert.equal(invalid.sockets.length, 1);
    invalid.stop();
  }
  const revoked = harness(assert.fail);
  await flush();
  revoked.sockets[0].welcome();
  await flush();
  revoked.sockets[0].packet("revocation", {});
  assert.equal(revoked.timers.size, 0);
  const early = harness(assert.fail);
  early.stop();
  await flush();
  assert.equal(early.sockets.length, 0);
  console.log(
    "Twitch reader validated, admitted a citizen, bounded chat and resumed without replay",
  );
}
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "idlin-chat-"));
check(folder).finally(() => fs.rmSync(folder, { force: true, recursive: true }));
