// One source list for the owner and its headless tests. Portable builds
// ship the browser bundle alongside the scripts and need no dependencies.
const fs = require("node:fs");
const path = require("node:path");
const read = (name) => fs.readFileSync(path.join(__dirname, name + ".js"), "utf8");
const progression = fs.existsSync(path.join(__dirname, "progression.ts"))
  ? require("./progression.ts")
  : Function(read("dist/progression") + "\nreturn progression")();
const source = ["world", "orders", "save", "siege", "art/beds", "basin", "voyage"]
  .map(read)
  .join("\n");
module.exports = Function(
  "progression",
  source +
    "\nreturn {abbeyReturn,assignments,bankJewel,bankPoint,basinDeadline,basinOrder,basinPace,basinStride,bellPath,courier,deckPace,deckPoint,distance,fieldActivity,fieldCommand,fieldDelivery,fitGlass,floodRisk,footingNote,hunt,huntEnd,iceReturn,issueOrder,launch,lensAvailable,newPacks,orderWheel,packWorld,position,resolveDrive,route,shelf,shorePoint,smallRoute,stepBasin,stepTown,stepVoyage,trailPace,unpackWorld,valley,wearMadder,winterDrive,winterTrails}",
)(progression);
