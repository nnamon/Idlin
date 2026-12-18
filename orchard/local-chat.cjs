const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { orderInput } = require("./input.cjs");

function localChat(crew, owner, roster, fail) {
  const token = randomUUID(),
    room = [],
    seats = new Map(),
    inbox = new Map(),
    recent = new Set();
  function add(id, revision = 0) {
    const handle = randomUUID();
    seats.set(handle, { id, revision });
    inbox.set(id, []);
    return handle;
  }
  for (const c of roster.citizens) add(c.id, c.revision);
  const nextId = () => "local:" + seats.size;
  while (owner.arrivalName(nextId()) || owner.pendingName(nextId())) add(nextId());
  let sequence = 0;
  function append(log, item) {
    log.push({ ...item, sequence: ++sequence });
    if (log.length > 64) log.shift();
  }
  const dispatch = orderInput(crew, owner, {
    publicMessage: (event) =>
      append(room, { ...event, color: event.name && owner.cloth(event.name) }),
    privateReply: (id, result) => append(inbox.get(id), result),
  });
  function info(handle) {
    const { id } = seats.get(handle);
    const name = crew.resolve({ senderId: id }) ?? owner.arrivalName(id);
    const status = owner.connectionStatus(id);
    return {
      handle,
      name: name ?? owner.pendingName(id),
      streamer: id === crew.streamerId,
      pending: !name,
      standby: owner.standby(id),
      online: status?.online ?? true,
      session: status?.revision,
    };
  }
  function act(request) {
    const { action, handle, text, nonce, session } = request;
    const seat = seats.get(handle);
    if (!seat && !(action === "state" && !handle)) return;
    if (action === "state") return { selected: handle || seats.keys().next().value };
    if (typeof nonce !== "string" || !/^[a-f0-9]{32}$/.test(nonce) || recent.has(nonce)) return;
    recent.add(nonce);
    if (recent.size > 1024) recent.delete(recent.values().next().value);
    const account = seat.id;
    const current = info(handle);
    if (current.session !== session) return;
    let ok;
    if (action === "join") {
      const id = nextId();
      if (dispatch({ type: "join", account: id, name: text }))
        return { selected: add(id), ok: true };
    } else if (action === "leave" || action === "rejoin") {
      ok =
        current.online === (action === "leave") &&
        dispatch({ type: action, account, revision: (session ?? 0) + 1 });
    } else if (action === "rename" && current.online) {
      const revision = (owner.renameRevision(account) ?? seat.revision) + 1;
      ok = dispatch({ type: "rename", account, name: text, revision });
      if (ok) seat.revision = revision;
    } else if (action === "message" && current.online) {
      ok = dispatch({ type: "message", account, id: nonce, session, text });
      if (typeof text === "string" && text.startsWith("!") && text.length <= 48)
        append(inbox.get(account), { command: text });
    } else return;
    return { selected: handle, ok: !!ok };
  }
  const read = (name) => fs.readFileSync(path.join(__dirname, name));
  const files = new Map([
    ["/chat", [read("chat.html"), "text/html"]],
    ["/chat.js", [read("chat.js"), "text/javascript"]],
    ["/chat.css", [read("chat.css"), "text/css"]],
  ]);
  function serve(req, res, finish) {
    res.setHeader("Referrer-Policy", "no-referrer");
    const file = files.get(req.url);
    if (req.method === "GET" && file) return finish(200, file[0], file[1] + "; charset=utf-8");
    if (req.url !== "/chat/api") return finish(404);
    if (
      req.method !== "POST" ||
      !req.headers.origin ||
      req.headers["x-chat"] !== token ||
      req.headers["content-type"] !== "application/json"
    )
      return finish(403);
    if (
      !/^\d+$/.test(req.headers["content-length"]) ||
      Number(req.headers["content-length"]) > 2048
    )
      return finish(413);
    let body = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("error", () => res.destroy());
    req.on("end", () => {
      let request;
      try {
        request = JSON.parse(body);
      } catch {
        return finish(400);
      }
      if (!request || typeof request !== "object") return finish(400);
      let result;
      try {
        result = act(request);
      } catch (error) {
        finish(500);
        fail(error);
        return;
      }
      if (!result) return finish(409);
      // Let the two transport callbacks deliver before reading the selected inbox.
      queueMicrotask(() => {
        const id = seats.get(result.selected).id;
        finish(
          200,
          JSON.stringify({
            ...result,
            capacity: crew.capacity,
            accounts: [...seats.keys()].map(info),
            feed: [...room, ...inbox.get(id)]
              .sort((a, b) => a.sequence - b.sequence)
              .map(({ sequence, ...item }) => item),
          }),
          "application/json",
        );
      });
    });
  }
  return { serve, token };
}
module.exports = { localChat };
