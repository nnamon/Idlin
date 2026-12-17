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
      while (town.tick < 2284) stepVoyage(town);
      draw();
    });
    const name = await page.evaluate(() => {
      const field = town.expedition;
      field.zoom = 4;
      field.focus = [0, 0];
      draw();
      return field.crew[0].name;
    });
    await page.keyboard.press("/");
    await page.locator("#query").fill(name);
    await page.keyboard.press("Enter");
    await page.evaluate(() => {
      const field = town.expedition;
      const unit = visible.find((item) => item.member === selected);
      if (field.focus[0] !== unit.left || field.focus[1] !== unit.base) throw Error("Search focus");
      const engine = field.sites.find((site) => site.engine);
      const site = { ...engine, hp: 5, charge: 8, hits: 1, rootUntil: 0 };
      const crew = field.crew.slice(0, 2).map((member) => ({ ...member, site, state: "fight" }));
      site.target = crew[1];
      const test = { ...field, crew };
      if (dangerFor(test, crew[0], true) || dangerFor(test, crew[1], true) !== "Incoming strike")
        throw Error("Engine target");
    });
    await page.keyboard.press("3");
    await page.evaluate(() => {
      const field = town.expedition;
      if (!fieldCommand(field, selected.name, "gather Opal")) throw Error("No Opal");
      field.zoom = 4;
      field.focus = [930, 1780];
      while (field.tick < 800 && selected.wounds < 3) stepVoyage(town);
      draw();
    });
    assert.equal(await page.locator("#danger .life .filled").count(), 2);
    assert.equal(await page.locator("#haul").textContent(), "Opal");
    assert.equal(await page.locator("#danger").textContent(), "Hit");
    await page.screenshot({ path: "orchard/dist/find-wounds.jpg", quality: 95 });
    await page.keyboard.press("d");
    assert.match(await page.locator("#haul").textContent(), /Pushing/);
    await page.keyboard.press("i");
    assert.match(await page.locator("#orders").innerText(), /Stay at four wounds/);
    const result = await page.evaluate(() => {
      const field = town.expedition;
      while (field.tick < 800 && selected.wounds < 5) stepVoyage(town);
      if (selected.state !== "fallen") throw Error("No lethal hit " + selected.state);
      const start = field.tick;
      const strip = document.createElement("canvas");
      strip.width = 360;
      strip.height = 220 * 48;
      const sheet = document.createElement("canvas");
      sheet.width = 1080;
      sheet.height = 440;
      const kit = document.createElement("canvas");
      kit.width = 960;
      kit.height = 256;
      const r = canvas.width / 1920;
      for (let n = 0; n < 48; n++) {
        if (n && n % 3 === 0) stepVoyage(town);
        elapsed = ((n % 3) * 100) / 3;
        draw();
        const unit = visible.find((u) => u.member === selected);
        const { west, north, zoom } = basinCamera(field);
        const x = (unit.left - west) * zoom - 140,
          y = (unit.base - north) * zoom - 134;
        strip
          .getContext("2d")
          .drawImage(canvas, x * r, y * r, 360 * r, 220 * r, 0, n * 220, 360, 220);
        const i = [0, 8, 16, 23, 31, 42].indexOf(n);
        if (i >= 0) {
          sheet
            .getContext("2d")
            .drawImage(
              strip,
              0,
              n * 220,
              360,
              220,
              (i % 3) * 360,
              Math.floor(i / 3) * 220,
              360,
              220,
            );
          const ink = kit.getContext("2d");
          ink.fillStyle = "#55635f";
          ink.fillRect(i * 160, 0, 160, 256);
          ink.drawImage(outfits.get(selected).layer, 80, 0, 160, 256, i * 160, 0, 160, 256);
        }
      }
      return [start, strip.toDataURL("image/webp", 0.96), sheet.toDataURL(), kit.toDataURL()];
    });
    assert.match(await page.locator("#orders").innerText(), /1 death[\s\S]*Recover aboard/);
    await page.keyboard.press("Escape");
    console.log("Opal", result[0]);
    for (const [i, name] of ["fall.webp", "fall.png", "fall-detail.png"].entries())
      fs.writeFileSync("orchard/dist/" + name, Buffer.from(result[i + 1].split(",")[1], "base64"));
    assert.equal(await page.locator("#activity").textContent(), "Fallen");
    await page.screenshot({ path: "orchard/dist/opal-recovery.jpg", quality: 94 });
    await page.reload();
    await page.waitForFunction(() => window.built);
    assert.equal(await page.locator("#activity").textContent(), "Fallen");
    await page.keyboard.press("h");
    assert.equal(await page.evaluate(() => selected.state), "fallen");
    await page.evaluate(() => {
      while (town.expedition) stepVoyage(town);
      draw();
    });
    await page.keyboard.press("i");
    assert.match(await page.locator("#orders header").textContent(), /1 death/);
    await page.locator("#orders").screenshot({ path: "orchard/dist/opal-ledger.png" });
    await page.reload();
    await page.waitForFunction(() => window.built);
    assert.equal(await page.evaluate(() => selected.deaths), 1);
    // Start a fresh voyage in this isolated browser for the automatic retreat.
    await page.addInitScript(() => localStorage.clear());
    await page.reload();
    await page.waitForFunction(() => window.built);
    await page.evaluate(() => {
      while (town.tick < 2284) stepVoyage(town);
      draw();
    });
    await page.keyboard.press("f");
    await page.evaluate(() => {
      const field = town.expedition;
      for (const member of field.crew) basinOrder(member, null);
      if (!fieldCommand(field, selected.name, "gather Opal")) throw Error("No Opal");
      field.zoom = 4;
      field.focus = [930, 1780];
      while (field.tick < 654) stepVoyage(town);
      draw();
    });
    assert.match(await page.locator("#haul").textContent(), /Fatal hit/);
    await page.screenshot({ path: "orchard/dist/pursuit.jpg", quality: 94 });
    const pursuit = await page.evaluate(() => {
      const field = town.expedition;
      const strip = document.createElement("canvas");
      strip.width = 360;
      strip.height = 208 * 72;
      const r = canvas.width / 1920;
      for (let n = 0; n < 72; n++) {
        if (n && n % 3 === 0) stepVoyage(town);
        elapsed = ((n % 3) * 100) / 3;
        draw();
        strip
          .getContext("2d")
          .drawImage(canvas, 760 * r, 425 * r, 360 * r, 208 * r, 0, n * 208, 360, 208);
      }
      if (selected.fell !== 664 || selected.push) throw Error("Unexpected pursuit");
      const restored = unpackWorld(packWorld(town), viewers);
      if (restored.expedition.crew[selected.index].fell !== 664) throw Error("Lost recovery");
      return strip.toDataURL("image/webp", 0.96);
    });
    fs.writeFileSync("orchard/dist/pursuit.webp", Buffer.from(pursuit.split(",")[1], "base64"));
    // Miss departure with a feather earned on the opening landing.
    await page.reload();
    await page.waitForFunction(() => window.built);
    await page.evaluate(() => {
      while (town.tick < 2284) stepVoyage(town);
      draw();
      const field = town.expedition;
      selected = field.crew.find((m) => m.plume === 1);
      if (!selected) throw Error("No feathered scout");
      for (const scout of field.crew) basinOrder(scout, null);
      while (field.tick < basinDeadline - 120) stepVoyage(town);
      basinOrder(selected, field.sites[3]);
      while (town.expedition) stepVoyage(town);
      draw();
      if (!town.lastBasin.missing.includes(selected.name) || selected.plume)
        throw Error("Missed departure kept feather");
    });
    await page.keyboard.press("i");
    assert.match(
      await page.locator("#orders").innerText(),
      /Lost gear[\s\S]*Silver heron feather/i,
    );
    await page.locator("#orders").screenshot({ path: "orchard/dist/lost-kit.png" });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
