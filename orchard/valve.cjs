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
    await page.evaluate(() => {
      while (town.tick < 4620) stepTown(town);
      selected = town.crew[13];
      draw();
    });
    await page.keyboard.press("x");
    assert.match(await page.locator("#haul").innerText(), /Stopping to cool/);
    const result = await page.evaluate(() => {
      while (town.tick < 4659) stepTown(town);
      const film = document.createElement("canvas"),
        proof = document.createElement("canvas");
      const w = 324,
        h = 206;
      film.width = w;
      film.height = h * 75;
      proof.width = w * 3;
      proof.height = h * 3;
      const ratio = canvas.width / 1920;
      let note = "";
      for (let i = 0; i < 75; i++) {
        while (town.tick < 4659 + Math.floor((i * 2) / 3)) stepTown(town);
        if (i === 50) selected = town.crew[7];
        elapsed = (((i * 2) % 3) * 100) / 3;
        draw();
        film
          .getContext("2d")
          .drawImage(canvas, 1345 * ratio, 345 * ratio, w * ratio, h * ratio, 0, i * h, w, h);
        if (i % 8 === 0 && i < 72)
          proof
            .getContext("2d")
            .drawImage(film, 0, i * h, w, h, ((i / 8) % 3) * w, Math.floor(i / 24) * h, w, h);
        if (get("haul").textContent.includes("cooled")) note = get("haul").textContent;
      }
      return [film.toDataURL("image/webp", 0.98), proof.toDataURL(), note];
    });
    assert.match(result[0], /^data:image\/webp;base64,.+/);
    for (const [i, ext] of ["webp", "png"].entries())
      fs.writeFileSync("orchard/dist/valve." + ext, Buffer.from(result[i].split(",")[1], "base64"));
    assert.match(result[2], /Runoff cooled by xXxKittyKatxXx/);
    await page.evaluate(() => {
      while (town.tick < 4837) stepTown(town);
      draw();
    });
    await page.screenshot({ path: "orchard/dist/valve-return.jpg", quality: 95 });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
