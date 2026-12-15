const fs = require("node:fs");
const { chromium } = require("../tools/capture/node_modules/playwright");
chromium.launch({ args: ["--no-sandbox"] }).then(async (browser) => {
  try {
    const page = await browser.newPage();
    for (const script of ["road", "portrait", "art/engines", "art/guards", "art/widow"])
      await page.addScriptTag({ path: "orchard/" + script + ".js" });
    const images = await page.evaluate(() => {
      const canvas = (w, h) => {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const brush = c.getContext("2d");
        brush.fillStyle = "#505d5a";
        brush.fillRect(0, 0, w, h);
        return brush;
      };
      const strip = canvas(320, 360 * 36),
        proof = canvas(6 * 216, 6 * 240),
        study = canvas(4 * 320, 2 * 360),
        sinking = canvas(4 * 320, 2 * 360);
      const pack = { lastHit: -100, fall: -100 };
      function draw(brush, pose, x, y, scale) {
        brush.save();
        brush.translate(x, y);
        brush.scale(scale, scale);
        brush.translate(5, 68 + pose.rise - 105 * pose.sink);
        paintWidow(brush, pose, true);
        brush.restore();
      }
      for (let n = 0; n < 36; n++) {
        const clock = 6493 + n / 3;
        const pose = widowBeat(pack, clock, null, 0, 0, 1 - smoothUnit(n / 30), 0);
        const cell = canvas(320, 360);
        draw(cell, pose, 160, 135, 8);
        strip.drawImage(cell.canvas, 0, n * 360);
        proof.drawImage(
          cell.canvas,
          0,
          0,
          320,
          360,
          (n % 6) * 216,
          Math.floor(n / 6) * 240,
          216,
          240,
        );
      }
      for (const [i, beat] of [-18, -10, -6, -3, 0, 4, 9, 15].entries()) {
        const pose = widowBeat({ ...pack, rush: 100, charge: -beat }, 100 + beat, null, 0, 0, 0, 0);
        const cell = canvas(320, 360);
        draw(cell, pose, 160, 128, 7);
        study.drawImage(cell.canvas, (i % 4) * 320, Math.floor(i / 4) * 360);
        const fall = widowBeat({ ...pack, fall: 100 }, 100 + i, null, 0, 0, 0, smoothUnit(i / 8));
        const last = canvas(320, 360);
        draw(last, fall, 160, 128, 7);
        sinking.drawImage(last.canvas, (i % 4) * 320, Math.floor(i / 4) * 360);
      }
      return [
        strip.canvas.toDataURL("image/webp", 0.98),
        proof.canvas.toDataURL(),
        study.canvas.toDataURL(),
        sinking.canvas.toDataURL(),
      ];
    });
    for (const [i, name] of [
      "widow-face.webp",
      "widow-face.png",
      "widow-cast.png",
      "widow-sink.png",
    ].entries())
      fs.writeFileSync("orchard/dist/" + name, Buffer.from(images[i].split(",")[1], "base64"));
  } finally {
    await browser.close();
  }
});
