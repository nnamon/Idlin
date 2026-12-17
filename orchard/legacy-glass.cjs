// Reconstruct the slot-only owner and field records for save fixtures.
module.exports = (world) => {
  delete world.kitVersion;
  delete world.nextRoll;
  for (const [i, owner] of world.crew.entries()) {
    const scout = world.expedition?.crew[i];
    const piece = owner.loot?.find((p) => p.item.rarity === "glass");
    if (!piece) continue;
    owner.loot = owner.loot.filter((p) => p !== piece);
    if (scout?.loot) scout.loot = scout.loot.filter((p) => p !== piece);
    const receipt = scout?.lostKit;
    if (!receipt || piece.state !== "worn") continue;
    const label = piece.item.feet ? "Runner’s kit" : "Glass blade";
    delete receipt["#" + piece.id + " " + label];
    if (owner.inlay) receipt["Glass inlay"] = owner.inlay;
    if (owner.grip) receipt["Ice cleats"] = 1;
    if (owner.harness) receipt["Pack harness"] = 1;
  }
  return world;
};
