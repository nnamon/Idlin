const { createHash } = require("node:crypto");
const limit = 128;

// Keep receipts in the private owner envelope. A name change must not reset
// the window, so the key here is the original citizen key, never the label.
function deliveryHistory(identity, saved) {
  const history = new Map();
  if (saved !== undefined) {
    const known = new Set([...identity.keys, ...identity.admissions.active()]);
    if (!Array.isArray(saved) || !saved.length || saved.length > known.size)
      throw Error("Invalid delivery history");
    for (const entry of saved) {
      if (!Array.isArray(entry) || entry.length !== 2) throw Error("Invalid delivery history");
      const [key, ids] = entry;
      if (
        !known.has(key) ||
        history.has(key) ||
        !Array.isArray(ids) ||
        !ids.length ||
        ids.length > limit ||
        ids.some((id) => typeof id !== "string" || !/^[a-f0-9]{64}$/.test(id)) ||
        new Set(ids).size !== ids.length
      )
        throw Error("Invalid delivery history");
      history.set(key, ids);
    }
  }
  return {
    record: () => (history.size ? [...history] : undefined),
    deliver(key, id, apply, inspection) {
      if (!key) return false;
      const digest = createHash("sha256")
        .update(JSON.stringify([identity.binding, key, id]))
        .digest("hex");
      const prior = history.get(key);
      if (prior?.includes(digest)) return false;
      if (inspection) return apply();
      // Successful commands checkpoint synchronously inside apply().
      history.set(key, [...(prior ?? []), digest].slice(-limit));
      let accepted = false;
      try {
        accepted = apply();
        return accepted;
      } finally {
        if (!accepted) {
          if (prior) history.set(key, prior);
          else history.delete(key);
        }
      }
    },
  };
}

// Connection revisions and delivery IDs are independent. Keep the last revision
// after rejoining so a delayed disconnect cannot close a newer connection.
function connections(identity, saved) {
  const state = new Map();
  function update(key, revision, online) {
    if (
      !key ||
      !Number.isSafeInteger(revision) ||
      revision <= (state.get(key)?.revision ?? 0) ||
      typeof online !== "boolean"
    )
      return false;
    state.set(key, { revision, online });
    return true;
  }
  if (saved !== undefined) {
    const known = new Set([...identity.keys, ...identity.admissions.keys()]);
    if (!Array.isArray(saved) || !saved.length || saved.length > known.size)
      throw Error("Invalid connections");
    for (const row of saved) {
      if (
        !Array.isArray(row) ||
        row.length !== 3 ||
        !known.has(row[0]) ||
        state.has(row[0]) ||
        !update(...row)
      )
        throw Error("Invalid connection");
    }
  }
  return {
    record: () =>
      state.size
        ? [...state].map(([key, { revision, online }]) => [key, revision, online])
        : undefined,
    change(id, revision, online, save) {
      const key = identity.accountKey(id);
      const prior = state.get(key);
      if (!update(key, revision, online)) return false;
      try {
        save();
        return true;
      } catch (error) {
        if (prior) state.set(key, prior);
        else state.delete(key);
        throw error;
      }
    },
    allows(id, session) {
      const key = identity.accountKey(id);
      if (!key) return false;
      const current = state.get(key);
      return current ? current.online && current.revision === session : session === undefined;
    },
  };
}

// A trusted local adapter authenticates the account before writing a ChatEvent.
// Account IDs and delivery history stay outside the world and broadcast frames.
function orderInput(crew, owner, reply) {
  const recent = new Map();
  const programs = reply && require("./runtime.cjs").programs;
  // Keep reply traffic separate from the simulation and delivery receipts.
  // A quiet account still gets its own four replies per second of play.
  const windows = new Map();
  function allowReply(account) {
    const now = owner.currentTick();
    const times = (windows.get(account) ?? []).filter((at) => now - at < 10);
    if (times.length >= 4) return false;
    times.push(now);
    windows.set(account, times);
    return true;
  }
  return (event) => {
    if (!event || typeof event !== "object" || Array.isArray(event)) return false;
    if (event.type === "join") return !!crew.binding && owner.join(event.account, event.name);
    if (event.type === "rename")
      return !!crew.binding && owner.rename(event.account, event.name, event.revision);
    if (event.type === "leave" || event.type === "rejoin")
      return (
        !!crew.binding && owner.connection(event.account, event.revision, event.type === "rejoin")
      );
    const accountId = Object.hasOwn(event, "type") ? event.account : event.senderId;
    if (crew.binding && !owner.allows(accountId, event.session)) return false;
    let sender, message, deliveryId;
    if (Object.hasOwn(event, "type")) {
      const { type, id, account, text } = event;
      if (
        type !== "message" ||
        !crew.binding ||
        typeof id !== "string" ||
        !id.trim() ||
        id.length > 64 ||
        typeof account !== "string" ||
        typeof text !== "string" ||
        !text.startsWith("!") ||
        text.length > 48
      )
        return false;
      sender = crew.resolve({ senderId: account }) ?? owner.arrivalName(account);
      if (!sender) return false;
      // Replayed toggles would undo orders. Keep a bounded window per crew member.
      const ids = recent.get(account) ?? new Set();
      if (ids.has(id)) return false;
      ids.add(id);
      if (ids.size > limit) ids.delete(ids.values().next().value);
      recent.set(account, ids);
      deliveryId = id;
      message = text;
    } else {
      sender = crew.resolve(event) ?? owner.arrivalName(event.senderId);
      message = event.message;
    }
    if (!sender || (!crew.binding && !crew.names.includes(sender))) return false;
    const account = crew.binding ? accountId : sender;
    const inspection = typeof message === "string" && /^!(?:rules|help)(?: |$)/.test(message);
    let response;
    const apply = () => {
      if (inspection) {
        if (!reply || !allowReply(account)) return false;
        if (message.length > 48) return false;
        if (message === "!help" || message.startsWith("!help ")) {
          response = programs.help(message.slice(6));
          return response.accepted;
        }
        const plan = owner.inspect(sender, message.slice(7));
        response = plan || { accepted: false, hint: programs.hint(message, 0) };
        return !!plan;
      }
      if (
        reply &&
        typeof message === "string" &&
        /^!(rule|else|set|move|remove|clear|retreat)(?: |$)/.test(message)
      ) {
        const accepted = owner.chat(sender, message);
        if (allowReply(account)) {
          response = { accepted };
          if (!accepted && message.length <= 48) {
            const plan = owner.inspect(sender, message.split(" ")[1]);
            response.hint = programs.hint(message, plan?.rows.length ?? 0);
          }
        }
        return accepted;
      }
      if (message === "!flywheel") return sender === crew.streamer && owner.flywheel();
      if (message === "!lens") return sender === crew.streamer && owner.lens();
      return owner.chat(sender, message);
    };
    const accepted =
      deliveryId === undefined ? apply() : owner.deliver(sender, deliveryId, apply, inspection);
    if (response) reply(account, response);
    return accepted;
  };
}
module.exports = { orderInput, deliveryHistory, connections };
