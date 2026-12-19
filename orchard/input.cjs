const { createHash } = require("node:crypto");
const limit = 128;

// Only a running broadcast keeps this transient history. It has no reference
// to the adapter's private callbacks or delivery receipts.
const rooms = new WeakMap();
function openRoom(owner) {
  let lines = [];
  const recent = () => lines.filter((line) => owner.playedMillis() - line.at < 8000);
  rooms.set(owner, (name, text) => {
    lines = recent().slice(-3);
    lines.push({ name, text, color: owner.cloth(name), at: owner.playedMillis() });
  });
  return {
    read: () =>
      recent().map(({ name, text, color, at }) => ({
        name,
        text,
        color,
        remaining: 80 - (owner.playedMillis() - at) / 100,
      })),
    close: () => rooms.delete(owner),
  };
}

// A new command stays private until its complete public spelling is listed.
const publicOrder =
  /^!(?:where|trail|bow|sword|musket|briar|recall|push|withdraw|lens|flywheel|hunt (?:first|second|third))$/;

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
  if (identity.admissions.waitingKeys().some((key) => !state.has(key)))
    throw Error("Invalid standby connection");
  return {
    offline: (key) => state.get(key)?.online === false,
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
    status: (id) => state.get(identity.accountKey(id)),
    allows(id, session) {
      const key = identity.accountKey(id);
      if (!key) return false;
      const current = state.get(key);
      return current ? current.online && current.revision === session : session === undefined;
    },
  };
}

// Bound outstanding deliveries independently of the simulation. A missing
// or stalled private transport must never redirect a reply to public chat.
function channel(send, immediate = false) {
  if (!send) return;
  let pending = 0;
  return (...args) => {
    if (pending >= 32) return;
    pending++;
    const finish = () => {
      pending--;
    };
    try {
      const result = immediate ? send(...args) : Promise.resolve().then(() => send(...args));
      if (typeof result?.then === "function") Promise.resolve(result).then(finish, finish);
      else finish();
    } catch {
      finish();
    }
  };
}

/**
 * A transport authenticates each account before dispatch. It may provide
 * either output independently. Only privateReply receives account IDs.
 * @typedef {{type:"message",account:string,id:string,text:string,session?:number}
 * | {type:"join",account:string,name:string}
 * | {type:"rename",account:string,name:string,revision:number}
 * | {type:"leave"|"rejoin",account:string,revision:number}} ChatEvent
 * @typedef {{type:"chat",name:string,text:string}|{type:"game",text:string}} PublicMessage
 * @typedef {{publicMessage?:(event:PublicMessage)=>unknown,
 * privateReply?:(account:string,result:object)=>unknown}} ChatOutput
 * @param {ChatOutput|((account:string,result:object)=>unknown)} output
 * @returns {(event:ChatEvent|{sender?:string,senderId?:string,message:string,session?:number})=>boolean}
 */
