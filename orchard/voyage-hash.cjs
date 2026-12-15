const { createHash } = require("node:crypto");

// Visit the world before packing so the digest survives a different record
// layout. Number aliases in traversal order, including cycles back to crew.
function worldHash(town) {
  const ids = new Map();
  const deckPaths = new Set(town.expedition?.crew.map((member) => member.deckPath.points));
  function visit(value) {
    if (typeof value === "number" && !Number.isFinite(value))
      throw Error("Non-finite simulation value");
    if (value === undefined) return ["absent"];
    if (value === null || typeof value !== "object") return value;
    if (ids.has(value)) return ["ref", ids.get(value)];
    ids.set(value, ids.size);
    // Reload can copy the gate point shared with the fixed Basin roads.
    // Other waypoints can carry identity, e.g. home on the winter shelf.
    if (Array.isArray(value)) {
      if (deckPaths.has(value))
        return [
          "array",
          value.map((point, index) => (index === 0 ? ["gate", point.map(visit)] : visit(point))),
        ];
      return ["array", value.map(visit)];
    }
    const fields = [];
    for (const key of Object.keys(value).sort()) {
      if (value === town.expedition && (key === "focus" || key === "zoom")) continue;
      if (typeof value[key] === "function") continue;
      fields.push([key, visit(value[key])]);
    }
    return ["record", fields];
  }
  return createHash("sha256")
    .update(JSON.stringify(visit(town)))
    .digest("hex");
}

module.exports = { worldHash };
