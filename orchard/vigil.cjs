const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { chromium } = require("../tools/capture/node_modules/playwright");

chromium.launch({ args: ["--no-sandbox"] }).then(async (browser) => {
  try {
    const page = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) =>
      route.fulfill({ path: path.join(__dirname, new URL(route.request().url()).pathname) }),
    );
    await page.goto("http://orchard.test/index.html");
    await page.waitForFunction(() => window.built);
    await page.evaluate(() => {
      while (town.tick < 6400) stepTown(town);
      selected = town.crew.find((m) => m.role === 6 && m.direction > 0);
      draw();
    });
    await page.keyboard.press("g");
    const result = await page.evaluate(() => {
      if (!selected.tow) throw Error("Missing bell order");
      const film = document.createElement("canvas"),
        proof = document.createElement("canvas");
      const width = 594,
        height = 256;
      film.width = width;
      film.height = height * 63;
      proof.width = width * 2;
      proof.height = height * 3;
      const ink = film.getContext("2d"),
        p = proof.getContext("2d");
      const ratio = canvas.width / 1920;
      let note;
      for (let frame = 0; frame < 63; frame++) {
        while (town.tick < 6503 + Math.floor(frame / 2)) stepTown(town);
        if (frame === 28) selected = town.crew.find((m) => m.role === 7 && m.load && !m.grip);
        elapsed = (frame % 2) * 50;
        draw();
        if (visible.length !== 15) throw Error("Missing crew");
        for (const [left, top, across, w, h, out] of [
          [1326, 807, 0, 242, 256, 242],
          [1448, 230, 242, 462, 336, 352],
        ])
          ink.drawImage(
            canvas,
            left * ratio,
            top * ratio,
            w * ratio,
            h * ratio,
            across,
            frame * height,
            out,
            height,
          );
        const cell = [0, 17, 24, 32, 39, 61].indexOf(frame);
        if (cell >= 0)
          p.drawImage(
            film,
            0,
            frame * height,
            width,
            height,
            (cell % 2) * width,
            Math.floor(cell / 2) * height,
            width,
            height,
          );
        if (frame === 39) note = get("haul").textContent;
      }
      const luma = (frame, x) => ink.getImageData(x, frame * height + 129, 1, 1).data[1];
      for (const x of [86, 114, 149])
        if (luma(39, x) - luma(0, x) < 20) throw Error("Dark tower opening at " + x);
      return [film.toDataURL("image/webp", 0.98), proof.toDataURL(), note];
    });
    for (const [i, ext] of ["webp", "png"].entries())
      fs.writeFileSync("orchard/dist/vigil." + ext, Buffer.from(result[i].split(",")[1], "base64"));
    assert.match(result[2], /Fog lifted/);
    await page.screenshot({ path: "orchard/dist/vigil.jpg", quality: 96 });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
