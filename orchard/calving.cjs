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
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      return url.origin === "http://orchard.test"
        ? route.fulfill({ path: path.join(__dirname, url.pathname) })
        : route.abort();
    });
    await page.goto("http://orchard.test/index.html");
    await page.waitForFunction(() => window.built);
    const { film, sheet, receipt } = await page.evaluate(() => {
      while (town.tick < 9519) stepTown(town);
      const hunter = town.crew.find((m) => m.returnRoad && m.role === 5);
      if (!hunter || town.packs[0].splitAt != null) throw Error("Expected intact shelf");
      const strip = document.createElement("canvas"),
        proof = document.createElement("canvas");
      strip.width = 584;
      strip.height = 160 * 100;
      proof.width = 584;
      proof.height = 160 * 5;
      const brush = strip.getContext("2d"),
        study = proof.getContext("2d");
      const ratio = canvas.width / 1920;
      let previous;
      for (let frame = 0; frame < 100; frame++) {
        if (frame && frame % 3 !== 1) stepTown(town);
        elapsed = (((frame * 2) % 3) * 100) / 3;
        draw();
        const unit = visible.find((u) => u.member === hunter);
        if (visible.length !== 15) throw Error("Missing citizen");
        if (unit.left >= 1175 && unit.left <= 1275 && unit.base > 368 + ridgeRise)
          throw Error("Walked into broken ice");
        const point = [unit.left, unit.base];
        if (previous && distance(point, previous) > 7.5)
          throw Error("Jump at " + town.tick + " " + previous + " " + point);
        previous = point;
        brush.drawImage(
          canvas,
          1000 * ratio,
          (248 + ridgeRise) * ratio,
          803 * ratio,
          220 * ratio,
          0,
          frame * 160,
          584,
          160,
        );
        const row = [0, 15, 36, 80, 99].indexOf(frame);
        if (row !== -1) study.drawImage(strip, 0, frame * 160, 584, 160, 0, row * 160, 584, 160);
      }
      if (town.packs[0].splitAt !== 9521 || hunter.load !== 1 || previous[0] >= 1175)
        throw Error("Missing loaded return " + previous);
      while (town.tick < 9650 && hunter.load) stepTown(town);
      return {
        film: strip.toDataURL("image/webp", 0.97),
        sheet: proof.toDataURL(),
        receipt: hunter.partsReceipt,
      };
    });
    console.log(receipt);
    assert.ok(receipt.names.includes("Winch drum"));
    assert.ok(film.startsWith("data:image/webp;base64,"));
    for (const [file, data] of [
      ["calving.webp", film],
      ["calving.png", sheet],
    ])
      fs.writeFileSync(
        path.join(__dirname, "dist", file),
        Buffer.from(data.split(",")[1], "base64"),
      );
    // The first page checkpoints on pagehide, after the carrier has already arrived.
    await page.addInitScript(() => localStorage.removeItem("idlin.orchard.v1"));
    await page.reload();
    await page.waitForFunction(() => window.built);
    await page.evaluate(() => {
      while (town.tick < 9574) stepTown(town);
      selected = town.crew.find((m) => m.returnRoad && m.role === 5);
      if (town.tick !== 9574 || !selected?.scrap.includes("Winch drum"))
        throw Error("Missed crossing");
      draw();
    });
    await page.screenshot({ path: path.join(__dirname, "dist/split-shelf.jpg"), quality: 95 });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
