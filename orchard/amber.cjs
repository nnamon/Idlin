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
      while (town.tick < 11443) stepVoyage(town);
      selected = town.crew.find((member) => member.jewel?.kind === "keeper");
      draw();
    });
    await page.keyboard.press("e");
    await page.keyboard.press("i");
    assert.match(await page.locator("#orders").innerText(), /\+2 glass per elite/);
    assert.ok(
      await page
        .locator(".jewel-name")
        .evaluate(
          (label) =>
            label.getBoundingClientRect().left >=
            label.previousElementSibling.getBoundingClientRect().right,
        ),
    );
    await page.locator("#orders").screenshot({ path: "orchard/dist/amber-panel.png" });
    await page.screenshot({ path: "orchard/dist/amber.jpg", quality: 95 });
    const sheet = await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 960;
      c.height = 320;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#223437";
      ctx.fillRect(0, 0, 960, 320);
      let i = 0;
      for (const [name, piece] of guardRewards) {
        for (const amber of [false, true]) {
          const ink = itemStudy(name, { ...piece, amber }).getContext("2d");
          ctx.drawImage(ink.canvas, i * 160 + 40, amber ? 10 + 160 : 10);
          ctx.drawImage(ink.canvas, i * 160 + 70, amber ? 261 : 101, 19, 19);
          ctx.font = "16px Georgia";
          ctx.fillStyle = "#ebd6a7";
          ctx.textAlign = "center";
          ctx.fillText(amber ? amberBenefit(piece) : name, i * 160 + 80, amber ? 305 : 145);
        }
        i++;
      }
      return c.toDataURL();
    });
    fs.writeFileSync("orchard/dist/amber.png", Buffer.from(sheet.split(",")[1], "base64"));
    await page.reload();
    await page.waitForFunction(() => window.built);
    assert.ok(await page.evaluate(() => town.crew.some((m) => m.jewel?.amber)));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
