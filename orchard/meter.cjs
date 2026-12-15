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
      while (town.tick < 8300) stepTown(town);
      if (town.meter !== "pattern" || !issueOrder(town, town.crew[2].name, "press"))
        throw Error("No press assignment");
      for (const m of town.crew.slice(0, 2))
        if (!issueOrder(town, m.name, "trail")) throw Error("Trail unavailable");
      while (town.tick < 8873) stepTown(town);
      const before = town.parts;
      const strip = document.createElement("canvas");
      strip.width = 384;
      strip.height = 260 * 62;
      const ink = strip.getContext("2d");
      const ratio = canvas.width / 1920;
      let name;
      for (let frame = 0; frame < 62; frame++) {
        stepTown(town);
        if (!frame) {
          if (town.meter !== "installed" || town.parts !== before - 1) throw Error("Meter cost");
          selected = town.crew.find((m) => m.work?.tendingResin);
          name = selected.name;
        }
        if (town.balm.length !== (frame < 53 ? 0 : 2)) throw Error("Incorrect fill time");
        draw();
        ink.drawImage(
          canvas,
          375 * ratio,
          310 * ratio,
          384 * ratio,
          260 * ratio,
          0,
          260 * frame,
          384,
          260,
        );
      }
      const sheet = document.createElement("canvas");
      sheet.width = 768;
      sheet.height = 520;
      for (const [i, frame] of [0, 21, 38, 54].entries())
        sheet
          .getContext("2d")
          .drawImage(
            strip,
            0,
            frame * 260,
            384,
            260,
            (i % 2) * 384,
            Math.floor(i / 2) * 260,
            384,
            260,
          );
      const image = strip.toDataURL("image/webp", 0.98);
      const used = new Set();
      while (town.tick < 10514) {
        stepTown(town);
        for (const m of town.crew) if (m.rosin === name) used.add(m.name);
      }
      return { image, sheet: sheet.toDataURL(), name, used: [...used] };
    });
    fs.writeFileSync("orchard/dist/meter.webp", Buffer.from(result.image.split(",")[1], "base64"));
    fs.writeFileSync("orchard/dist/meter.png", Buffer.from(result.sheet.split(",")[1], "base64"));
    console.log("Resin", result.name, result.used);
    assert.deepEqual(result.used.sort(), ["LuckyLuka_", "OatmilkOtis"]);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
