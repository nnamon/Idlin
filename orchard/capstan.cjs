const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("../tools/capture/node_modules/playwright");

chromium.launch({ args: ["--no-sandbox"] }).then(async (browser) => {
  try {
    const page = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      return url.origin === "http://orchard.test"
        ? route.fulfill({ path: path.join(__dirname, url.pathname) })
        : route.abort();
    });
    await page.goto("http://orchard.test/index.html");
    await page.waitForFunction(() => window.built);
    const result = await page.evaluate(() => {
      while (town.tick < 9300) stepTown(town);
      if (!issueOrder(town, "moss_and_mud", "stay lift_eta > 40"))
        throw Error("Missing dredger order");
      while (town.tick < 12489) stepTown(town);
      const worker = town.crew.find((m) => m.role === 6 && m.winding && m.turns === 31);
      if (!worker || town.capstan !== "stored" || !issueOrder(town, worker.name, "tow"))
        throw Error("Missing capstan order");
      const control = unpackWorld(packWorld(town), viewers);
      delete control.capstan;
      selected = worker;
      const strip = document.createElement("canvas");
      strip.width = 420;
      strip.height = 216 * 72;
      const ink = strip.getContext("2d"),
        r = canvas.width / 1920;
      while (town.tick < 12530) {
        stepTown(town);
        stepTown(control);
      }
      for (let frame = 0; frame < 72; frame++) {
        if (frame % 3 === 0) {
          stepTown(town);
          stepTown(control);
        }
        elapsed = ((frame % 3) * 100) / 3;
        draw();
        ink.drawImage(canvas, 1430 * r, 554 * r, 420 * r, 216 * r, 0, frame * 216, 420, 216);
      }
      const film = strip.toDataURL("image/webp", 0.97);
      const sheet = document.createElement("canvas");
      sheet.width = 840;
      sheet.height = 432;
      for (const [i, n] of [0, 22, 47, 71].entries())
        sheet
          .getContext("2d")
          .drawImage(strip, 0, n * 216, 420, 216, (i % 2) * 420, Math.floor(i / 2) * 216, 420, 216);
      const bank = worker.stash;
      const loads = [worker.load, control.crew[worker.index].load];
      const start = town.packs[1].started;
      if (start !== control.packs[1].started || town.capstan !== "installed")
        throw Error(
          JSON.stringify([
            start,
            control.packs[1].started,
            worker.name,
            worker.turns,
            town.capstan,
          ]),
        );
      while (town.tick < 13200 && worker.load) stepTown(town);
      if (worker.load || worker.stash !== bank + 1) throw Error("Glass never banked");
      return {
        film,
        sheet: sheet.toDataURL(),
        loads,
        start,
        name: worker.name,
        at: town.tick,
        stash: worker.stash,
      };
    });
    for (const [name, data] of [
      ["webp", result.film],
      ["png", result.sheet],
    ])
      fs.writeFileSync("orchard/dist/capstan." + name, Buffer.from(data.split(",")[1], "base64"));
    console.log(result.name, result.start, result.loads, result.at, result.stash);
    assert.deepEqual(result.loads, [1, 0]);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
