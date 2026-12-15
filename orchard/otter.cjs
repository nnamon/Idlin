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
      if (url.origin !== "http://orchard.test") return route.abort();
      return route.fulfill({ path: path.join(__dirname, url.pathname) });
    });
    await page.goto("http://orchard.test/index.html?performance");
    await page.waitForFunction(() => window.built);
    const governor = await page.evaluate(() => {
      while (town.tick < 5652) stepTown(town);
      const film = document.createElement("canvas");
      film.width = 224;
      film.height = 132 * 108;
      const ink = film.getContext("2d");
      const sheet = document.createElement("canvas");
      sheet.width = 896;
      sheet.height = 264;
      const ratio = canvas.width / 1920;
      for (let frame = 0; frame < 108; frame++) {
        if (frame && frame % 2 === 0) stepTown(town);
        elapsed = (frame % 2) * 50;
        draw();
        const expected = town.tick < 5661 ? "carried" : town.tick < 5691 ? "seated" : "fitted";
        const cargo = inventoryGroups(town.freight.driver)[0][1];
        if (cargo.some(([part]) => part === "Governor") !== (expected === "carried"))
          throw Error(`Incorrect winch cargo at ${town.tick}`);
        if (town.freight?.state !== expected || visible.length !== 15)
          throw Error(`Governor at ${town.tick}`);
        ink.drawImage(
          canvas,
          1540 * ratio,
          282 * ratio,
          224 * ratio,
          132 * ratio,
          0,
          frame * 132,
          224,
          132,
        );
        const index = [0, 11, 17, 18, 48, 77, 97, 105].indexOf(frame);
        if (index >= 0)
          sheet
            .getContext("2d")
            .drawImage(
              film,
              0,
              frame * 132,
              224,
              132,
              (index % 4) * 224,
              Math.floor(index / 4) * 132,
              224,
              132,
            );
      }
      return [film.toDataURL("image/webp", 0.97), sheet.toDataURL()];
    });
    assert.ok(governor[0].startsWith("data:image/webp;base64,"));
    fs.writeFileSync(
      "orchard/dist/governor.webp",
      Buffer.from(governor[0].split(",")[1], "base64"),
    );
    fs.writeFileSync("orchard/dist/governor.png", Buffer.from(governor[1].split(",")[1], "base64"));
    await page.screenshot({ path: "orchard/dist/governor.jpg", quality: 96 });
    await page.evaluate(() => {
      while (town.tick < 6305) stepTown(town);
      draw();
    });
    await page.screenshot({ path: "orchard/dist/otter-bank.jpg", quality: 96 });
    const dive = await page.evaluate(() => {
      const scout = valley(
        town.crew.map((member) => member.name),
        true,
      );
      while (scout.tick < 40000) {
        stepTown(scout);
        if (scout.boar?.otter && scout.boar.rush === scout.tick) return scout.tick;
      }
      throw Error("No completed otter dive");
    });
    for (const [name, start] of [
      ["otter-turn", 6305],
      ["otter-dive", dive - 18],
    ]) {
      if (name === "otter-dive") await capturePress(page);
      const proof = await page.evaluate((start) => {
        while (town.tick < start) stepTown(town);
        if (!town.boar?.otter) throw Error(`Missing otter at ${town.tick}`);
        const film = document.createElement("canvas");
        film.width = 260;
        film.height = 148 * 96;
        const sheet = document.createElement("canvas");
        sheet.width = 1040;
        sheet.height = 444;
        const ink = film.getContext("2d");
        const ratio = canvas.width / 1920;
        const samples = [0, 12, 18, 24, 33, 42, 48, 54, 60, 66, 72, 90];
        const pivot = document.createElement("canvas");
        pivot.width = 800;
        pivot.height = 300;
        for (let frame = 0; frame < 96; frame++) {
          if (frame && frame % 3 === 0) stepTown(town);
          elapsed = ((frame % 3) * 100) / 3;
          draw();
          if (visible.length !== 15) throw Error("Missing citizen");
          ink.drawImage(
            canvas,
            682 * ratio,
            724 * ratio,
            260 * ratio,
            148 * ratio,
            0,
            frame * 148,
            260,
            148,
          );
          const slot = samples.indexOf(frame);
          if (frame >= 30 && frame < 45)
            pivot
              .getContext("2d")
              .drawImage(
                film,
                50,
                frame * 148 + 12,
                160,
                100,
                (frame % 5) * 160,
                Math.floor((frame - 30) / 5) * 100,
                160,
                100,
              );
          if (slot >= 0)
            sheet
              .getContext("2d")
              .drawImage(
                film,
                0,
                frame * 148,
                260,
                148,
                (slot % 4) * 260,
                Math.floor(slot / 4) * 148,
                260,
                148,
              );
        }
        const { rush, breakAt, fall } = town.boar;
        return {
          rush,
          breakAt,
          fall,
          film: film.toDataURL("image/webp", 0.97),
          sheet: sheet.toDataURL(),
          pivot: pivot.toDataURL(),
        };
      }, start);
      if (name === "otter-turn") {
        assert.equal(proof.breakAt, 6327);
        assert.equal(proof.fall, 6329);
        fs.writeFileSync(
          "orchard/dist/otter-pivot.png",
          Buffer.from(proof.pivot.split(",")[1], "base64"),
        );
      } else assert.equal(proof.rush, dive);
      fs.writeFileSync(
        `orchard/dist/${name}.webp`,
        Buffer.from(proof.film.split(",")[1], "base64"),
      );
      fs.writeFileSync(
        `orchard/dist/${name}.png`,
        Buffer.from(proof.sheet.split(",")[1], "base64"),
      );
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

async function capturePress(page) {
  const press = await page.evaluate(() => {
    while (town.tick < 8092) stepTown(town);
    if (town.seedWheel !== "stored") throw Error("Missing seed drill salvage");
    while (town.tick < 8874) stepTown(town);
    const film = document.createElement("canvas");
    film.width = 288;
    film.height = 198 * 82;
    const ink = film.getContext("2d");
    const ratio = canvas.width / 1920;
    let oil;
    for (let frame = 0; frame < 82; frame++) {
      while (town.tick < 8874 + Math.floor((frame * 2) / 3)) stepTown(town);
      elapsed = (((frame * 2) % 3) * 100) / 3;
      draw();
      if (town.seedWheel !== "installed" || visible.length !== 15)
        throw Error(`Press crew at ${town.tick}`);
      if (town.tick === 8926) oil = town.oil;
      ink.drawImage(
        canvas,
        369 * ratio,
        358 * ratio,
        288 * ratio,
        198 * ratio,
        0,
        frame * 198,
        288,
        198,
      );
    }
    return { gain: town.oil - oil, film: film.toDataURL("image/webp", 0.97) };
  });
  assert.equal(press.gain, 2);
  assert.ok(press.film.startsWith("data:image/webp;base64,"));
  fs.writeFileSync("orchard/dist/seed-press.webp", Buffer.from(press.film.split(",")[1], "base64"));
  await page.screenshot({ path: "orchard/dist/seed-press.jpg", quality: 96 });
}
