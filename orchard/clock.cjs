const fs = require("node:fs");
const path = require("node:path");

// The browser and the local owner use the same world, orders and snapshot codec.
const source = ["world", "orders", "save", "siege", "art/beds", "basin", "voyage"]
  .map((name) => fs.readFileSync(path.join(__dirname, name + ".js"), "utf8"))
  .join("\n");
const {
  valley,
  stepTown,
  issueOrder,
  packWorld,
  unpackWorld,
  stepVoyage,
  fieldCommand,
  lensAvailable,
  orderWheel,
} = Function(
  source +
    ";return {valley,stepTown,issueOrder,packWorld,unpackWorld,stepVoyage,fieldCommand,lensAvailable,orderWheel}",
)();

function localClock(names, saved, persist, onError = console.error, voyage = false) {
  const town = saved == null ? valley(names, true) : unpackWorld(saved, names);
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
  let listener;
  function snapshot() {
    return packWorld(town);
  }
  function step() {
    writable();
    const prior = town.expedition;
    if (voyage) stepVoyage(town);
    else stepTown(town);
    if (town.tick % 100 === 0 || town.expedition !== prior) save();
    listener?.();
  }
  return {
    snapshot,
    step,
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
          const sent = receive(snapshot());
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
    chat(sender, message) {
      if (typeof message !== "string" || message.length > 48 || !message.startsWith("!"))
        return false;
      writable();
      const order = message.slice(1);
      const accepted = town.expedition
        ? fieldCommand(town.expedition, sender, order)
        : /^[a-zA-Z]+$/.test(order) && issueOrder(town, sender, order);
      if (!accepted) return false;
      save();
      return true;
    },
    start() {
      writable();
      timer ??= setInterval(() => {
        try {
          step();
        } catch (error) {
          stopTimer();
          onError(error);
        }
      }, 100);
    },
    stop() {
      stopTimer();
      writable();
      save();
    },
  };
}

// One local owner per file. Never replace an unreadable or changed snapshot.
function openClock(names, file, onError, voyage = false, binding) {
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
  let identity;
  if (previous != null) {
    if (
      data === null ||
      (data.version !== undefined && data.version !== 2) ||
      (data.version === undefined && Object.hasOwn(data, "keys"))
    )
      throw Error("Unsupported owner save version");
    if (binding) {
      if (!Array.isArray(data.world) || (typeof binding === "string" && data.binding !== binding))
        throw Error("The crew does not match this save");
      initial = JSON.stringify(data.world);
    } else if (!Array.isArray(data)) throw Error("Expected the original crew file with --crew");
  }
  if (typeof binding === "object" && binding) {
    identity = binding.bind(data);
    names = identity.keys;
    binding = identity.binding;
  } else if (data?.version === 2) {
    throw Error("Expected the crew configuration for a version 2 save");
  }
  const keysByLabel = new Map(identity?.labels.map(([key, label]) => [label, key]));
  let migrate = identity && previous != null && data.version === undefined;
  const owner = localClock(names, initial, checkpoint, onError, voyage);
  function checkpoint() {
    const snapshot = owner.snapshot();
    const metadata = identity ? { version: 2, keys: identity.keys } : {};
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
    checkpoint,
    names: [...names].sort(),
    labels: identity?.labels,
    chat: (label, message) => owner.chat(identity ? keysByLabel.get(label) : label, message),
  };
}
function openVoyage(names, file, onError, binding) {
  return openClock(names, file, onError, true, binding);
}
module.exports = { localClock, openClock, openVoyage };
