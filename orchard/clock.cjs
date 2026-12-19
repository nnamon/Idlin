const fs = require("node:fs");
const path = require("node:path");
const { deliveryHistory, connections } = require("./input.cjs");

// Highlight swatches in portrait.js, checked by local-chat-test.cjs.
const founderLights = [
  "#bdc7ac",
  "#eaa571",
  "#b99aaa",
  "#ee7f5e",
  "#7f9bb4",
  "#91ac73",
  "#c68590",
  "#ce9350",
  "#65a9a4",
  "#b1ad6a",
  "#82799b",
  "#8bbfbf",
  "#eeb95a",
  "#de7985",
  "#a2aeb0",
];

// The browser and the local owner use the same world, orders and snapshot codec.
const {
  breach,
  heroes,
  cityHelp,
  citizenStatus,
  programs,
  clothDyes,
  inventory,
  spotlight,
  valley,
  stepTown,
  stepMillis,
  issueOrder,
  packWorld,
  unpackWorld,
  stepVoyage,
  fieldCommand,
  lensAvailable,
  orderWheel,
} = require("./runtime.cjs");

function localClock(
  names,
  saved,
  persist,
  onError = console.error,
  voyage = false,
  admissions,
  sessions,
  heroStart = false,
) {
  const town =
    saved == null
      ? valley(names, true, false, heroStart)
      : unpackWorld(saved, names, admissions?.active());
  if (town.lockCircuit) throw Error("Expected the full circuit");
  if (saved == null) {
    if (voyage) town.voyage = true;
    stepTown(town);
  }
  if (Boolean(town.voyage) !== voyage || (town.expedition && !voyage))
    throw Error("Wrong circuit for this save");
  let failure;
  function writable() {
    if (failure) throw failure;
  }
  function save() {
    writable();
    try {
      persist?.();
    } catch (error) {
      failure = error;
      stopTimer();
      throw error;
    }
  }
  function stopTimer() {
    clearInterval(timer);
    timer = undefined;
  }
  let timer;
  let played = 0;
  function startTimer() {
    const period = stepMillis(town);
    timer = setInterval(() => {
      try {
        step();
      } catch (error) {
        stopTimer();
        onError(error);
      }
    }, period);
  }
  let listener;
  function snapshot() {
    return packWorld(town);
  }
  // Keep the fitting condition in the checkpoint. A viewer only needs its decision.
  function frame() {
    return packWorld(town, true);
  }
  function step() {
    writable();
    const prior = town.expedition;
    const count = town.crew.length;
    const pending = admissions?.pending();
    played += stepMillis(town);
    if (voyage) stepVoyage(town, pending);
    else stepTown(town, pending);
    const joined = count !== town.crew.length;
    if (joined) admissions.board();
    if (joined || town.tick % 100 === 0 || town.expedition !== prior) save();
    listener?.();
  }
  return {
    snapshot,
    prepareHeroes(frontier = false) {
      writable();
      if (frontier && saved == null && town.tick === 1 && !town.enterHunt)
        for (const m of town.crew) if (m.index % 3 === 0) m.school = "sun";
      breach.prepare(town.crew);
      if (frontier && !town.hunt) town.enterHunt = true;
    },
    currentTick: () => town.tick,
    playedMillis: () => played,
    cloth(key) {
      const look = town.crew.find((m) => m.name === key)?.look;
      if (!look) return;
      return clothDyes[look.dye]?.[2] ?? founderLights[look.face];
    },
    frame,
    step,
    checkpoint: save,
    connection(id, revision, online) {
      writable();
      return (
        sessions?.change(id, revision, online, () => {
          if (online) admissions.rejoin(id, sessions.offline);
          save();
        }) ?? false
      );
    },
    join(id, name) {
      writable();
      if (!admissions?.join(id, name, sessions?.offline)) return false;
      save();
      return true;
    },
    rename(id, name, revision) {
      writable();
      const before = admissions?.resolve(id);
      if (!admissions?.rename(id, name, revision)) return false;
      save();
      if (before !== undefined && admissions.resolve(id) !== before) listener?.();
      return true;
    },
    attach(receive, onError = console.error) {
      let busy = false,
        changed = false;
      function detach() {
        if (listener === publish) listener = undefined;
      }
      function failed(error) {
        detach();
        onError(error);
      }
      function publish() {
        // A slow renderer can skip intermediate ticks. Never queue old worlds.
        if (busy) {
          changed = true;
          return;
        }
        changed = false;
        busy = true;
        try {
          const sent = receive(frame());
          if (!sent?.then) {
            busy = false;
            return;
          }
          sent.then(() => {
            busy = false;
            if (changed && listener === publish) publish();
          }, failed);
        } catch (error) {
          failed(error);
        }
      }
      listener = publish;
      publish();
      return detach;
    },
    cityHelp: (order, accepted) => cityHelp(town, order, accepted),
    flywheel() {
      writable();
      if (!orderWheel(town)) return false;
      save();
      return true;
    },
    lens() {
      writable();
      const field = town.expedition;
      if (!field || !lensAvailable(field)) return false;
      field.siege.lens = !field.siege.lens;
      save();
      return true;
    },
    // The adapter supplies the sender. A message cannot select a different citizen.
    inventory(sender, message) {
      const member = town.crew.find((m) => m.name === sender);
      if (member && message === "!risk")
        return {
          accepted: true,
          hint: town.hunt
            ? member.life +
              " HP · " +
              member.action +
              " · " +
              (member.zone ?? "auto") +
              " · " +
              (member.guarding === false ? "press" : member.guarding ? "dodge" : "auto defence") +
              (town.hunt.party[member.index].wager && town.phase === "landing" && member.life
                ? " · gear staked until bank"
                : "") +
              ". !risk edge, keep or titan. Keep and Titan stake gear. !risk guard dodges, !risk press attacks. !home banks. Miss lift-off and lose gear."
            : breach.describe(
                member,
                town.expedition?.breach,
                !town.expedition && town.phase === "landing",
              ),
        };
      if (member && message === "!hero") return { accepted: true, hint: heroes.describe(member) };
      if (member && /^!status(?: |$)/.test(message))
        return message === "!status"
          ? { accepted: true, hint: citizenStatus(town, member) }
          : { accepted: false, hint: "Send !status to check your own citizen." };
      if (member && /^!skills(?: |$)/.test(message)) return programs.skillReply(member, message);
      return (
        member && inventory(member, !!town.expedition?.crew[member.index]?.lostKit, message, town)
      );
    },
    inspect(sender, context) {
      const member = town.crew.find((m) => m.name === sender);
      return member && programs.inspect(member, context);
    },
    chat(sender, message) {
      if (typeof message !== "string" || message.length > 48 || !message.startsWith("!"))
        return false;
      writable();
      const order = message.slice(1);
      const member = town.crew.find((m) => m.name === sender);
      const accepted = order.startsWith("risk ")
        ? !!member && breach.order(member, order)
        : order.startsWith("hero ")
          ? !!member && heroes.equip(member, order)
          : /^(rule|else|set|move|remove|clear) /.test(order)
            ? !!member && programs.edit(member, order)
            : order === "where"
              ? spotlight.call(town, sender)
              : town.expedition
                ? fieldCommand(town.expedition, sender, order, town)
                : (/^[a-zA-Z]+$/.test(order) ||
                    /^(hunt|stay|fit|temper|hoist|bind|starch|reel|fletch|reforge|ready|wear|store|stash|take|salvage|discard|give|accept) /.test(
                      order,
                    )) &&
                  issueOrder(town, sender, order);
      if (!accepted) return false;
      save();
      return true;
    },
    start() {
      writable();
      if (!timer) startTimer();
    },
    stop() {
      stopTimer();
      writable();
      save();
    },
  };
}

