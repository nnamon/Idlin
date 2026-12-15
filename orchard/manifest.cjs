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
      while (town.tick < 2670) stepVoyage(town);
      draw();
      const field = town.expedition;
      selected = field.crew[3];
      if (!fieldCommand(field, selected.name, "gather Pears")) throw Error("Missing route");
      field.zoom = 2;
      field.focus = selected.site.road.points.at(-1);
      draw();
    });
    const state = () => page.evaluate(() => packWorld(town));
    const before = await state();
    const panel = page.locator("#orders");
    await page.keyboard.press("i");
    const rows = async (title) =>
      panel.locator("dl").filter({ hasText: title }).innerText({ timeout: 3000 });
    assert.match(await rows("Plan"), /Next · Pears/);
    for (const title of ["Carried", "Banked"]) assert.match(await rows(title), /Flax.*×3/s);
    assert.match(await rows("Worn"), /Silver heron feather/);
    assert.equal(await panel.locator("button").count(), 0);
    assert.ok(before === (await state()));
    await page.screenshot({ path: "orchard/dist/manifest.jpg", quality: 95 });
    await panel.screenshot({ path: "orchard/dist/manifest.png" });
    await page.keyboard.press("o");
    assert.ok(await panel.isHidden());
    assert.ok(await page.evaluate(() => showingSites));
    await page.keyboard.press("i");
    assert.equal(await page.evaluate(() => showingSites), false);
    await page.evaluate(() => {
      while (town.tick < 3100 && selected.bundle) stepVoyage(town);
      draw();
    });
    assert.match(await rows("Banked"), /Flax.*×6/s);
    assert.equal(await panel.getByText("Carried").count(), 0);
    await page.keyboard.press("Escape");
    assert.ok(await panel.isHidden());
    assert.equal(await page.evaluate(() => selected.index), 3);
    await page.keyboard.press("i");
    await page.evaluate(() => {
      while (town.expedition) stepVoyage(town);
      draw();
    });
    assert.ok(await panel.isHidden());
    await page.keyboard.press("i");
    assert.match(await rows("Last Basin"), /Flax.*×6/s);
    assert.deepEqual(errors, []);
    console.log("Cargo, queued route, equipment and return receipt matched");
  } finally {
    await browser.close();
  }
});
