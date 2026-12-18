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
    await page.goto("http://orchard.test/index.html?performance");
    await page.waitForFunction(() => window.built);
    for (const shot of [
      {
        file: "drum",
        start: 10418,
        count: 120,
        rate: 20,
        width: 298,
        height: 136,
        scale: 1,
      },
      {
        file: "drum-lift",
        start: 11028,
        count: 72,
        rate: 20,
        x: 778,
        y: 246,
        width: 312,
        height: 224,
        scale: 2,
      },
    ]) {
      const { file } = shot;
      const result = await page.evaluate(
        ({ file, start, count, rate, x, y, width, height, scale }) => {
          while (town.tick < start) stepTown(town);
          selected = file === "drum" ? town.freight.driver : town.crew[11];
          const strip = document.createElement("canvas"),
            sheet = document.createElement("canvas");
          strip.width = width;
          strip.height = height * count;
          sheet.width = width * 3;
          sheet.height = height * 3;
          const film = strip.getContext("2d"),
            proof = sheet.getContext("2d");
          const ratio = canvas.width / 1920;
          const samples =
            file === "drum"
              ? [0, 16, 24, 31, 32, 51, 80, 92, 114]
              : [0, 10, 17, 23, 29, 35, 43, 50, 71];
          // Keep the moving socket framed through departure and braking.
          const drawWinch = bridgeWinch;
          let socket;
          if (file === "drum")
            bridgeWinch = (fraction) => {
              socket = pen.getTransform().transformPoint({ x: 944, y: 306 });
              drawWinch(fraction);
            };
          let previous = 0;
          for (let i = 0; i < count; i++) {
            while (town.tick < start + Math.floor((i * 10) / rate)) stepTown(town);
            elapsed = ((i * 1000) / rate) % 100;
            socket = null;
            draw();
            if (visible.length !== 15) throw Error("Missing citizen");
            if (file === "drum") {
              if (!socket) throw Error("Winch missing from transit");
              x = Math.round(socket.x / ratio - width * 0.62);
              y = Math.round(socket.y / ratio - height * 0.46);
              const expected =
                town.tick < 10434 ? "carried" : town.tick < 10464 ? "seated" : "fitted";
              const cargo = inventoryGroups(selected)[0][1];
              if (
                !town.freight.drum ||
                town.freight.state !== expected ||
                cargo.some(([name]) => name === "Winch drum") !== (expected === "carried") ||
                cargo.some(([name]) => name === "Governor")
              )
                throw Error("Wrong drum state at " + town.tick);
            } else {
              const amount = liftProgress(town.tick + elapsed / 100);
              if (
                amount < previous ||
                (amount === 1) !== town.tick >= 11053 ||
                selected.progress > 0 !== (amount === 1)
              )
                throw Error("Bridge out of step at " + town.tick);
              previous = amount;
            }
            film.drawImage(
              canvas,
              x * ratio,
              y * ratio,
              width * ratio * scale,
              height * ratio * scale,
              0,
              i * height,
              width,
              height,
            );
            const index = samples.indexOf(i);
            if (index >= 0)
              proof.drawImage(
                strip,
                0,
                i * height,
                width,
                height,
                (index % 3) * width,
                Math.floor(index / 3) * height,
                width,
                height,
              );
          }
          bridgeWinch = drawWinch;
          return { film: strip.toDataURL("image/webp", 0.98), sheet: sheet.toDataURL() };
        },
        shot,
      );
      assert(result.film.startsWith("data:image/webp;base64,"));
      for (const [ext, data] of [
        ["webp", result.film],
        ["png", result.sheet],
      ])
        fs.writeFileSync(
          path.join(__dirname, "dist", file + "." + ext),
          Buffer.from(data.split(",")[1], "base64"),
        );
      await page.screenshot({ path: path.join(__dirname, "dist", file + ".jpg"), quality: 96 });
      console.log(file, shot.start, shot.count);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
