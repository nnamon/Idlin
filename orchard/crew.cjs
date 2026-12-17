const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const validId = (id) => typeof id === "string" && /^[A-Za-z0-9_:.~-]{1,96}$/.test(id);
const validName = (name) =>
  typeof name === "string" &&
  /^[\p{L}\p{N}_][\p{L}\p{N}\p{M}_.-]{0,24}$/u.test(name) &&
  name.normalize("NFC") === name;

// Only this private owner record links subsequent arrivals to platform accounts.
function admissions(identity, known, saved, version, capacity) {
  const extended = version >= 5;
  const seats = new Map();
  const reserved = new Set(identity.labels.map(([, label]) => label.toLowerCase()));
  const arrivals = [];
  const accountKey = (id) =>
    createHash("sha256")
      .update(identity.binding + ":" + id)
      .digest("hex");
  const initial = new Set([...known].map(accountKey));
  let renamed = false;
  const occupied = new Set(identity.keys);
  function reserve(key, original, name, revision) {
    if (
      initial.has(key) ||
      seats.has(key) ||
      seats.size + initial.size >= capacity ||
      !validName(original) ||
      !Number.isSafeInteger(revision) ||
      revision < 0 ||
      (!revision && name !== original) ||
      !validName(name) ||
      reserved.has(name.toLowerCase())
    )
      return false;
    reserved.add(name.toLowerCase());
    // A retired label can still be the immutable key of an earlier citizen.
    // The saved seat order never changes and "~" cannot start a display name.
    const index = seats.size;
    const citizen = occupied.has(original) ? "~" + (initial.size + index) : original;
    occupied.add(citizen);
    arrivals.push([citizen, name]);
    seats.set(key, { original, index, revision });
    if (revision) renamed = true;
    return true;
  }
  let aboard = 0;
  if (saved !== undefined) {
    if (
      !Array.isArray(saved?.seats) ||
      !saved.seats.length ||
      !Number.isInteger(saved.aboard) ||
      saved.aboard < 0 ||
      saved.aboard > saved.seats.length
    )
      throw Error("Invalid admissions");
    for (const pair of saved.seats) {
      if (
        !Array.isArray(pair) ||
        pair.length !== (extended ? 4 : 2) ||
        typeof pair[0] !== "string" ||
        !/^[a-f0-9]{64}$/.test(pair[0]) ||
        !reserve(pair[0], pair[1], extended ? pair[2] : pair[1], extended ? pair[3] : 0)
      )
        throw Error("Invalid arrival");
    }
    if (version === 5 && !renamed) throw Error("Invalid arrival revisions");
    aboard = saved.aboard;
  }
  function activeKey(label) {
    return arrivals.find(([, name], index) => index < aboard && name === label)?.[0];
  }
  return {
    join: (id, name) => validId(id) && reserve(accountKey(id), name, name, 0),
    key(id) {
      const seat = validId(id) && seats.get(accountKey(id));
      return seat ? arrivals[seat.index][0] : undefined;
    },
    revision(id) {
      return seats.get(accountKey(id))?.revision;
    },
    renameFounder(prior, name) {
      if (!validName(name)) return false;
      const next = name.toLowerCase();
      if (prior.toLowerCase() !== next && reserved.has(next)) return false;
      reserved.delete(prior.toLowerCase());
      reserved.add(next);
      return true;
    },
    pendingName(id) {
      const seat = validId(id) && seats.get(accountKey(id));
      return seat && seat.index >= aboard ? arrivals[seat.index][1] : undefined;
    },
    resolve(id) {
      const seat = validId(id) && seats.get(accountKey(id));
      return seat && seat.index < aboard ? arrivals[seat.index][1] : undefined;
    },
    rename(id, name, revision) {
      const seat = validId(id) && seats.get(accountKey(id));
      if (!seat || !validName(name) || !Number.isSafeInteger(revision) || revision <= seat.revision)
        return false;
      const row = arrivals[seat.index];
      const prior = row[1].toLowerCase();
      const next = name.toLowerCase();
      if (prior !== next && reserved.has(next)) return false;
      reserved.delete(prior);
      reserved.add(next);
      row[1] = name;
      seat.revision = revision;
      renamed = true;
      return true;
    },
    extended: () => renamed,
    keys: () => arrivals.map(([key]) => key),
    activeKey,
    labels: () => arrivals.slice(0, aboard).map((row) => [...row]),
    active: () => arrivals.slice(0, aboard).map(([key]) => key),
    pending: () => (seats.size > aboard ? arrivals.slice(aboard).map(([key]) => key) : undefined),
    board() {
      aboard = seats.size;
    },
    record(includeLabels = renamed) {
      if (!seats.size) return undefined;
      const rows = [...seats].map(([hash, { original, index, revision }]) =>
        includeLabels ? [hash, original, arrivals[index][1], revision] : [hash, original],
      );
      return { seats: rows, aboard };
    },
  };
}

