const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { chromium } = require("../tools/capture/node_modules/playwright");

chromium.launch({ args: ["--no-sandbox"] }).then(async (browser) => {
  try {
    const page = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) =>
      route.fulfill({ path: path.join(__dirname, new URL(route.request().url()).pathname) }),
    );
    await page.goto("http://orchard.test/index.html");
    await page.waitForFunction(() => window.built);
    const result = await page.evaluate(() => {
      const film = document.createElement("canvas"),
        proof = document.createElement("canvas");
      film.width = 348;
      film.height = 168 * 90;
      proof.width = 696;
      proof.height = 336;
      const ink = film.getContext("2d"),
        still = proof.getContext("2d");
      const ratio = canvas.width / 1920;
      while (town.tick < 7956) stepTown(town);
      const ages = [];
      for (let i = 0; i < 90; i++) {
        while (town.tick < 7956 + Math.floor((i * 2) / 3)) stepTown(town);
        elapsed = (((i * 2) % 3) * 100) / 3;
        draw();
        if (visible.length !== 15) throw Error("Missing crew");
        const crop = [canvas, 1572 * ratio, 366 * ratio, 348 * ratio, 168 * ratio];
        ink.drawImage(...crop, 0, i * 168, 348, 168);
        const j = [0, 24, 69, 86].indexOf(i);
        if (j >= 0) {
          ages.push(springAge(town));
          still.drawImage(...crop, (j % 2) * 348, Math.floor(j / 2) * 168, 348, 168);
        }
      }
      return { ages, film: film.toDataURL("image/webp", 0.97), still: proof.toDataURL() };
    });
    assert.deepEqual(errors, []);
    assert.deepEqual(result.ages, [-1, 12, 42, 53]);
    for (const [file, url] of [
      ["webp", result.film],
      ["png", result.still],
    ])
      fs.writeFileSync(
        "orchard/dist/terrace-spring." + file,
        Buffer.from(url.split(",")[1], "base64"),
      );
  } finally {
    await browser.close();
  }
});
