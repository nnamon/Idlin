const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const validId = (id) => typeof id === "string" && /^[A-Za-z0-9_:.~-]{1,96}$/.test(id);
const validName = (name) =>
  typeof name === "string" &&
  /^[\p{L}\p{N}_][\p{L}\p{N}\p{M}_.-]{0,24}$/u.test(name) &&
  name.normalize("NFC") === name;

// Only this private owner record links subsequent arrivals to platform accounts.
function admissions(identity, known, saved) {
  const seats = new Map();
  const reserved = new Set(identity.labels.map(([, label]) => label.toLowerCase()));
  const arrivals = [];
  const accountKey = (id) =>
    createHash("sha256")
      .update(identity.binding + ":" + id)
      .digest("hex");
  const initial = new Set([...known].map(accountKey));
  function reserve(key, name) {
    if (
      initial.has(key) ||
      seats.has(key) ||
      seats.size + initial.size >= 15 ||
      !validName(name) ||
      reserved.has(name.toLowerCase())
    )
      return false;
    reserved.add(name.toLowerCase());
    // A retired label can still be the immutable key of an initial citizen.
    // The saved seat order never changes and "~" cannot start a display name.
    const citizen = identity.keys.includes(name) ? "~" + (initial.size + seats.size) : name;
    arrivals.push([citizen, name]);
    seats.set(key, name);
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
        pair.length !== 2 ||
        typeof pair[0] !== "string" ||
        !/^[a-f0-9]{64}$/.test(pair[0]) ||
        !reserve(...pair)
      )
        throw Error("Invalid arrival");
    }
    aboard = saved.aboard;
  }
  function activeKey(label) {
    return arrivals.find(([, name], index) => index < aboard && name === label)?.[0];
  }
  return {
    join: (id, name) => validId(id) && reserve(accountKey(id), name),
    resolve(id) {
      const label = validId(id) ? seats.get(accountKey(id)) : undefined;
      return activeKey(label) ? label : undefined;
    },
    activeKey,
    labels: () => arrivals.slice(0, aboard),
    active: () => arrivals.slice(0, aboard).map(([key]) => key),
    pending: () => (seats.size > aboard ? arrivals.slice(aboard).map(([key]) => key) : undefined),
    board() {
      aboard = seats.size;
    },
    record: () => (seats.size ? { seats: [...seats], aboard } : undefined),
  };
}

// The first name becomes the permanent world key. Account IDs stay in the adapter.
function readCrew(file) {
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
  if (!Array.isArray(config?.citizens) || config.citizens.length < 1 || config.citizens.length > 15)
    throw Error("A crew needs 1 to 15 citizens");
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
      return { ...identity, admissions: admissions(identity, accounts.keys(), saved?.arrivals) };
    },
    resolve: (event) => accounts.get(event?.senderId),
  };
}
module.exports = { readCrew };
