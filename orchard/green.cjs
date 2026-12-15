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
    await page.goto("http://orchard.test/index.html?basin&barley");
    await page.waitForFunction(() => window.built);
    const result = await page.evaluate(() => {
      const carrier = town.crew.find((member) => member.site.name === "Barley");
      if (carrier.state !== "gather") throw Error("Missing barley worker");
      const strip = document.createElement("canvas");
      strip.width = 576;
      strip.height = 272 * 60;
      const ink = strip.getContext("2d");
      const scale = canvas.width / 1920;
      let still;
      for (let frame = 0; frame < 60; frame++) {
        if (frame && frame % 2 === 0) stepBasin(town);
        drawBasin(town, (frame % 2) / 2);
        if (frame === 36) still = canvas.toDataURL("image/jpeg", 0.95);
        ink.drawImage(
          canvas,
          672 * scale,
          451 * scale,
          576 * scale,
          272 * scale,
          0,
          272 * frame,
          576,
          272,
        );
      }
      if (!carrier.bundle || carrier.state !== "back") throw Error("No barley collected");
      return { still, film: strip.toDataURL("image/webp", 0.94) };
    });
    assert.deepEqual(errors, []);
    for (const [name, data] of [
      ["green.jpg", result.still],
      ["green.webp", result.film],
    ]) {
      assert.ok(data.startsWith("data:image/"));
      fs.writeFileSync(
        path.join(__dirname, "dist", name),
        Buffer.from(data.split(",")[1], "base64"),
      );
    }
    await page.goto("http://orchard.test/index.html?basin&salt");
    await page.waitForFunction(() => window.built);
    const salt = await page.evaluate(() => {
      const site = town.sites[7],
        carrier = town.crew[7];
      if (site.name !== "Salt" || carrier.state !== "approach") throw Error("Salt start");
      const film = document.createElement("canvas");
      film.width = 480;
      film.height = 224 * 72;
      const ink = film.getContext("2d"),
        scale = canvas.width / 1920;
      const panel = document.createElement("canvas");
      panel.width = 480;
      panel.height = 672;
      function sample(index) {
        drawBasin(town, 0);
        panel
          .getContext("2d")
          .drawImage(
            canvas,
            720 * scale,
            429 * scale,
            480 * scale,
            224 * scale,
            0,
            224 * index,
            480,
            224,
          );
      }
      sample(0);
      for (let frame = 0; frame < 72; frame++) {
        if (frame && !(frame % 2)) stepBasin(town);
        drawBasin(town, (frame % 2) / 2);
        ink.drawImage(
          canvas,
          720 * scale,
          429 * scale,
          480 * scale,
          224 * scale,
          0,
          224 * frame,
          480,
          224,
        );
        if (carrier.bundle !== (frame < 58 ? 0 : 6)) throw Error("Salt transfer at frame " + frame);
      }
      while (town.tick < 800) stepBasin(town);
      if (site.picked !== 12) throw Error("Expected the middle hearth to cool");
      sample(1);
      while (town.tick < basinDeadline) stepBasin(town);
      if (carrier.saved !== 24 || carrier.state !== "home" || site.stock !== 12 || town.lost)
        throw Error("Late salt trip");
      resetBasin(town);
      const party = town.crew.slice(2, 8),
        pans = town.sites[7];
      town.zoom = 4;
      town.focus = [1580, 435];
      for (const member of party) basinOrder(member, pans);
      let claimed = 0;
      while (town.tick < 600) {
        stepBasin(town);
        if (town.tick === 296) sample(2);
        for (const member of party) {
          if (member.state !== "gather" || member.beat !== 25) continue;
          const { index, spur, facing } = member.pickup;
          const [x, y] = position(spur, member.run - pans.road.length);
          const [origin, level] = pans.road.points.at(-1);
          const [dx, dy] = saltHeaps[index];
          if (
            claimed & (1 << index) ||
            Math.abs(x + 8 * facing - origin - dx) > 0.001 ||
            Math.abs(y + basinLane(member) - 4 - level - dy) > 0.001
          )
            throw Error("Salt heap mismatch");
          claimed |= 1 << index;
        }
      }
      return {
        film: film.toDataURL("image/webp", 0.96),
        contact: panel.toDataURL(),
        counts: [claimed, pans.picked, pans.banked, pans.stock],
      };
    });
    assert.deepEqual(salt.counts, [63, 63, 36, 0]);
    fs.writeFileSync(
      path.join(__dirname, "dist", "salt-hearths.png"),
      Buffer.from(salt.contact.split(",")[1], "base64"),
    );
    fs.writeFileSync(
      path.join(__dirname, "dist", "salt.webp"),
      Buffer.from(salt.film.split(",")[1], "base64"),
    );
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