// Largest roster verified in the broadcast, including pending arrivals.
const broadcastCapacity = 64;

// The first name becomes the permanent world key. Account IDs stay in the adapter.
function readCrew(file, capacity = broadcastCapacity, saveRoster) {
  if (!file) {
    const lines = fs
      .readFileSync(path.join(__dirname, "../content/chat/crowd-15.txt"), "utf8")
      .split("\n");
    const names = lines
      .filter((line) => line.startsWith("names "))
      .flatMap((line) => line.trim().split(/\s+/).slice(1));
    const streamer = lines
      .find((line) => line.startsWith("streamer "))
      .trim()
      .split(/\s+/)[1];
    return { names, streamer, resolve: (event) => event?.sender };
  }
  const config = JSON.parse(fs.readFileSync(file, "utf8"));
  if (
    !Array.isArray(config?.citizens) ||
    config.citizens.length < 1 ||
    config.citizens.length > capacity
  )
    throw Error(`A crew needs 1 to ${capacity} citizens`);
  const accounts = new Map(),
    names = new Set();
  for (const citizen of config.citizens) {
    const { id, name } = citizen ?? {};
    if (!validId(id) || accounts.has(id)) throw Error("Invalid or duplicate citizen ID");
    if (!validName(name) || names.has(name.toLowerCase()))
      throw Error("Invalid or duplicate citizen name");
    accounts.set(id, name);
    names.add(name.toLowerCase());
  }
  const streamer = accounts.get(config.streamer);
  if (!streamer) throw Error("The streamer ID must belong to a citizen");
  const pairs = [...accounts].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const keys = pairs.map(([, name]) => name);
  function fingerprint(original) {
    const roster = pairs.map(([id], index) => [id, original[index]]);
    return createHash("sha256")
      .update(JSON.stringify([config.streamer, roster]))
      .digest("hex");
  }
  return {
    names: [...accounts.values()],
    streamer,
    streamerId: config.streamer,
    binding: fingerprint(keys),
    bind(saved) {
      const original = saved?.version >= 2 ? saved.keys : keys;
      if (
        !Array.isArray(original) ||
        original.length !== keys.length ||
        original.some((key) => typeof key !== "string") ||
        new Set(original).size !== keys.length ||
        (saved != null && fingerprint(original) !== saved.binding)
      )
        throw Error("The crew does not match this save");
      const labels = original.map((key, i) => [key, keys[i]]);
      const identity = { keys: original, binding: fingerprint(original), labels };
      const initial = new Map(pairs.map(([id], i) => [id, original[i]]));
      const seats = admissions(
        identity,
        accounts.keys(),
        saved?.arrivals,
        saved?.version,
        capacity,
      );
      return {
        ...identity,
        admissions: seats,
        renameFounder(id, name, revision) {
          if (!saveRoster || !initial.has(id)) return false;
          const citizen = config.citizens.find((c) => c.id === id);
          if (
            !Number.isSafeInteger(revision) ||
            revision <= (citizen.revision ?? 0) ||
            !seats.renameFounder(citizen.name, name)
          )
            return false;
          Object.assign(citizen, { name, revision });
          saveRoster(config);
          accounts.set(id, name);
          const index = original.indexOf(initial.get(id));
          labels[index] = [original[index], name];
          return true;
        },
        accountKey: (id) => initial.get(id) ?? seats.key(id),
      };
    },
    resolve: (event) => accounts.get(event?.senderId),
  };
}
module.exports = { readCrew, broadcastCapacity };
