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
    await page.goto("http://orchard.test/index.html?basin");
    await page.waitForFunction(() => window.built);
    const start = await page.evaluate(() => {
      const field = town.sites.find((site) => site.name === "Madder");
      const [left, base] = field.road.points.at(-1);
      for (const worker of town.crew.slice(0, 3)) basinOrder(worker, field);
      while (town.tick < basinDeadline && town.crew[0].state !== "gather") stepBasin(town);
      if (town.tick === basinDeadline) throw Error("No madder harvest");
      town.focus = [left, base - 70];
      town.zoom = 4;
      drawBasin(town, 0);
      return town.tick;
    });
    console.log("Madder", start);
    const { film, still } = await page.evaluate(() => {
      const detail = document.createElement("canvas");
      detail.width = 1000;
      detail.height = 656;
      const strip = document.createElement("canvas");
      strip.width = 468;
      strip.height = 220 * 72;
      const brush = strip.getContext("2d");
      const ratio = canvas.width / 1920;
      const site = town.crew[0].site;
      const crew = town.crew.slice(0, 3);
      const claims = crew.map((member) => member.pickup.index);
      if (new Set(claims).size !== 3) throw Error("Madder patch claimed twice");
      for (let frame = 0; frame < 72; frame++) {
        if (frame && frame % 3 !== 1) stepBasin(town);
        drawBasin(town, ((frame * 2) % 3) / 3);
        if (visible.length !== 15) throw Error("Missing citizen");
        if (frame === 30) {
          if (!crew.every((worker) => worker.state === "gather")) throw Error("Missing picker");
          const positions = crew.map(
            (worker) => visible.find((unit) => unit.member === worker).left,
          );
          positions.sort((a, b) => a - b);
          if (positions[1] - positions[0] < 24 || positions[2] - positions[1] < 24)
            throw Error("Pickers overlap");
          detail
            .getContext("2d")
            .drawImage(
              canvas,
              460 * ratio,
              190 * ratio,
              1000 * ratio,
              656 * ratio,
              0,
              0,
              1000,
              656,
            );
        }
        for (const [index, worker] of crew.entries()) {
          if (Boolean(worker.bundle) !== Boolean(site.picked & (1 << claims[index])))
            throw Error("Madder root and cargo out of sync");
          if (worker.state === "gather" && worker.beat > 0) {
            const pose = visible.find((unit) => unit.member === worker);
            const [left, base] = site.road.points.at(-1);
            const [offset, level] = basinBeds.Madder[claims[index]];
            if (
              Math.abs(pose.left + worker.pickup.facing * 8 - left - offset) > 0.01 ||
              Math.abs(pose.base - 4 - base - level) > 0.01
            )
              throw Error("Madder beyond reach");
          }
        }
        brush.drawImage(
          canvas,
          608 * ratio,
          428 * ratio,
          704 * ratio,
          331 * ratio,
          0,
          frame * 220,
          468,
          220,
        );
      }
      if (site.stock !== 3 * site.yieldSize) throw Error("Unexpected madder stock");
      return {
        film: strip.toDataURL("image/webp", 0.97),
        still: detail.toDataURL("image/jpeg", 0.96),
      };
    });
    assert.ok(film.startsWith("data:image/webp;base64,"));
    fs.writeFileSync(
      path.join(__dirname, "dist/madder.jpg"),
      Buffer.from(still.split(",")[1], "base64"),
    );
    fs.writeFileSync(
      path.join(__dirname, "dist/madder.webp"),
      Buffer.from(film.split(",")[1], "base64"),
    );
    await page.keyboard.press("Escape");
    await page.screenshot({ path: path.join(__dirname, "dist/madder-wide.jpg"), quality: 94 });
    await page.keyboard.press("f");
    await page.keyboard.press("y");
    assert.equal(await page.evaluate(() => !!selected.look.floweringHem), false);
    const delivery = await page.evaluate(() => {
      while (town.tick < basinDeadline && !selected.saved) stepBasin(town);
      if (!selected.madderEarned || selected.look !== selected.originalLook || selected.saved !== 6)
        throw Error("Madder delivery changed outfit or failed to unlock cloth");
      town.zoom = 4;
      drawBasin(town, 0);
      return town.tick;
    });
    console.log("Dye earned", delivery);
    const captureLook = () =>
      page.evaluate(() => {
        const proof = document.createElement("canvas");
        proof.width = 796;
        proof.height = 225;
        const brush = proof.getContext("2d");
        brush.fillStyle = "#30403e";
        brush.fillRect(0, 0, 796, 225);
        brush.drawImage(get("likeness"), 18, 25);
        for (const [i, bearing] of [-1, 0, 1].entries()) {
          const cycle = atlas.frames[selected.look.face][atlas.modes * (bearing + 1)];
          dressedPose(selected, cycle[5], 0, cycle);
          brush.drawImage(outfits.get(selected).layer, 108 + i * 206, 0);
        }
        return proof.toDataURL();
      });
    const original = await captureLook();
    await page.keyboard.press("y");
    const dyed = await captureLook();
    assert.notEqual(dyed, original);
    const pair = await page.evaluate(
      async (rows) => {
        const proof = document.createElement("canvas");
        proof.width = 796;
        proof.height = 450;
        for (const [i, src] of rows.entries()) {
          const image = new Image();
          image.src = src;
          await image.decode();
          proof.getContext("2d").drawImage(image, 0, 225 * i);
        }
        return proof.toDataURL("image/jpeg", 0.98);
      },
      [original, dyed],
    );
    fs.writeFileSync(
      path.join(__dirname, "dist/madder-cloth.jpg"),
      Buffer.from(pair.split(",")[1], "base64"),
    );
    await page.evaluate(() => {
      for (let i = 0; i < 54; i++) stepBasin(town);
      const { left, base } = visible.find((unit) => unit.member === selected);
      town.focus = [left, base];
      drawBasin(town, 0);
    });
    await page.screenshot({ path: path.join(__dirname, "dist/madder-return.jpg"), quality: 95 });
    const walk = await page.evaluate(() => {
      const strip = document.createElement("canvas");
      strip.width = 588;
      strip.height = 220 * 24;
      const brush = strip.getContext("2d");
      brush.fillStyle = "#30403e";
      brush.fillRect(0, 0, strip.width, strip.height);
      for (let frame = 0; frame < 24; frame++) {
        for (const [i, bearing] of [-1, 0, 1].entries()) {
          const cycle = atlas.frames[selected.look.face][atlas.modes * (bearing + 1)];
          dressedPose(selected, cycle[Math.floor((frame * cycle.length) / 24)], 0, cycle);
          brush.drawImage(outfits.get(selected).layer, -62 + i * 196, frame * 220);
        }
      }
      return strip.toDataURL("image/webp", 0.98);
    });
    fs.writeFileSync(
      path.join(__dirname, "dist/madder-walk.webp"),
      Buffer.from(walk.split(",")[1], "base64"),
    );
    await page.reload();
    await page.waitForFunction(() => window.built);
    await page.keyboard.press("f");
    assert.equal(await captureLook(), dyed);
    await page.keyboard.press("y");
    assert.equal(await captureLook(), original);
    await page.reload();
    await page.waitForFunction(() => window.built);
    assert.deepEqual(
      await page.evaluate(() =>
        town.crew.slice(0, 4).map((m) => [!!m.madderEarned, !!m.look.floweringHem]),
      ),
      [
        [true, false],
        [true, false],
        [true, false],
        [false, false],
      ],
    );
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
