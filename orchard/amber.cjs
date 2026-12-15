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
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForFunction(() => window.built);
    await page.evaluate(() => {
      while (!town.expedition && town.tick < 5000) stepVoyage(town);
      const first = town.expedition;
      for (const [i, style] of ["bow", "briar", "sword"].entries()) {
        const name = first.crew[i].name;
        fieldCommand(first, name, style);
        fieldCommand(first, name, "gather Opal");
      }
      while (town.tick < 11443) stepVoyage(town);
      selected = town.crew.find((m) => m.jewel?.rank === 2);
      draw();
    });
    await page.keyboard.press("q");
    await page.keyboard.press("i");
    assert.match(await page.locator("#orders").innerText(), /−2 Basin stagger/);
    const data = await page.evaluate(() => {
      const paper = document.createElement("canvas");
      paper.width = 960;
      paper.height = 344;
      const ink = paper.getContext("2d");
      ink.fillStyle = "#253539";
      ink.fillRect(0, 0, 960, 344);
      let col = 0;
      for (const [title, piece] of guardRewards) {
        const icon = itemStudy(title, { ...piece, opal: true });
        ink.drawImage(icon, 160 * col + 20, 3, 120, 120);
        ink.fillStyle = "#e6dac2";
        ink.font = "17px Georgia";
        ink.textAlign = "center";
        ink.fillText(title, 160 * col + 80, 143);
        col++;
      }
      const faces = new Set();
      for (const [i, setting] of ["bare", "amber", "opal"].entries()) {
        const sample = {
          ...selected,
          jewel: { ...selected.jewel, opal: setting === "opal", amber: setting === "amber" },
        };
        showLikeness(sample);
        faces.add(get("likeness").toDataURL());
        ink.drawImage(get("likeness"), i * 320 + 12, 164);
        const cycle = atlas.frames[sample.look.face][atlas.modes * 2];
        const original = selected;
        selected = sample;
        dressedPose(sample, cycle[6], 0, cycle);
        ink.drawImage(outfits.get(sample).layer, i * 320 + 96, 155, 250, 200);
        selected = original;
      }
      if (faces.size !== 3) throw Error("Hidden setting");
      showLikeness(selected);
      return paper.toDataURL();
    });
    fs.writeFileSync("orchard/dist/opal-setting.png", Buffer.from(data.split(",")[1], "base64"));
    await page.evaluate(() => {
      while (!town.expedition && town.tick < 17000) stepVoyage(town);
      const field = town.expedition;
      for (const member of field.crew) basinOrder(member, null);
      fieldCommand(field, selected.name, "sword");
      fieldCommand(field, selected.name, "gather Opal");
      while (field.tick < 52) stepVoyage(town);
      fieldCommand(field, field.crew[0].name, "bow");
      fieldCommand(field, field.crew[0].name, "gather Opal");
      while (field.tick < 550) stepVoyage(town);
      field.zoom = 4;
      field.focus = [956, 1690];
      draw();
    });
    await page.keyboard.press("i");
    assert.match(await page.locator("#orders").innerText(), /−2 Basin stagger/);
    await page.screenshot({ path: "orchard/dist/opal-setting.jpg", quality: 95 });
    await page.locator("#orders").screenshot({ path: "orchard/dist/opal-panel.png" });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
