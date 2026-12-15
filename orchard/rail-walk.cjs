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
    const data = await page.evaluate(() => {
      const strip = document.createElement("canvas"),
        proof = document.createElement("canvas");
      strip.width = 408;
      strip.height = 244 * 66;
      proof.width = 816;
      proof.height = 732;
      const ratio = canvas.width / 1920,
        ink = strip.getContext("2d");
      const stats = [];
      for (const [column, tick] of [4677, 4826].entries()) {
        while (town.tick < tick) stepTown(town);
        selected = town.crew.find((m) => m.name === "frogsong_");
        let worst = 0,
          count = 0,
          prior;
        for (let i = 0; i < 66; i++) {
          if (i && i % 3 === 0) stepTown(town);
          elapsed = ((i % 3) * 100) / 3;
          draw();
          const { left, base, size } = visible.find((v) => v.member === selected);
          const entry = outfits.get(selected),
            pose = entry.mounts;
          const slot = costumes.get(selected.name),
            cycle = atlas.frames[slot][(pose[17] + 1) * atlas.modes];
          const index = cycle.indexOf(entry.pose);
          if (index < 0 || !pose[17] || visible.length !== 15)
            throw Error("Wrong crossing " + town.tick);
          const anchor = index < 12 ? 10 : 7;
          const u = size * atlas.scale[slot] * 0.756;
          const x = left + selected.face * pose[anchor] * u,
            y = base + (pose[anchor + 1] + soleDepth(pose[17], pose[anchor + 2]) + 0.28) * u;
          if (prior?.anchor === anchor)
            worst = Math.max(worst, Math.hypot(x - prior.x, y - prior.y));
          else {
            prior = { x, y, anchor };
            count++;
          }
          ink.drawImage(
            canvas,
            1324 * ratio,
            326 * ratio,
            204 * ratio,
            244 * ratio,
            column * 204,
            i * 244,
            204,
            244,
          );
        }
        stats.push({ tick, worst, count });
      }
      for (let n = 0; n < 6; n++)
        proof
          .getContext("2d")
          .drawImage(
            strip,
            0,
            (9 + n * 9) * 244,
            408,
            244,
            (n % 2) * 408,
            Math.floor(n / 2) * 244,
            408,
            244,
          );
      return [stats, strip.toDataURL("image/webp", 0.98), proof.toDataURL()];
    });
    const samples = data.shift();
    console.log(samples);
    for (const sample of samples) assert.ok(sample.count >= 8 && sample.worst < 0.3);
    await page.goto("http://rail.test/index.html");
    await page.waitForFunction(() => window.built);
    const timing = await page.evaluate(require("./pace.cjs"), {
      start: 4675,
      combat: { name: "frogsong_" },
    });
    assert.equal(timing.tick, 4675);
    assert.ok(timing.travellingFrames > 90);
    console.log("Haul line", timing);
    assert.deepEqual(errors, []);
    for (const [i, suffix] of ["webp", "png"].entries())
      fs.writeFileSync(
        "orchard/dist/rail-walk." + suffix,
        Buffer.from(data[i].split(",")[1], "base64"),
      );
  } finally {
    await browser.close();
  }
});
