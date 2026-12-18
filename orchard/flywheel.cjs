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
    const advance = (tick) =>
      page.evaluate((t) => {
        while (town.tick < t) stepVoyage(town);
        draw();
      }, tick);
    await advance(4935);
    await page.keyboard.press("f");
    await page.keyboard.press("i");
    const stores = page.locator("#orders dl").filter({ hasText: "City stores" });
    const stock = await page.evaluate(() => Object.entries(town.stores).filter(([, n]) => n > 0));
    assert.equal(await stores.locator("canvas").count(), stock.length);
    for (const [name, count] of stock)
      assert.ok((await stores.textContent()).includes(name + (count > 1 ? "×" + count : "")));
    await stores.evaluate((list) => {
      list.parentElement.scrollTop = list.offsetTop - list.parentElement.offsetTop;
    });
    await page.locator("#orders").screenshot({ path: "orchard/dist/stores.png" });
    await page.keyboard.press("i");
    await advance(14488);
    assert.match(await page.locator("#subject").textContent(), /Flywheel/);
    await page.keyboard.press("q");
    assert.match(await page.locator("#subject").textContent(), /Q Cancel/);
    await page.reload();
    await page.waitForFunction(() => window.built);
    assert.ok(await page.evaluate(() => town.expedition.siege.ordered));
    await page.evaluate(() => {
      town.expedition.focus = [646, 352];
      town.expedition.zoom = 4;
    });
    const record = async (file, frames) => {
      const film = await page.evaluate((count) => {
        const strip = document.createElement("canvas");
        strip.width = 320;
        strip.height = 196 * count;
        const r = canvas.width / 1920;
        for (let i = 0; i < count; i++) {
          if (i && i % 2 === 0) stepVoyage(town);
          elapsed = (i % 2) * 50;
          draw();
          strip
            .getContext("2d")
            .drawImage(canvas, 800 * r, 442 * r, 320 * r, 196 * r, 0, i * 196, 320, 196);
        }
        return strip.toDataURL("image/webp", 0.98);
      }, frames);
      fs.writeFileSync("orchard/dist/" + file, Buffer.from(film.split(",")[1], "base64"));
    };
    await advance(14488 + 1929);
    await record("flywheel.webp", 80);
    assert.ok(await page.evaluate(() => town.flywheel && !town.expedition.siege.spent));
    await advance(14488 + 2110);
    assert.match(await page.locator("#cost").getAttribute("aria-label"), /Reserve 6\/6/);
    assert.match(await page.locator("#cost").textContent(), /6\/6/);
    await page.screenshot({ path: "orchard/dist/flywheel.jpg", quality: 95 });
    await advance(14488 + 2197);
    await record("reserve.webp", 72);
    assert.ok(
      await page.evaluate(
        () => town.expedition.siege.reserve === 0 && !town.expedition.siege.spoiled,
      ),
    );

    for (const [start, tier, slots] of [
      [26222, "II", 9],
      [37973, "III", 12],
      [49963, "IV", 12],
    ]) {
      await advance(start - 1);
      await advance(start);
      assert.ok((await page.locator("#subject").textContent()).includes("Flywheel " + tier));
      if (tier === "IV") {
        assert.match(
          await page.locator("#subject").textContent(),
          /1 stroke per heavy.*24 silver.*12 amber.*32 oak/,
        );
        await page.screenshot({ path: "orchard/dist/wheel-order.png" });
      }
      await page.keyboard.press("q");
      await advance(start + 2180);
      await page.evaluate(() => {
        town.expedition.focus = [646, 352];
        town.expedition.zoom = 4;
        draw();
      });
      for (const width of [1920, 1280]) {
        await page.setViewportSize({ width, height: (width * 9) / 16 });
        await page.evaluate(() => draw());
        assert.ok((await page.locator("#cost").textContent()).includes(slots + "/" + slots));
        await page.screenshot({
          path: "orchard/dist/wheel-" + tier + "-" + width + ".jpg",
          quality: 95,
        });
      }
    }
    const { names } = require("./crew.cjs").readCrew();
    const owner = require("./clock.cjs").localClock(names, null, null, undefined, true);
    for (const tick of [14488, 26222, 37973, 49963]) {
      while (owner.currentTick() < tick) owner.step();
      assert(owner.flywheel());
    }
    while (owner.currentTick() < 49963 + 2180) owner.step();
    const initial = { initial: owner.frame(), names, arrivals: [] };
    const replay = await browser.newPage({ reducedMotion: "reduce" });
    replay.on("pageerror", (error) => errors.push(error.message));
    await replay.addInitScript((data) => {
      window.orchardStream = data;
    }, initial);
    await replay.goto(
      require("node:url").pathToFileURL(path.join(__dirname, "index.html")).href + "?voyage",
    );
    await replay
      .waitForFunction(() => window.built)
      .catch((error) => {
        assert.deepEqual(errors, []);
        throw error;
      });
    for (const width of [1920, 1280]) {
      const shots = [];
      for (const screen of [page, replay]) {
        await screen.setViewportSize({ width, height: (width * 9) / 16 });
        await screen.evaluate(() => {
          playing = false;
          elapsed = 0;
          selected = null;
          circuitControls.field.focus = [646, 352];
          circuitControls.field.zoom = 4;
          draw();
        });
        shots.push(
          await screen.screenshot({
            clip: { x: width / 2 - 120, y: (width * 9) / 32 - 170, width: 240, height: 250 },
          }),
        );
      }
      assert.ok(shots[0].equals(shots[1]), "Split clutch replay " + width);
    }
    await replay.close();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