// One local owner per file. Never replace an unreadable or changed snapshot.
function openClock(names, file, onError, voyage = false, binding, heroStart = false) {
  function read() {
    try {
      return fs.readFileSync(file, "utf8");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      return null;
    }
  }
  let previous = read();
  let initial = previous;
  const data = previous == null ? null : JSON.parse(previous);
  const isCheckpoint = (value) => Array.isArray(value) || value?.$schema === 4;
  const bindingCrew = binding;
  let identity;
  if (previous != null) {
    if (
      data === null ||
      (data.version !== undefined && ![2, 3, 4, 5, 6, 7].includes(data.version)) ||
      data.version >= 6 !== Object.hasOwn(data, "connections") ||
      (!(data.version >= 6) &&
        data.version !== 4 &&
        [3, 5].includes(data.version) !== Object.hasOwn(data, "arrivals")) ||
      (![5, 6, 7].includes(data.version) &&
        (data.version === 4) !== Object.hasOwn(data, "deliveries")) ||
      (data.version === undefined && Object.hasOwn(data, "keys"))
    )
      throw Error("Unsupported owner save version");
    if (binding) {
      if (!isCheckpoint(data.world) || (typeof binding === "string" && data.binding !== binding))
        throw Error("The crew does not match this save");
      initial = JSON.stringify(data.world);
    } else if (!isCheckpoint(data)) throw Error("Expected the original crew file with --crew");
  }
  if (typeof binding === "object" && binding) {
    identity = binding.bind(data);
    names = identity.keys;
    binding = identity.binding;
  } else if (data?.version >= 2) {
    throw Error("Expected the crew configuration for a custom save");
  }
  const keysByLabel = new Map(identity?.labels.map(([key, label]) => [label, key]));
  let migrate = identity && previous != null && data.version === undefined;
  const admissions = identity?.admissions;
  const sessions = identity && connections(identity, data?.connections);
  const deliveries = identity && deliveryHistory(identity, data?.deliveries);
  const resolve = (name) => keysByLabel.get(name) ?? admissions?.activeKey(name);
  const owner = localClock(
    names,
    initial,
    checkpoint,
    onError,
    voyage,
    admissions,
    sessions,
    heroStart,
  );
  function checkpoint() {
    const snapshot = owner.snapshot();
    const presence = sessions?.record();
    const arrivals = admissions?.record(!!presence || admissions.extended());
    const receipts = deliveries?.record();
    const metadata = identity
      ? {
          connections: presence,
          version: arrivals?.line
            ? 7
            : presence
              ? 6
              : admissions.extended()
                ? 5
                : receipts
                  ? 4
                  : arrivals
                    ? 3
                    : 2,
          keys: identity.keys,
          arrivals,
          deliveries: receipts,
        }
      : {};
    const next = binding
      ? JSON.stringify({ ...metadata, binding, world: JSON.parse(snapshot) })
      : snapshot;
    const lock = file + ".writing";
    const fd = fs.openSync(lock, "wx", 0o600);
    let renamed = false;
    try {
      try {
        if (read() !== previous) throw Error("The world changed on disk");
        if (previous === next) return;
        if (migrate) {
          const backup = file + ".v1";
          try {
            fs.writeFileSync(backup, previous, { flag: "wx", mode: 0o600, flush: true });
          } catch (error) {
            if (error.code !== "EEXIST" || fs.readFileSync(backup, "utf8") !== previous)
              throw error;
          }
          migrate = false;
        }
        fs.writeFileSync(fd, next);
        fs.fsyncSync(fd);
      } finally {
        fs.closeSync(fd);
      }
      fs.renameSync(lock, file);
      renamed = true;
      previous = next;
    } finally {
      if (!renamed) fs.rmSync(lock, { force: true });
    }
  }
  return {
    ...owner,
    cloth: (name) => owner.cloth(resolve(name)),
    snapshot: owner.frame,
    names: [...names].sort(),
    get labels() {
      return identity?.labels.concat(admissions.labels());
    },
    connectionStatus: (id) => sessions?.status(id),
    renameRevision: (id) => admissions?.revision(id),
    rename(id, name, revision) {
      const prior = identity && bindingCrew.resolve({ senderId: id });
      if (!prior) return owner.rename(id, name, revision);
      if (!identity.renameFounder(id, name, revision)) return false;
      keysByLabel.delete(prior);
      keysByLabel.set(name, identity.accountKey(id));
      return true;
    },
    allows: (id, session) => sessions?.allows(id, session) ?? false,
    arrivals: () => admissions?.active() ?? [],
    standby: (account) => admissions?.standby(account),
    pendingName: (account) => admissions?.pendingName(account),
    arrivalName: (account) => admissions?.resolve(account),
    deliver: (label, id, apply, inspection) =>
      deliveries?.deliver(resolve(label), id, apply, inspection) ?? false,
    inventory: (label, message) => owner.inventory(identity ? resolve(label) : label, message),
    inspect: (label, c) => owner.inspect(identity ? resolve(label) : label, c),
    chat: (label, message) => {
      if (!identity) return owner.chat(label, message);
      const key = resolve(label);
      if (typeof message === "string" && message.startsWith("!give ")) {
        const gift = /^!give ([1-9][0-9]*) (\S+)$/.exec(message);
        if (!gift || message.length > 48) return false;
        const recipient = resolve(gift[2]);
        if (!recipient) return false;
        message = "!give " + gift[1] + " " + recipient;
      }
      return !!key && owner.chat(key, message);
    },
  };
}
function openVoyage(names, file, onError, binding, heroStart = false) {
  return openClock(names, file, onError, true, binding, heroStart);
}
module.exports = { localClock, openClock, openVoyage };
