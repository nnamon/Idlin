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
      for (const [name, style] of Object.entries({
        pixel_pete: "bow",
        quietkoala: "musket",
        SirNapsAlot: "briar",
      }))
        if (!issueOrder(town, name, style)) throw Error(name);
      while (town.tick < 737) stepTown(town);
      const film = document.createElement("canvas");
      film.width = 360;
      film.height = 270 * 60;
      const ink = film.getContext("2d");
      const ratio = canvas.width / 1920;
      let still;
      const proof = document.createElement("canvas");
      proof.width = 1080;
      proof.height = 810;
      const hits = [];
      for (let frame = 0; frame < 60; frame++) {
        if (frame && frame % 3 === 0) stepTown(town);
        elapsed = (100 * (frame % 3)) / 3;
        draw();
        if (frame % 3 === 0)
          for (const pack of town.packs)
            for (const shot of pack.shots ?? [])
              if (shot.arrival === town.tick && shot.hit) hits.push(shot.style);
        ink.drawImage(
          canvas,
          1460 * ratio,
          285 * ratio,
          360 * ratio,
          270 * ratio,
          0,
          270 * frame,
          360,
          270,
        );
        const sample = [0, 5, 7, 24, 27, 29, 39, 46, 51].indexOf(frame);
        if (sample >= 0)
          proof
            .getContext("2d")
            .drawImage(
              film,
              0,
              frame * 270,
              360,
              270,
              (sample % 3) * 360,
              Math.floor(sample / 3) * 270,
              360,
              270,
            );
        if (frame === 28) still = canvas.toDataURL("image/jpeg", 0.94);
      }
      return { still, proof: proof.toDataURL(), film: film.toDataURL("image/webp", 0.96), hits };
    });
    const guards = await page.evaluate(() => {
      town = valley(viewers, true);
      town.crew.forEach((member, i) => {
        issueOrder(town, member.name, ["bow", "musket", "briar"][i % 3]);
      });
      const sheet = document.createElement("canvas");
      sheet.width = 1200;
      sheet.height = 540;
      const brush = sheet.getContext("2d");
      const seen = new Set();
      while (town.tick < 11000) {
        stepTown(town);
        for (const pack of town.packs) {
          const type = pack.engine || pack.guard;
          if (!type || seen.has(type) || !pack.shots?.some((s) => s.arrival === town.tick && s.hit))
            continue;
          let impact;
          const paint = drawFlight;
          drawFlight = (ink, shot, clock, target, facing, hit) => {
            if (
              hit &&
              shot.arrival === town.tick &&
              pack.shots.some((s) => s.index === shot.index)
            ) {
              const point = ink.getTransform().transformPoint(new DOMPoint(...target));
              impact = [point.x, point.y];
            }
            paint(ink, shot, clock, target, facing, hit);
          };
          draw();
          drawFlight = paint;
          if (type === "veil") {
            const pair = visible.filter(({ member }) => member.role === 7);
            if (pair.length !== 2 || Math.abs(pair[0].base - pair[1].base) < 54)
              throw Error("Archers overlap on the Mere");
          }
          if (!impact?.every(Number.isFinite)) throw Error("Missing impact on " + type);
          const unit = canvas.width / 1920;
          const left = Math.max(0, Math.min(canvas.width - 400 * unit, impact[0] - 245 * unit));
          brush.drawImage(
            canvas,
            left,
            impact[1] - 135 * unit,
            400 * unit,
            270 * unit,
            400 * (seen.size % 3),
            270 * Math.floor(seen.size / 3),
            400,
            270,
          );
          seen.add(type);
        }
      }
      return { types: [...seen], image: sheet.toDataURL() };
    });
    assert.deepEqual(guards.types.sort(), [
      "drake",
      "dredger",
      "keeper",
      "reaper",
      "sower",
      "veil",
    ]);
    fs.writeFileSync(
      path.join(__dirname, "dist/hunt-guards.png"),
      Buffer.from(guards.image.split(",")[1], "base64"),
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(result.hits, ["Bow", "Musket", "Briar"]);
    for (const [key, ext] of [
      ["still", "jpg"],
      ["film", "webp"],
      ["proof", "png"],
    ])
      fs.writeFileSync(
        path.join(__dirname, "dist/hunt." + ext),
        Buffer.from(result[key].split(",")[1], "base64"),
      );
    console.log(result.hits);
  } finally {
    await browser.close();
  }
});
