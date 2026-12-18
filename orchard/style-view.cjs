// Run with mantle-view.cjs --style. The manual runs supply the pose controls.
const { names } = require("./crew.cjs").readCrew();
module.exports = (run) => {
  for (const manual of [true, false]) {
    const tag = manual ? "manual-" : "";
    const trail = run(names, "xXxKittyKatxXx");
    trail.advance(20070);
    trail.order("wear 39");
    if (!manual) trail.order("rule style match if level>=8");
    trail.advance(20702);
    if (manual) trail.order("bow");
    for (const tick of [21013, 21015, 21016, 21039]) trail.shot(tick, tag + "trail-" + tick, 0);
    const field = run(names, "Ravenclaw_Rae");
    field.advance(2283);
    if (!manual) field.order("rule style bow if destination==0");
    field.advance(2284);
    if (manual) field.order("bow");
    field.shot(2545, tag + "basin-release", 0);
    if (!manual) field.restart();
    for (const tick of [2547, 2548, 3023, 4935]) field.shot(tick, tag + "basin-" + tick, 0);
    const crowd = run(
      Array.from({ length: 64 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0")),
      "Demo10",
    );
    crowd.advance(4935);
    if (!manual) crowd.order("rule style bow if destination==3");
    crowd.advance(5449);
    if (manual) crowd.order("bow");
    for (const tick of [5744, 5747, 5764]) crowd.shot(tick, tag + "crowd-" + tick, 0);
  }
  const sword = run(names, "xXxKittyKatxXx");
  sword.advance(20070);
  sword.order("wear 39");
  for (const tick of [21013, 21033, 21049]) sword.shot(tick, "sword-" + tick, 0);
};
