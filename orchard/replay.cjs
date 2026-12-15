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
    const ready = () => page.waitForFunction(() => window.built);
    const advance = (tick) =>
      page.evaluate((target) => {
        while (town.tick < target) stepTown(town);
        draw();
      }, tick);
    const snapshot = () =>
      page.evaluate(() => ({
        state: packWorld(town),
        name: selected?.name,
        visible: visible.length,
        phase: town.phase,
        role: selected?.role,
        load: selected?.load,
        stash: selected?.stash,
        destination: selected?.destination,
      }));
    const reload = async () => {
      await page.reload();
      await ready();
    };
    await page.goto("http://orchard.test/index.html");
    await ready();
    await advance(610);
    await page.keyboard.press("f");
    await page.keyboard.press("t");
    const initial = await snapshot();
    assert.equal(initial.name, "LuckyLuka_");
    assert.equal(initial.destination, 0);
    const compare = await page.evaluate(() => {
      const control = valley(viewers, true);
      while (control.tick < 610) stepTown(control);
      if (!issueOrder(control, "LuckyLuka_", "trail")) throw Error("Order refused");
      return [2471, 3250, 3500].map((tick) => {
        while (control.tick < tick) stepTown(control);
        return packWorld(control);
      });
    });
    for (const [i, tick] of [2471, 3250, 3500].entries()) {
      await advance(tick);
      if (i < 2) await reload();
      const current = await snapshot();
      assert.ok(current.state === compare[i], "Trip diverged at " + tick);
      assert.equal(current.name, initial.name);
      assert.equal(current.visible, 15);
      assert.ok(await page.locator("#follow").isVisible());
      if (i === 0)
        assert.equal(await page.locator("#haul").textContent(), "Requested the hart trail");
      if (i === 1)
        assert.equal(await page.locator("#haul").textContent(), "Leaving after one kill");
      assert.deepEqual(
        [current.phase, current.role, current.load, current.stash],
        [
          ["travel", 3, 0, 0],
          ["landing", 5, 1, 0],
          ["landing", 5, 0, 1],
        ][i],
      );
      console.log(tick, current.name, current.phase, current.load, current.stash);
      if (i < 2)
        await page.screenshot({ path: "orchard/dist/replay-" + tick + ".jpg", quality: 95 });
    }
    await page.keyboard.press("Escape");
    await reload();
    assert.ok(await page.locator("#follow").isHidden());
    await page.evaluate(() => {
      while (town.tick < 16000 && !town.crew.some((member) => member.jewel)) stepTown(town);
      selected = town.crew.find((member) => member.jewel);
      if (!selected) throw Error("No jewellery banked");
      draw();
    });
    const study = () =>
      page.evaluate(() => {
        const panel = document.createElement("canvas");
        panel.width = 1104;
        panel.height = 256;
        const ink = panel.getContext("2d");
        ink.fillStyle = "#233333";
        ink.fillRect(0, 0, panel.width, panel.height);
        ink.drawImage(get("likeness"), 0, 42);
        const slot = costumes.get(selected.name);
        for (const [i, direction] of [1, 0, -1].entries()) {
          const cycle = atlas.frames[slot][atlas.modes * (direction + 1)];
          dressedPose(selected, cycle[5], 0, cycle);
          ink.drawImage(outfits.get(selected).layer, 144 + i * 320, 0);
        }
        return {
          id: selected.jewel?.id,
          groups: inventoryGroups(selected),
          image: panel.toDataURL(),
        };
      });
    const worn = await study();
    assert.ok(worn.id);
    await page.keyboard.press("u");
    await reload();
    const stored = await study();
    assert.equal(stored.id, undefined);
    assert.notEqual(worn.image, stored.image);
    assert.ok(stored.groups[2][1].length > worn.groups[2][1].length);
    await page.keyboard.press("j");
    const refitted = await study();
    assert.equal(refitted.id, worn.id);
    assert.ok(refitted.image === worn.image, "Fitting did not restore appearance");
    for (const [name, study] of [
      ["worn", worn],
      ["stored", stored],
    ])
      fs.writeFileSync(
        "orchard/dist/jewel-" + name + ".png",
        Buffer.from(study.image.split(",")[1], "base64"),
      );
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
