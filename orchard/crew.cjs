const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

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
    if (typeof id !== "string" || !/^[A-Za-z0-9_:.~-]{1,96}$/.test(id) || accounts.has(id))
      throw Error("Invalid or duplicate citizen ID");
    if (
      typeof name !== "string" ||
      !/^[\p{L}\p{N}_][\p{L}\p{N}\p{M}_.-]{0,24}$/u.test(name) ||
      name.normalize("NFC") !== name ||
      names.has(name.toLowerCase())
    )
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
      const original = saved?.version === 2 ? saved.keys : keys;
      if (
        !Array.isArray(original) ||
        original.length !== keys.length ||
        original.some((key) => typeof key !== "string") ||
        new Set(original).size !== keys.length ||
        (saved != null && fingerprint(original) !== saved.binding)
      )
        throw Error("The crew does not match this save");
      const labels = original.map((key, i) => [key, keys[i]]);
      return { keys: original, binding: fingerprint(original), labels };
    },
    resolve: (event) => accounts.get(event?.senderId),
  };
}
module.exports = { readCrew };
