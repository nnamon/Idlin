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
      while (town.tick < 7903) stepTown(town);
      const cleared = [];
      for (let i = 0; i < 90; i++) {
        while (town.tick < 7903 + Math.floor((i * 2) / 3)) stepTown(town);
        elapsed = (((i * 2) % 3) * 100) / 3;
        selected = town.crew.find((m) => m.role === 7 && !m.grip);
        draw();
        if (visible.length !== 15) throw Error("Missing crew");
        const crop = [canvas, 525 * ratio, 902 * ratio, 348 * ratio, 168 * ratio];
        ink.drawImage(...crop, 0, i * 168, 348, 168);
        const j = [0, 24, 69, 86].indexOf(i);
        if (j >= 0) {
          cleared.push(town.packs[2].clearedAt ?? null);
          still.drawImage(...crop, (j % 2) * 348, Math.floor(j / 2) * 168, 348, 168);
        }
      }
      return { cleared, film: film.toDataURL("image/webp", 0.97), still: proof.toDataURL() };
    });
    assert.deepEqual(errors, []);
    assert.deepEqual(result.cleared, [null, 7918, 7918, 7918]);
    await page.evaluate(() => {
      while (town.tick < 8031) stepTown(town);
      if (selected.direction !== -1) throw Error("Expected a returning hunter");
      draw();
    });
    assert.equal(await page.locator("#haul").innerText(), "Clear pixel_pete");
    await page.screenshot({ path: "orchard/dist/stair-return.jpg", quality: 95 });
    for (const [file, url] of [
      ["webp", result.film],
      ["png", result.still],
    ])
      fs.writeFileSync(
        "orchard/dist/stair-crossing." + file,
        Buffer.from(url.split(",")[1], "base64"),
      );
  } finally {
    await browser.close();
  }
});
