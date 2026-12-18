// Run through mantle-view.cjs --hits. Each stage checks the actual paint
// calls in a live broadcast and a new tab starting at the same frame.
const assert = require("node:assert/strict");
const { names } = require("./crew.cjs").readCrew();
function samples(run, r) {
  const crowd = run(
    Array.from({ length: 64 }, (_, i) => "Demo" + String(i + 1).padStart(2, "0")),
    "Demo10",
  );
  crowd.advance(5449);
  crowd.order("bow");
  crowd.shot(5744, "release", []);
  crowd.restart();
  crowd.shot(5747, "impact", ["−3"]);
  crowd.shot(5747, "peer", [], null, "Demo07");
  crowd.shot(5747, "none", [], null, null);
  crowd.shot(5764, "finish", ["Kill −3"], null, "Demo13");
  const same = run(crowd.group.names, "Demo02");
  same.shot(7295, "together", ["−6"]);
  same.shot(7295, "last", ["Kill −2"], null, "Demo36");
  const melee = run(names, "pixel_pete");
  melee.shot(734, "melee", ["−3"]);
  const probe = r.valley(names, true);
  probe.voyage = true;
  const archer = probe.crew.find((m) => m.name === "moss_and_mud");
  assert(r.issueOrder(probe, archer.name, "bow"));
  while (probe.tick < 2283) r.stepVoyage(probe);
  require("./loot.ts").drop(probe, archer);
  archer.loot.at(-1).state = "worn";
  const crit = run(names, archer.name, r.packWorld(probe));
  crit.advance(2284);
  crit.order("gather Opal");
  crit.shot(2797, "critical", ["Crit −5"]);
  // Only the road shell breaks. A Basin engine has a single health pool.
  const road = run(names, "xXxKittyKatxXx");
  road.shot(7445, "shell", ["Break −2"], null, "frogsong_");
  road.shot(7653, "core", ["Kill −4"]);
  run(names, "Ravenclaw_Rae").shot(2653, "sower", ["Kill −2"]);
  const copper = run(names, "OatmilkOtis");
  copper.advance(2284);
  for (const who of ["LuckyLuka_", "OatmilkOtis", "Ravenclaw_Rae", "SirNapsAlot"])
    copper.order("gather Copper", who);
  copper.shot(2590, "reaper", ["Kill −1"]);
  const field = run(names, "Ravenclaw_Rae");
  field.advance(2284);
  field.order("bow");
  field.shot(2547, "basin-before", []);
  field.shot(2548, "basin-hit", ["−3"]);
}
async function paint(who) {
  if (!orders.hidden) toggleOrders(true);
  elapsed = 0;
  const field = circuitControls?.field;
  selected = who ? (field ?? town).crew.find((m) => m.name === who) : null;
  if (who && !selected) throw Error("Missing hunter");
  draw();
  const marks = [];
  const original = pen.fillText;
  pen.fillText = function (text, ...args) {
    if (/^(Crit )?((Kill|Break) )?−[0-9]+( · Burst −[0-9]+)?$/.test(text)) {
      const rect = canvas.getBoundingClientRect();
      const at = pen.getTransform().transformPoint({ x: args[0], y: args[1] });
      const x = rect.left + (at.x * rect.width) / canvas.width;
      const y = rect.top + (at.y * rect.height) / canvas.height;
      const half = ((pen.measureText(text).width / 2) * rect.width) / 1920;
      for (const node of document.querySelectorAll("#follow")) {
        const box = node.getBoundingClientRect();
        if (
          box.height &&
          box.left < x + half &&
          box.right > x - half &&
          box.top < y + 12 &&
          box.bottom > y - 12
        )
          throw Error("Covered damage at " + text);
      }
      marks.push(text);
    }
    return original.call(this, text, ...args);
  };
  try {
    draw();
  } finally {
    pen.fillText = original;
  }
  return marks;
}
async function check(pages, who, stage, expected) {
  for (const width of [1920, 1280]) {
    await Promise.all(
      pages.map(async (p, i) => {
        await p.setViewportSize({ width, height: (width * 9) / 16 });
        await p.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
            ),
        );
        assert.deepEqual(await p.evaluate(paint, who), expected, stage);
        await p.screenshot({
          path: "orchard/dist/hit-" + stage + "-" + width + (i ? "-replay" : "") + ".jpg",
          quality: 94,
        });
      }),
    );
  }
  console.log(stage, who, expected);
}
module.exports = { samples, check };
