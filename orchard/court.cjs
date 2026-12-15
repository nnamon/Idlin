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
    await page.goto("http://orchard.test/index.html");
    await page.waitForFunction(() => window.built);
    const result = await page.evaluate(() => {
      function sheet(w, h) {
        const art = document.createElement("canvas");
        art.width = w;
        art.height = h;
        return art.getContext("2d");
      }
      const panel = sheet(640, 1264),
        lift = sheet(580, 300 * 50),
        flight = sheet(352, 176 * 90);
      panel.fillStyle = "#293837";
      panel.fillRect(0, 0, 640, 1264);
      const ratio = canvas.width / 1920;
      function crop(target, x, y, w, h, top) {
        target.drawImage(canvas, x * ratio, y * ratio, w * ratio, h * ratio, 0, top, w, h);
      }
      function advance(tick, fraction = 0) {
        while (town.tick < tick) stepTown(town);
        elapsed = fraction * 100;
        draw();
        if (visible.length !== 15) throw Error("Missing a citizen");
      }
      advance(31);
      crop(panel, 100, 170, 640, 300, 140);
      for (let i = 0; i < 50; i++) {
        advance(54 + Math.floor(i / 2), (i % 2) / 2);
        if (i === 18 && !outfits.get(town.post.makers[3]).gear.includes("post-3"))
          throw Error("The lining left the bench without its carrier");
        crop(lift, 144, 155, 580, 300, i * 300);
      }
      crop(panel, 100, 170, 640, 300, 440);
      const makers = town.post.makers;
      for (const [slot, member] of makers.entries()) {
        if (
          slot !== 3 &&
          (!member.work.carrying || !outfits.get(member).gear.includes("post-" + slot))
        )
          throw Error("Missing cargo " + slot);
        showPostPiece(panel, slot, 80 + 160 * slot, 122, 6);
      }
      while (town.post.flight == null && town.tick < 350) stepTown(town);
      if (town.post.flight == null) throw Error("Missing court flight");
      const start = town.post.flight;
      advance(start);
      crop(panel, 100, 170, 640, 300, 740);
      const kit = [];
      const original = pen.drawImage;
      pen.drawImage = function (image, ...args) {
        if (image === postPiece(2)) kit.push(town.tick);
        return original.call(this, image, ...args);
      };
      for (let i = 0; i < 90; i++) {
        const part = (i % 2) / 2;
        advance(start + 1 + Math.floor(i / 2), part);
        const { across, height } = courierPose(part);
        crop(flight, Math.round(across) - 176, Math.round(height) - 78, 352, 176, i * 176);
        const column = [0, 16, 34, 55, 76, 89].indexOf(i);
        if (column >= 0)
          panel.drawImage(
            flight.canvas,
            70,
            i * 176 + 14,
            212,
            112,
            212 * (column % 3),
            1040 + 112 * Math.floor(column / 3),
            212,
            112,
          );
      }
      pen.drawImage = original;
      return {
        start,
        kit: kit.length,
        order: town.post.delivered,
        images: [
          panel.canvas.toDataURL(),
          lift.canvas.toDataURL("image/webp", 0.97),
          flight.canvas.toDataURL("image/webp", 0.97),
        ],
      };
    });
    assert.deepEqual(errors, []);
    assert.equal(result.kit, 90);
    assert.deepEqual(result.order, [3, 0, 2, 1]);
    for (const [i, file] of ["court-kit.png", "court-work.webp", "court-flight.webp"].entries())
      fs.writeFileSync(
        path.join(__dirname, "dist", file),
        Buffer.from(result.images[i].split(",")[1], "base64"),
      );
    console.log("Practice flight", result.start, result.order, result.kit);
  } finally {
    await browser.close();
  }
});
