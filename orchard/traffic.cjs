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
    await page.goto("http://orchard.test/index.html?voyage");
    await page.waitForFunction(() => window.built);
    const strip = await page.evaluate(() => {
      const onStair = () =>
        town.crew.filter(
          ({ transfer: t }) =>
            t &&
            t.path.points.at(-1)[1] < 310 &&
            t.at >= t.path.stops.at(-3) &&
            t.at < t.path.stops.at(-2),
        ).length;
      while (town.tick < 14500 && (town.phase !== "boarding" || onStair() < 4)) stepVoyage(town);
      if (town.tick === 14500) throw Error("No crowded flight");
      window.stairTick = town.tick;
      const frames = document.createElement("canvas");
      frames.width = 360;
      frames.height = 208 * 72;
      const r = canvas.width / 1920;
      for (let n = 0; n < 72; n++) {
        if (n && n % 2 === 0) stepVoyage(town);
        elapsed = (n % 2) * 50;
        draw();
        if (town.phase !== "boarding") throw Error("Expected stationary boarding camera");
        const [x, y] = [631, 347];
        frames
          .getContext("2d")
          .drawImage(canvas, (x - 180) * r, (y - 104) * r, 360 * r, 208 * r, 0, n * 208, 360, 208);
      }
      return frames.toDataURL("image/webp", 0.97);
    });
    console.log("Boarding", await page.evaluate(() => window.stairTick));
    fs.writeFileSync("orchard/dist/traffic.webp", Buffer.from(strip.split(",")[1], "base64"));
    await page.screenshot({ path: "orchard/dist/traffic.jpg", quality: 94 });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
