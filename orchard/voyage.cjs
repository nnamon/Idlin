const assert = require("node:assert/strict");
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
    const ready = () => page.waitForFunction(() => window.built);
    const advance = (tick) =>
      page.evaluate((target) => {
        while (town.tick < target) stepVoyage(town);
        draw();
      }, tick);
    const shot = async (tick) => {
      await advance(tick);
      console.log(
        tick,
        await page.evaluate(() => [
          get("place").textContent,
          get("job").textContent,
          selected?.name,
          selected?.style,
          visible.length,
        ]),
      );
      await page.screenshot({ path: "orchard/dist/voyage-" + tick + ".jpg", quality: 94 });
    };
    await page.goto("http://orchard.test/index.html?voyage");
    await ready();
    await advance(610);
    await page.keyboard.press("f");
    await page.keyboard.press("i");
    await shot(2284);
    assert.ok(await page.locator("#orders").isHidden());
    await page.keyboard.press("2");
    const reference = await page.evaluate(() => {
      const control = valley(viewers, true);
      while (control.tick < 2284) stepVoyage(control);
      control.expedition.crew[0].style = Object.keys(basinStyles)[1];
      return [3104, 4935, 5900].map((tick) => {
        while (control.tick < tick) stepVoyage(control);
        return packWorld(control);
      });
    });
    const verify = async (i) => {
      await page.reload();
      await ready();
      assert.ok(
        await page.evaluate((state) => packWorld(town) === state, reference[i]),
        "Diverged at " + i,
      );
      assert.equal(await page.evaluate(() => selected?.name), "LuckyLuka_");
      assert.ok(await page.locator("#follow").isVisible());
      assert.equal(await page.evaluate(() => visible.length), 15);
    };
    await shot(3104);
    await verify(0);
    await page.keyboard.press("o");
    assert.equal(await page.locator("#cameo").getAttribute("aria-expanded"), "true");
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#cameo").getAttribute("aria-expanded"), "false");
    await page.mouse.move(950, 520);
    await page.mouse.wheel(0, -100);
    await page.waitForFunction(() => town.expedition.zoom === 2);
    await page.keyboard.press("Escape");
    await page.keyboard.press("f");
    await shot(4484);
    assert.ok(
      await page.evaluate(() => {
        const camera = basinCamera(town.expedition);
        const frame = canvas.getBoundingClientRect();
        const crest = (canopy.base - canopy.rise - camera.north) * camera.zoom;
        return get("pin").getBoundingClientRect().bottom < frame.top + (crest * frame.width) / 1920;
      }),
      "Following should clear the city and the shield",
    );
    await shot(4934);
    await shot(4935);
    assert.ok(
      await page.evaluate(() => {
        const progress = roadProgress(town, 0);
        return (
          progress === 0.5 &&
          gangwayExtension(progress * journeyTicks) === 0 &&
          roadProgress({ phase: "travel", travel: 0, tick: 1 }, 0) === 0
        );
      }),
      "Return to open country with the gangway stowed",
    );
    await page.keyboard.press("i");
    assert.ok(await page.locator("#orders").isVisible());
    await page.keyboard.press("Escape");
    await verify(1);
    await shot(5900);
    await verify(2);
    const result = await page.evaluate(() => {
      const { stock, iron, fuel } = town.lastBasin;
      const count = Object.values(town.stores).reduce((a, b) => a + b, 0);
      return [
        stock,
        count + iron * 5 + fuel * 10,
        town.journeys,
        localStorage.getItem("idlin.orchard.v1"),
      ];
    });
    assert.deepEqual(result, [273, 273, 1, null]);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
