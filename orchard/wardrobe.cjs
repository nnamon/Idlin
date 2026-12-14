const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("../tools/capture/node_modules/playwright");

function compare() {
  const starting = town.crew[2];
  const states = [starting];
  const ticks = [];
  for (const boots of [true, false]) {
    const world = valley(viewers, true);
    const member = world.crew.find((citizen) => citizen.name === starting.name);
    if (member.bootsFirst !== boots) issueOrder(world, member.name, "kit");
    while (world.tick < 42000 && (fitted(member) < 3 || member.grip !== boots)) stepTown(world);
    states.push(member);
    ticks.push(world.tick);
  }
  const sheet = document.createElement("canvas");
  sheet.width = 840;
  sheet.height = 24 * 252;
  const ink = sheet.getContext("2d");
  const strip = document.createElement("canvas");
  strip.width = 840;
  strip.height = 756;
  const light = ink.createLinearGradient(0, 0, 0, 252);
  light.addColorStop(0, "#435c61");
  light.addColorStop(0.72, "#b9bdab");
  light.addColorStop(1, "#939681");
  const slot = costumes.get(starting.name);
  for (const [row, direction] of [0, -1, 1].entries()) {
    const cycle = atlas.frames[slot][atlas.modes * (direction + 1)];
    if (cycle.length !== 24) throw Error("Expected 24 walking poses");
    for (const [frame, pose] of cycle.entries()) {
      if (row && frame !== 5) continue;
      const context = row ? strip.getContext("2d") : ink;
      context.save();
      context.translate(0, (row || frame) * 252);
      context.fillStyle = light;
      context.fillRect(0, 0, 840, 252);
      for (const [index, member] of states.entries()) {
        selected = member;
        dressedPose(member, pose, 0, cycle);
        context.save();
        context.translate(130 + index * 280, 222);
        context.fillStyle = "#14202344";
        context.beginPath();
        context.ellipse(0, 0, 50, 6, 0, 0, Math.PI * 2);
        context.fill();
        contactShade(context, pose, 2.16);
        context.drawImage(outfits.get(member).layer, -160, -208);
        context.restore();
      }
      context.restore();
    }
  }
  strip.getContext("2d").drawImage(sheet, 0, 5 * 252, 840, 252, 0, 0, 840, 252);
  return {
    name: starting.name,
    kits: states.map((member) => [member.inlay, !!member.harness]),
    ticks,
    motion: sheet.toDataURL("image/webp", 0.95),
    strip: strip.toDataURL(),
  };
}

async function capture(browser) {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://orchard.test") return route.abort();
    return route.fulfill({ path: path.join(__dirname, url.pathname) });
  });
  await page.goto("http://orchard.test/index.html");
  await page.waitForFunction(() => window.built, null, { timeout: 5000 });
  const result = await page.evaluate(compare);
  assert.deepEqual(result.kits, [
    [0, false],
    [1, true],
    [3, false],
  ]);
  const output = path.join(__dirname, "dist");
  for (const [file, data] of [
    ["walk.webp", result.motion],
    ["bearings.png", result.strip],
  ]) {
    fs.writeFileSync(path.join(output, file), Buffer.from(data.split(",")[1], "base64"));
  }
  fs.writeFileSync(
    path.join(output, "wardrobe.html"),
    `<!doctype html><meta charset="utf-8">
<title>Orchard Lock · Fittings</title><style>
body{margin:2rem auto;max-width:840px;background:#16252a;color:#eee8d9;font:17px Georgia}
header{display:grid;grid-template-columns:repeat(3,1fr);text-align:center;margin:1em 0}
section{aspect-ratio:840/252;overflow:hidden;margin-bottom:2rem}img{width:100%;display:block}
@media(prefers-reduced-motion:no-preference){section img{animation:walk .88s steps(24) infinite}}
@keyframes walk{to{transform:translateY(-100%)}}</style>
<header><span>Starting clothes</span><span>Runner · tick ${result.ticks[0]}</span><span>Blade · tick ${result.ticks[1]}</span></header>
<section><img src="walk.webp" alt="Walking cycle"></section><img src="bearings.png" alt="Profile, away and toward">`,
  );
  console.log(result.name, result.ticks, "→ orchard/dist/wardrobe.html");
}

chromium.launch({ args: ["--no-sandbox"] }).then(async (browser) => {
  try {
    await capture(browser);
  } finally {
    await browser.close();
  }
});
