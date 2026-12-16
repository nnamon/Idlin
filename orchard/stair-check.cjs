const assert = require("node:assert/strict");

// Measure from each route's own foot in the same units as deck movement.
const units = (distance) => Math.round(distance * 1_000_000);
function stairHeight(path, at) {
  const position = units(at);
  const foot = units(path.stops.at(-3));
  if (position < foot || position > units(path.stops.at(-2))) return null;
  return position - foot;
}

function checkGap(a, b, tick) {
  assert.ok(Math.abs(a - b) >= 22_000_000, "Crowded stair at " + tick);
}

module.exports = { stairHeight, checkGap };
