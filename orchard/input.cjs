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
    deliver(key, id, apply) {
      if (!key) return false;
      const digest = createHash("sha256")
        .update(JSON.stringify([identity.binding, key, id]))
        .digest("hex");
      const prior = history.get(key);
      if (prior?.includes(digest)) return false;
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

// A trusted local adapter authenticates the account before writing a ChatEvent.
// Account IDs and delivery history stay outside the world and broadcast frames.
function orderInput(crew, owner) {
  const recent = new Map();
  return (event) => {
    if (!event || typeof event !== "object" || Array.isArray(event)) return false;
    if (event.type === "join") return !!crew.binding && owner.join(event.account, event.name);
    if (event.type === "rename")
      return !!crew.binding && owner.rename(event.account, event.name, event.revision);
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
    const apply = () => {
      if (message === "!flywheel") return sender === crew.streamer && owner.flywheel();
      if (message === "!lens") return sender === crew.streamer && owner.lens();
      return owner.chat(sender, message);
    };
    return deliveryId === undefined ? apply() : owner.deliver(sender, deliveryId, apply);
  };
}
module.exports = { orderInput, deliveryHistory };
