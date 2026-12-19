// One source list for the owner and its headless tests. Portable builds
// ship the browser bundle alongside the scripts and need no dependencies.
const fs = require("node:fs");
const path = require("node:path");
const read = (name) => fs.readFileSync(path.join(__dirname, name + ".js"), "utf8");
const rules = fs.existsSync(path.join(__dirname, "rules.ts"))
  ? require("./rules.ts")
  : Function(read("dist/rules") + "\nreturn orchardRules")();
const source = ["world", "orders", "save", "siege", "art/beds", "basin", "voyage"]
  .map(read)
  .join("\n");
const createRuntime = Function(
  "orchardRules",
  source +
    "\nreturn {breach:orchardRules.breach,heroes:orchardRules.heroes,citizenStatus:(town,worker)=>orchardRules.follow.status(town,worker,cargo),cityHelp:orchardRules.ward.cityHelp,clothDyes,programs,inventory:orchardRules.loot.inventory,spotlight:orchardRules.spotlight,abbeyReturn,assignments,bankJewel,bankPoint,basinDeadline,basinOrder,basinPace,basinStride,bellPath,courier,deckPace,deckPoint,distance,fieldActivity,fieldCommand,fieldDelivery,fieldInventory,fitGlass,floodRisk,inStrike,footingNote,hunt,huntEnd,iceReturn,issueOrder,launch,lensAvailable,newPacks,orderWheel,packGraph,packWorld,position,resolveDrive,route,shelf,shorePoint,smallRoute,staffAnvil,stepBasin,stepTown,stepVoyage,trailPace,unpackWorld,valley,wearMadder,winterDrive,winterTrails}",
);
module.exports = { ...createRuntime(rules), createRuntime, stepMillis: rules.deck.stepMillis };
