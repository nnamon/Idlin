const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("../tools/capture/node_modules/playwright");

const kind = process.argv.includes("--laurel") ? "laurel" : "sash";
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
    await page.evaluate((kind) => {
      while (town.tick < 4935) stepVoyage(town);
      selected = kind === "laurel" ? town.crew[3] : town.crew.find((m) => m.name === "quietkoala");
      draw();
    }, kind);
    await page.keyboard.press(kind === "laurel" ? "n" : "v");
    const result = await page.evaluate((kind) => {
      if (selected.loomOrder?.kind !== kind) throw Error("Missing order");
      while (town.tick < 6842) stepVoyage(town);
      const wearer = selected;
      selected = town.crew.find((m) => m.embroidery?.client === wearer);
      if (!selected) throw Error("Missing weaver");
      const film = document.createElement("canvas");
      film.width = 320;
      film.height = 192 * 78;
      const ink = film.getContext("2d"),
        ratio = canvas.width / 1920;
      let still;
      for (let i = 0; i < 78; i++) {
        if (i && i % 3 === 0) stepVoyage(town);
        elapsed = ((i % 3) * 100) / 3;
        draw();
        const { left, base } = visible.find((v) => v.member === selected);
        ink.drawImage(
          canvas,
          (left - 135) * ratio,
          (base - 151) * ratio,
          320 * ratio,
          192 * ratio,
          0,
          i * 192,
          320,
          192,
        );
        if (i === 45) still = canvas.toDataURL("image/jpeg", 0.95);
      }
      while (town.tick < 6885) stepVoyage(town);
      selected = wearer;
      if (!wearer[kind]?.worn) throw Error("Missing garment");
      const panel = document.createElement("canvas");
      panel.width = 768;
      panel.height = 480;
      const proof = panel.getContext("2d");
      proof.fillStyle = "#37443e";
      proof.fillRect(0, 0, 768, 480);
      for (const row of [0, 1]) {
        if (!issueOrder(town, wearer.name, kind)) throw Error("Missing toggle");
        draw();
        proof.drawImage(get("likeness"), 24, 32 + 240 * row);
        for (const direction of [-1, 0, 1]) {
          const cycle = atlas.frames[wearer.look.face][3 + atlas.modes * (direction + 1)];
          dressedPose(wearer, cycle[2], 3, cycle);
          proof.drawImage(
            outfits.get(wearer).layer,
            64,
            0,
            192,
            240,
            184 + 192 * (direction + 1),
            240 * row,
            192,
            240,
          );
        }
      }
      const walk = document.createElement("canvas");
      walk.width = 576;
      walk.height = 24 * 240;
      const walking = walk.getContext("2d");
      walking.fillStyle = "#37443e";
      walking.fillRect(0, 0, walk.width, walk.height);
      for (const bearing of [-1, 0, 1]) {
        const cycle = atlas.frames[wearer.look.face][3 + atlas.modes * (bearing + 1)];
        if (cycle.length !== 24) throw Error("Unexpected walking cadence");
        for (const [i, pose] of cycle.entries()) {
          dressedPose(wearer, pose, 3, cycle);
          walking.drawImage(
            outfits.get(wearer).layer,
            64,
            0,
            192,
            240,
            192 * (bearing + 1),
            240 * i,
            192,
            240,
          );
        }
      }
      const cast = document.createElement("canvas");
      cast.width = 720;
      cast.height = 516;
      const start = performance.now();
      for (const m of town.crew) {
        showLikeness({ ...m, [kind]: wearer[kind] });
        cast
          .getContext("2d")
          .drawImage(get("likeness"), (m.look.face % 5) * 144, Math.floor(m.look.face / 5) * 172);
      }
      draw();
      return {
        cost: (performance.now() - start) / 15,
        walk: walk.toDataURL("image/webp", 0.96),
        cast: cast.toDataURL(),
        film: film.toDataURL("image/webp", 0.96),
        panel: panel.toDataURL(),
        still,
      };
    }, kind);
    await page.keyboard.press("i");
    await page.screenshot({ path: "orchard/dist/" + kind + "-return.jpg", quality: 95 });
    assert.match(
      await page.locator("#orders").innerText(),
      kind === "laurel" ? /Laurel cloak/ : /Silver sash/,
    );
    console.log("Mean portrait study ms", result.cost);
    fs.writeFileSync(
      path.join(__dirname, "dist/" + kind + "-walk.webp"),
      Buffer.from(result.walk.split(",")[1], "base64"),
    );
    assert.deepEqual(errors, []);
    for (const [key, ext] of [
      ["still", "jpg"],
      ["film", "webp"],
      ["panel", "png"],
    ])
      fs.writeFileSync(
        path.join(__dirname, "dist/" + kind + "." + ext),
        Buffer.from(result[key].split(",")[1], "base64"),
      );
    fs.writeFileSync(
      path.join(__dirname, "dist/" + kind + "-cast.png"),
      Buffer.from(result.cast.split(",")[1], "base64"),
    );
    console.log(kind + " woven, worn and stored");
  } finally {
    await browser.close();
  }
});
