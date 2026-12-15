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
    for (const [start, center, key] of [
      [1835, 786, "up"],
      [5408, 763, "down"],
    ]) {
      const strip = await page.evaluate(
        ([start, center]) => {
          while (town.tick < start) stepVoyage(town);
          const frames = document.createElement("canvas"),
            r = canvas.width / 1920;
          frames.width = 384;
          frames.height = 180 * 84;
          for (let n = 0; n < 84; n++) {
            if (n && n % 2 === 0) stepVoyage(town);
            elapsed = (n % 2) * 50;
            draw();
            frames
              .getContext("2d")
              .drawImage(
                canvas,
                (center - 192) * r,
                311 * r,
                384 * r,
                180 * r,
                0,
                n * 180,
                384,
                180,
              );
          }
          const sheet = document.createElement("canvas");
          sheet.width = 384 * 2;
          sheet.height = 180 * 4;
          for (let i = 0; i < 8; i++)
            sheet
              .getContext("2d")
              .drawImage(
                frames,
                0,
                i * 11 * 180,
                384,
                180,
                (i % 2) * 384,
                Math.floor(i / 2) * 180,
                384,
                180,
              );
          return [frames.toDataURL("image/webp", 0.97), sheet.toDataURL()];
        },
        [start, center],
      );
      for (const [i, ext] of ["webp", "png"].entries())
        fs.writeFileSync(
          "orchard/dist/lower-" + key + "." + ext,
          Buffer.from(strip[i].split(",")[1], "base64"),
        );
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