function orderInput(crew, owner, output = {}) {
  // The terminal callback keeps its synchronous, Tactics-only reply format.
  const terminal = typeof output === "function";
  const reply = channel(terminal ? output : output.privateReply, terminal);
  const publish = channel(output.publicMessage);
  const conversation = new Map();
  const recent = new Map();
  const programs = reply && require("./runtime.cjs").programs;
  // Keep reply traffic separate from the simulation and delivery receipts.
  // A quiet account still gets its own four replies per second of play.
  const windows = new Map();
  function allowReply(account) {
    const now = owner.playedMillis();
    const times = (windows.get(account) ?? []).filter((at) => now - at < 1000);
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
    let sender,
      message,
      deliveryId,
      pending = false;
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
        !text.trim() ||
        text.length > 280 ||
        /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(text)
      )
        return false;
      sender = crew.resolve({ senderId: account }) ?? owner.arrivalName(account);
      if (!sender && !terminal && (reply || publish)) {
        sender = owner.pendingName(account);
        pending = true;
      }
      if (!sender) return false;
      const talking = !text.startsWith("!");
      if (talking && ((!publish && !rooms.has(owner)) || text.trimStart().startsWith("!")))
        return false;
      if (!talking && text.length > 48) return false;
      // Replayed toggles would undo orders. Keep a bounded window per crew member.
      const history = talking ? conversation : recent;
      const ids = history.get(account) ?? new Set();
      if (recent.get(account)?.has(id) || conversation.get(account)?.has(id)) return false;
      ids.add(id);
      if (ids.size > limit) ids.delete(ids.values().next().value);
      history.set(account, ids);
      if (talking) {
        if (!pending && !owner.deliver(sender, id, () => true, true)) return false;
        publish?.({ type: "chat", name: sender, text });
        if (!/!\w|\/chat#/i.test(text)) rooms.get(owner)?.(sender, text);
        return true;
      }
      deliveryId = id;
      message = text;
    } else {
      sender = crew.resolve(event) ?? owner.arrivalName(event.senderId);
      message = event.message;
    }
    if (!sender || (!crew.binding && !crew.names.includes(sender))) return false;
    const account = crew.binding ? accountId : sender;
    const inspection =
      message === "!risk" ||
      message === "!hero" ||
      (typeof message === "string" &&
        /^!(?:rules|help|bag|item|stock|skills|status)(?: |$)/.test(message));
    const waiting = {
      accepted: false,
      hint:
        pending && owner.standby(account)
          ? "Crew full. Only offline players who haven’t boarded can lose a seat. Try !help."
          : "You board at the next landing. Try !help while you wait.",
    };
    const city = message === "!flywheel" || message === "!lens";
    let response;
    const apply = () => {
      if (inspection) {
        if (!reply || !allowReply(account)) return false;
        if (message.length > 48) return false;
        if (message === "!help fletch") {
          response = {
            accepted: true,
            help: "During travel, keep one line on a stored Lv 10+ magic Bow. Spend 3 glass, 4 Flax and 6 Salt. Kestrel adds 6 damage if a Basin foe targets another fighter at release.",
            example: "!fletch 53 keep 2",
          };
          return true;
        }
        if (message === "!help reel") {
          response = {
            accepted: true,
            help: "During travel, turn a stored Lv 10+ magic charm into a tool. Keep one resistance. Spend 3 glass, 4 Tin and 6 Flax. Gather in 14 ticks instead of 26.",
            example: "!reel 45 keep 1",
          };
          return true;
        }
        if (message === "!help starch") {
          response = {
            accepted: true,
            help: "During travel, keep one line of a stored Lv 10+ magic padded coat. Buckram cuts trail stagger by 3 ticks (min 3). Spend 3 glass, 8 city Flour and 2 Wool.",
            example: "!starch 43 keep 2",
          };
          return true;
        }
        if (message === "!help bind") {
          response = {
            accepted: true,
            help: "During travel, keep one line on a stored Lv 10+ magic Briar weapon. Bindweed holds a charge for 18 ticks. Spend 3 glass, 4 city Reeds and 2 Copper.",
            example: "!bind 53 keep 1",
          };
          return true;
        }
        if (message === "!help city") {
          response = { accepted: true, hint: owner.cityHelp() };
          return true;
        }
        if (message === "!help" || message.startsWith("!help ")) {
          response =
            message === "!help hoist"
              ? {
                  accepted: true,
                  help: "Rig a stored Lv 10+ magic padded coat on hunts, boarding or travel. Keep one line. Spend 3 glass, 4 city Hemp and 2 Wool to survive one lethal Basin hit. !salvage N destroys a spare drop for the cloth.",
                  example: "!hoist 43 keep 1",
                }
              : message === "!help reforge"
                ? {
                    accepted: true,
                    help: "Change a stored resistance during travel. Spend 1 personal glass and 2 city materials. Fire uses Copper, cold uses River glass and lightning uses Lead.",
                    example: "!reforge 1 1 fire",
                  }
                : programs.help(message.slice(6));
          return response.accepted;
        }
        if (pending) {
          response = waiting;
          return false;
        }
        if (
          message === "!risk" ||
          message === "!hero" ||
          /^!(?:bag|item|stock|skills|status)(?: |$)/.test(message)
        ) {
          response = owner.inventory(sender, message);
          return !!response?.accepted;
        }
        const plan = owner.inspect(sender, message.slice(7));
        response = plan || { accepted: false, hint: programs.hint(message, 0) };
        return !!plan;
      }
      if (pending) {
        if (reply && allowReply(account)) response = waiting;
        return false;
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
      const streamer = crew.binding ? accountId === crew.streamerId : sender === crew.streamer;
      const accepted = city
        ? streamer && (message === "!lens" ? owner.lens() : owner.flywheel())
        : owner.chat(sender, message);
      if (!terminal && reply && allowReply(account)) {
        response = { accepted };
        if (typeof message === "string" && message.startsWith("!risk "))
          response.hint = owner.inventory?.(sender, "!risk")?.hint;
        else if (typeof message === "string" && message.startsWith("!hero "))
          response.hint = owner.inventory?.(sender, "!hero")?.hint;
        else if (typeof message === "string" && message.startsWith("!ready "))
          response.hint = !accepted
            ? "During a regional hunt pick stored gear from !bag. A stashed item needs a worn piece in the same slot."
            : message === "!ready cancel"
              ? "Gear change cancelled."
              : "Equipping #" +
                message.slice(7) +
                " at departure. !ready cancel to keep your gear.";
        else if (typeof message === "string" && message.startsWith("!stash "))
          response.hint = accepted
            ? "Stashed #" + message.slice(7) + ". One more bag slot for drops."
            : "On hunts, boarding or travel choose a stored hunt item from !bag. Check for offers, queued gear or a full stash.";
        else if (typeof message === "string" && message.startsWith("!salvage "))
          response.hint = accepted
            ? "Salvaged #" + message.slice(9) + " for 4 city Hemp and 2 Wool."
            : "On hunts, boarding or travel choose an unreserved stored or stashed drop from !bag. Salvage destroys it.";
        else if (city && streamer && owner.cityHelp)
          response.hint = owner.cityHelp(message, accepted);
        else if (!accepted && /^!reel(?: |$)/.test(message))
          response.hint =
            "Choose a resistance on a stored magic charm during travel. Try !help reel.";
        else if (!accepted && /^!starch(?: |$)/.test(message))
          response.hint = "Check the coat, line and materials during travel. Try !help starch.";
        else if (!accepted && /^!fletch(?: |$)/.test(message))
          response.hint = "Check the stored Bow, line and stock during travel. Try !help fletch.";
        else if (!accepted && /^!bind(?: |$)/.test(message))
          response.hint =
            "Check the stored Briar weapon, line and materials during travel. Try !help bind.";
        else if (!accepted)
          response.hint =
            city && !streamer
              ? "Only the streamer can give that order."
              : /^!hoist(?: |$)/.test(message)
                ? "Check the unreserved coat, line and stock. Try !help hoist."
                : /^!reforge(?: |$)/.test(message)
                  ? "Check the stored piece, resistance line and stock during travel. Try !help reforge."
                  : /^!temper(?: |$)/.test(message)
                    ? "Check the stored line, tier and stock during travel. Try !help temper."
                    : "Order refused. Check the command and when it can be used.";
      }
      return accepted;
    };
    const accepted =
      deliveryId === undefined || pending
        ? apply()
        : owner.deliver(sender, deliveryId, apply, inspection);
    if (accepted && publicOrder.test(message)) rooms.get(owner)?.(sender, message);
    if (response) reply(account, response);
    if (accepted && city)
      publish?.({
        type: "game",
        text:
          message === "!lens"
            ? "The streamer toggled the shield lens."
            : "The streamer changed the flywheel order.",
      });
    return accepted;
  };
}
module.exports = { openRoom, orderInput, deliveryHistory, connections };
