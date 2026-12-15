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
    await page.evaluate(() => {
      while (town.tick < 4935) stepVoyage(town);
      selected = town.crew.find((m) => m.name === "dunkmaster3000");
      draw();
    });
    await page.keyboard.press("z");
    const film = await page.evaluate(() => {
      const client = selected;
      toggleOrders(true);
      if (!orders.textContent.includes("Ordered · tinytoaster")) throw Error("Missing reservation");
      toggleOrders(true);
      selected = town.crew.find((m) => m.bottling === client);
      if (!selected) throw Error("No grower");
      while (town.tick < 5133) stepVoyage(town);
      const plate = document.createElement("canvas");
      plate.width = 360;
      plate.height = 200 * 52;
      const ink = plate.getContext("2d"),
        ratio = canvas.width / 1920;
      for (let i = 0; i < 52; i++) {
        if (i && i % 2 === 0) stepVoyage(town);
        elapsed = (i % 2) * 50;
        draw();
        const { left, base } = visible.find((v) => v.member === selected);
        ink.drawImage(
          canvas,
          (left - 137) * ratio,
          (base - 141) * ratio,
          360 * ratio,
          200 * ratio,
          0,
          i * 200,
          360,
          200,
        );
      }
      const strip = document.createElement("canvas");
      strip.width = 4 * 180;
      strip.height = 3 * 105;
      for (let i = 0; i < 12; i++)
        strip
          .getContext("2d")
          .drawImage(
            plate,
            65,
            (i * 4 + 4) * 200 + 56,
            180,
            105,
            (i % 4) * 180,
            Math.floor(i / 4) * 105,
            180,
            105,
          );
      selected = client;
      if (!client.cordial) throw Error("No flask");
      draw();
      toggleOrders(true);
      return [plate.toDataURL("image/webp", 0.96), strip.toDataURL()];
    });
    const dest = path.join(__dirname, "dist/cordial");
    await page
      .locator('dd[title*="Bottled by"]')
      .screenshot({ path: dest + "-item.png", timeout: 3000 });
    await page.screenshot({ path: dest + ".jpg", quality: 95 });
    fs.writeFileSync(dest + ".webp", Buffer.from(film[0].split(",")[1], "base64"));
    fs.writeFileSync(dest + "-frames.png", Buffer.from(film[1].split(",")[1], "base64"));
    await page.evaluate(() => {
      toggleOrders(true);
      while (town.tick < 5940) stepVoyage(town);
      draw();
    });
    assert.match(await page.locator("#haul").textContent(), /tinytoaster.*20%/);
    await page.screenshot({ path: dest + "-return.jpg", quality: 94 });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
